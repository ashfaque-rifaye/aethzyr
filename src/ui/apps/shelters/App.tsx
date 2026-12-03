// Shelters (designs/retro-os/P8Shelters): the signed P310 page, plus a hand-drawn pin board of the
// same shelters that works offline. Directions are quoted from the page, never invented.
import { useMemo } from 'react';
import { demoWorld } from '../../../core/sim/world.ts';
import { speakLines } from '../../audio/speech.ts';
import { hhmm } from '../../clock.ts';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import type { AppCtx } from '../types.ts';
import { pinFor, shelters } from './model.ts';

const COLOURS = { OPEN: '#155d2c', FULL: '#8a5a00', SHUT: '#8a1208' } as const;
const WORDS = { OPEN: 'open', FULL: 'full', SHUT: 'shut' } as const;

export function SheltersApp({ ctx }: { ctx: AppCtx }) {
  const world = useMemo(() => demoWorld(), []);
  const received = ctx.edition?.pages.get(310)?.received;
  const page = received?.kind === 'genuine' ? received.signed.page : null;
  const list = useMemo(() => shelters(page), [page]);
  if (!page || received?.kind !== 'genuine') return <p className="gs">Waiting for a signed P310…</p>;
  const nearest = list.find((s) => s.status === 'OPEN');
  return (
    <div className="gs shelters">
      <div className="gs-cols">
        <section>
          <TeletextPage page={page} size={ctx.variant === 'pilot' ? 13 : 15} />
          <p className="gs-note gs-good">
            SEAL OK · {received.key.issuer} · valid to {hhmm(page.header.expires)}
          </p>
        </section>
        <section className="gs-panel" aria-label="Pin board map">
          <div className="gs-label">Pin board · hand-drawn map (works offline)</div>
          <svg className="gs-svg" viewBox="0 0 760 400" role="img" aria-label={`Map: ${list.map((s) => `${s.name}, ${WORDS[s.status]}`).join('; ')}`}>
            <rect width="760" height="400" fill="#f4ecd2" />
            <path d={world.riverPath} fill="none" stroke="#7fa7c9" strokeWidth="30" />
            {world.edges.map((e, i) => {
              const a = world.nodes[e.a]!;
              const b = world.nodes[e.b]!;
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8a7a5a" strokeWidth="3" />;
            })}
            <text x="64" y="38" fontSize="18" fill="#1a1a1a">water tower</text>
            <circle cx={world.riverside.x} cy={world.riverside.y} r="9" fill="#0a1f6e" />
            <text x={world.riverside.x + 14} y={world.riverside.y + 6} fontSize="18" fill="#0a1f6e">you</text>
            {list.map((s, i) => {
              const p = pinFor(world, s, i);
              return (
                <g key={s.name}>
                  {s.status === 'SHUT' ? (
                    <path d={`M${p.x - 9} ${p.y - 9} L${p.x + 9} ${p.y + 9} M${p.x + 9} ${p.y - 9} L${p.x - 9} ${p.y + 9}`} stroke={COLOURS.SHUT} strokeWidth="4" />
                  ) : (
                    <circle cx={p.x} cy={p.y} r="11" fill={COLOURS[s.status]} stroke="#1a1a1a" strokeWidth="2" />
                  )}
                  <text x={p.x + 15} y={p.y - 12} fontSize="17" fill="#1a1a1a">
                    {s.name}
                  </text>
                </g>
              );
            })}
          </svg>
          <ul className="gs-note" style={{ margin: 0, paddingLeft: 18 }}>
            {list.map((s) => (
              <li key={s.name}>
                <strong className={`gs-status gs-status--${WORDS[s.status]}`}>● {WORDS[s.status]}</strong>: {s.name}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {nearest ? (
        <section className="gs-panel" aria-label="Directions">
          <div className="gs-label">Directions (quoted from P310)</div>
          <p style={{ margin: 0 }}>
            {nearest.name}: {nearest.details}
          </p>
          <div className="gs-row">
            <button type="button" className="gs-btn" onClick={() => speakLines([`${nearest.name}. ${nearest.details}`])}>
              Read directions
            </button>
            <button type="button" className="gs-btn" onClick={() => window.print()}>
              Print map
            </button>
          </div>
        </section>
      ) : null}
      {page.header.demo ? <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p> : null}
    </div>
  );
}
