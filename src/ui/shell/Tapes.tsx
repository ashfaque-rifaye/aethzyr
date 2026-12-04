// The VHS dual boot: choose a tape (designs/retro-os/OSBoot.dc.html), then the rewind transition
// (OSRewind.dc.html) between operating systems. In the Plain mood and with reduced motion the
// rewind is a still card, with no moving bands.
import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { DRILL_BRIEF, DRILL_NAME } from '../apps/city/drill.ts';
import { CALM_SWAP_MS, isCalm } from './motion.ts';
import type { Mood } from './VhsFrame.tsx';
import { prefersReducedMotion, useTapeCounter } from './VhsFrame.tsx';
import './tapes.css';

export type TapeId = 'A' | 'B';

export const TAPES: Readonly<Record<TapeId, { title: string; label: string; subtitle: string; color: string }>> = {
  A: { title: 'GhostOS 98', label: 'GHOST OS 98', subtitle: 'PC · grey windows · taskbar', color: '#49c5b6' },
  B: { title: 'Phantom System 8', label: 'PHANTOM SYSTEM 8', subtitle: 'menu bar · silver windows', color: '#ff9398' },
};

/**
 * The only place the inspirations are named (safety.md allows exactly these lines, as plain text on
 * the boot screen): descriptive credit for original tribute skins, with no logos, fonts or sounds.
 */
export const INSPIRED_BY: Readonly<Record<TapeId, string>> = { A: 'inspired by Windows 98', B: 'inspired by Mac OS 8' };
export const TRIBUTE_NOTE = 'Original tribute skins. Not affiliated with Microsoft or Apple.';

function Cassette({ tape, selected, onSelect }: { tape: TapeId; selected: boolean; onSelect: () => void }) {
  const t = TAPES[tape];
  return (
    <button
      type="button"
      className={`boot-tape${selected ? ' is-selected' : ''}`}
      style={{ ['--tape' as string]: t.color }}
      aria-pressed={selected}
      aria-label={`Insert tape ${tape}: ${t.title}`}
      onClick={onSelect}
    >
      <span className="boot-tape-label">
        <span className="boot-tape-name">{t.label}</span>
        <span className="boot-tape-sub">{t.subtitle}</span>
      </span>
      <span className="boot-tape-window" aria-hidden="true">
        <span className={`boot-reel${tape === 'A' ? ' is-full' : ''}`} />
        <span className={`boot-reel${tape === 'B' ? ' is-full' : ''}`} />
      </span>
      <span className="boot-tape-caption">{selected ? `▲ TAPE ${tape} · SELECTED` : `TAPE ${tape}`}</span>
    </button>
  );
}

export function BootScreen({ onStart }: { onStart: (tape: TapeId) => void }) {
  const [tape, setTape] = useState<TapeId>('A');
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') setTape('A');
    if (event.key === 'ArrowRight') setTape('B');
  }
  return (
    <div className="boot" onKeyDown={keys}>
      <div className="boot-bezel">
        <div className="boot-screen">
          <div className="boot-osd boot-osd--left" aria-hidden="true">
            PLAY ▶
          </div>
          <div className="boot-osd boot-osd--right" aria-hidden="true">
            SP 00:00:00
          </div>
          <h1 className="boot-title">
            <span className="boot-brand">AETHZYR</span>
            <span className="boot-logo">GHOST SIGNAL</span>
            <span className="boot-script">dual boot</span>
          </h1>
          <div className="boot-tapes" role="group" aria-label="Choose a tape">
            {(['A', 'B'] as const).map((id) => (
              <div key={id} className="boot-tape-col">
                <Cassette tape={id} selected={tape === id} onSelect={() => setTape(id)} />
                <p className="boot-inspired">{INSPIRED_BY[id]}</p>
              </div>
            ))}
          </div>
          <button type="button" className="boot-start" onClick={() => onStart(tape)} autoFocus>
            PRESS START
          </button>
          <div className="boot-drill">
            <span className="boot-chip">{DRILL_NAME}</span>
            <p className="boot-drill-brief">{DRILL_BRIEF}</p>
          </div>
          <span className="boot-channel">CH 03</span>
        </div>
      </div>
      <div className="boot-deck" aria-hidden="true">
        <span className="boot-slot" />
        <span className="boot-display">TAPE {tape} READY</span>
        <span className="boot-keys">
          <span>◀◀</span>
          <span>▶</span>
          <span>■</span>
          <span>▶▶</span>
          <span>⏏</span>
        </span>
      </div>
      <p className="boot-note">Each OS lives on its own tape. Swap tapes any time to switch the OS. DEMO / FICTION · NOT A REAL ALERT</p>
      <p className="boot-note boot-tribute">{TRIBUTE_NOTE}</p>
    </div>
  );
}

export interface RewindProps {
  readonly from: TapeId;
  readonly to: TapeId;
  readonly mood: Mood;
  /** Freeze at this progress (0–1) instead of playing; used by the deep link. */
  readonly frozenAt?: number;
  readonly onDone: () => void;
}

export const REWIND_MS = 1800;

export function Rewind({ from, to, mood, frozenAt, onDone }: RewindProps) {
  const [progress, setProgress] = useState(frozenAt ?? 0);
  const counter = useTapeCounter(12 * 60 + 48);
  // Calm (Plain mood or reduced motion): a still card with nothing moving on it, then the new tape.
  const plain = isCalm(mood, prefersReducedMotion());
  useEffect(() => {
    if (frozenAt !== undefined) return;
    if (plain) {
      const id = window.setTimeout(onDone, CALM_SWAP_MS);
      return () => window.clearTimeout(id);
    }
    const total = REWIND_MS;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - started) / total);
      setProgress(p);
      if (p >= 1) onDone();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [frozenAt, plain, onDone]);

  return (
    <div className="vhs-stage">
      <div className="vhs-bezel">
        <div className={`rewind${plain ? ' rewind--plain' : ''}`} role="status" aria-live="polite">
          {!plain ? (
            <div className="rewind-bands" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="rewind-band" style={{ animationDelay: `${-i * 0.37}s` }} />
              ))}
              <div className="rewind-noise" />
            </div>
          ) : null}
          <div className="rewind-osd rewind-osd--left">◀◀ REWIND</div>
          <div className="rewind-osd rewind-osd--right">SP {counter}</div>
          <div className="rewind-card">
            <span className="rewind-kicker">SWITCHING OPERATING SYSTEM</span>
            <div className="rewind-tapes">
              <span className="rewind-tape">
                <span className="rewind-cassette" style={{ ['--tape' as string]: TAPES[from].color }}>
                  <span>{TAPES[from].label}</span>
                </span>
                <span className="rewind-state">EJECTING {from}</span>
              </span>
              <svg width="120" height="60" viewBox="0 0 120 60" aria-hidden="true">
                <circle cx="30" cy="30" r="24" fill="none" stroke="#ffffff" strokeWidth="3" />
                <path d="M30 6 v48 M6 30 h48 M13 13 l34 34 M47 13 l-34 34" stroke="#ffffff" strokeWidth="2" />
                <circle cx="90" cy="30" r="24" fill="none" stroke="#ffffff" strokeWidth="3" />
                <path d="M90 6 v48 M66 30 h48 M73 13 l34 34 M107 13 l-34 34" stroke="#ffffff" strokeWidth="2" />
              </svg>
              <span className="rewind-tape">
                <span className="rewind-cassette is-loading" style={{ ['--tape' as string]: TAPES[to].color }}>
                  <span>{TAPES[to].label}</span>
                </span>
                <span className="rewind-state rewind-state--to">LOADING {to}</span>
              </span>
            </div>
            {!plain ? (
              <div className="rewind-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Switching tapes">
                <div style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            ) : null}
            <span className="rewind-note">Your pages, mailbag and keys come with you.</span>
          </div>
          <div className="rewind-osd rewind-osd--bottom">CH 03 · TRACKING ▒▒▒░</div>
        </div>
      </div>
    </div>
  );
}
