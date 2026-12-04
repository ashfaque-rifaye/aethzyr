// Canvas renderer for the Haunted City (steering: canvas for 2,000 agents, never DOM nodes).
// Relay paths fade out over about a second instead of blinking, so nothing flashes.
import { useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import type { SimState, Transfer } from '../../../core/sim/sim.ts';
import { MAP_H, MAP_W } from '../../../core/sim/world.ts';
import type { World } from '../../../core/sim/world.ts';
import { useStageScale } from '../../shell/Stage.tsx';

export interface CityCanvasProps {
  readonly world: World;
  readonly state: SimState;
  readonly glow: boolean;
  readonly placing: boolean;
  readonly label: string;
  readonly onMapClick: (x: number, y: number) => void;
}

interface Fading {
  readonly t: Transfer;
  readonly born: number;
}

const FADE_MS = 1200;

function draw(ctx: CanvasRenderingContext2D, world: World, state: SimState, fading: readonly Fading[], now: number, glow: boolean): void {
  ctx.fillStyle = '#060a0f';
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  ctx.strokeStyle = '#0c2436';
  ctx.lineWidth = world.riverWidth ?? 36;
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(world.riverPath));

  ctx.strokeStyle = '#18212c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const edge of world.edges) {
    const a = world.nodes[edge.a]!;
    const b = world.nodes[edge.b]!;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  for (const f of fading) {
    const alpha = Math.max(0, 1 - (now - f.born) / FADE_MS) * 0.6;
    if (alpha <= 0) continue;
    ctx.strokeStyle = f.t.forged ? `rgba(255,75,58,${alpha})` : `rgba(143,243,255,${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(f.t.x1, f.t.y1);
    ctx.lineTo(f.t.x2, f.t.y2);
    ctx.stroke();
  }

  const a = state.agents;
  const n = a.x.length;
  ctx.fillStyle = '#3b4552';
  for (let i = 0; i < n; i++) if (a.reachedAt[i]! < 0 && !a.forged[i]) ctx.fillRect(a.x[i]! - 1.5, a.y[i]! - 1.5, 3, 3);
  if (glow) {
    ctx.shadowColor = '#8ff3ff';
    ctx.shadowBlur = 5;
  }
  ctx.fillStyle = '#8ff3ff';
  for (let i = 0; i < n; i++) if (a.reachedAt[i]! >= 0) ctx.fillRect(a.x[i]! - 1.5, a.y[i]! - 1.5, 3, 3);
  ctx.fillStyle = '#ff4b3a';
  ctx.shadowColor = '#ff4b3a';
  for (let i = 0; i < n; i++) if (a.forged[i]) ctx.fillRect(a.x[i]! - 1.5, a.y[i]! - 1.5, 3, 3);
  ctx.shadowBlur = 0;

  for (const tower of state.towers) {
    const down = state.tick >= tower.downAt;
    ctx.strokeStyle = down ? '#ff6b5e' : '#c9d2bd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (down) {
      ctx.moveTo(tower.x - 4, tower.y - 4);
      ctx.lineTo(tower.x + 4, tower.y + 4);
      ctx.moveTo(tower.x + 4, tower.y - 4);
      ctx.lineTo(tower.x - 4, tower.y + 4);
    } else {
      ctx.moveTo(tower.x, tower.y + 5);
      ctx.lineTo(tower.x, tower.y - 5);
      ctx.moveTo(tower.x - 4, tower.y - 2);
      ctx.lineTo(tower.x + 4, tower.y - 2);
    }
    ctx.stroke();
  }

  for (const poster of state.posters) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(poster.x - 6, poster.y - 6, 12, 12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(poster.x - 4, poster.y - 4, 3, 3);
    ctx.fillRect(poster.x + 1, poster.y - 4, 3, 3);
    ctx.fillRect(poster.x - 4, poster.y + 1, 3, 3);
    ctx.fillRect(poster.x + 1, poster.y + 1, 2, 2);
  }

  const s = world.shelter;
  ctx.fillStyle = '#c9a24d';
  ctx.fillRect(s.x - 10, s.y - 3, 20, 13);
  ctx.beginPath();
  ctx.moveTo(s.x - 13, s.y - 3);
  ctx.lineTo(s.x, s.y - 13);
  ctx.lineTo(s.x + 13, s.y - 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143,243,255,0.45)';
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.arc(s.x, s.y, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '18px VT323, monospace';
  for (const source of state.forgedSources) {
    ctx.fillStyle = '#ff4b3a';
    ctx.beginPath();
    ctx.moveTo(source.x, source.y - 8);
    ctx.lineTo(source.x + 8, source.y);
    ctx.lineTo(source.x, source.y + 8);
    ctx.lineTo(source.x - 8, source.y);
    ctx.fill();
    ctx.strokeStyle = '#ff4b3a';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(source.x, source.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff8b7f';
    const right = source.x < MAP_W - 170;
    ctx.textAlign = right ? 'left' : 'right';
    ctx.fillText(state.forgedAccepted > 0 ? 'FORGED · SPREADING' : 'FORGED · REJECTED', source.x + (right ? 20 : -20), source.y + 4);
    ctx.textAlign = 'left';
  }
}

export function CityCanvas({ world, state, glow, placing, label, onMapClick }: CityCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(state);
  const fading = useRef<Fading[]>([]);
  const lastTick = useRef(-1);
  latest.current = state;

  // Draw at the size it appears on screen, so the map stays sharp when the stage is scaled up.
  const scale = useStageScale();
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    const render = (time: number) => {
      const dpr = Math.min(3, Math.max(1, (window.devicePixelRatio || 1) * scale));
      const width = el.clientWidth;
      const height = (width * MAP_H) / MAP_W;
      if (el.width !== Math.round(width * dpr)) {
        el.width = Math.round(width * dpr);
        el.height = Math.round(height * dpr);
      }
      ctx.setTransform((el.width / MAP_W), 0, 0, el.height / MAP_H, 0, 0);
      const s = latest.current;
      if (s.tick !== lastTick.current) {
        lastTick.current = s.tick;
        fading.current = [...fading.current.filter((f) => time - f.born < FADE_MS), ...s.transfers.map((t) => ({ t, born: time }))].slice(-300);
      }
      draw(ctx, world, s, fading.current, time, glow);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [world, glow, scale]);

  function click(event: MouseEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    onMapClick(((event.clientX - rect.left) / rect.width) * MAP_W, ((event.clientY - rect.top) / rect.height) * MAP_H);
  }

  return (
    <canvas
      ref={canvas}
      className={`city-canvas${placing ? ' city-canvas--placing' : ''}`}
      role="img"
      aria-label={label}
      onClick={click}
    />
  );
}
