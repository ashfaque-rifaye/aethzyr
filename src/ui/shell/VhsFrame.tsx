// The VHS CRT frame: rainbow bezel, on-screen display and (Haunted mood only) scanlines and
// vignette. The Plain mood, and prefers-reduced-motion, turn the effects off: they are not drawn at
// all, and the screens inside (Signal Lost) learn the same through useCalm().
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { isCalm } from './motion.ts';
import './vhs.css';

/** True when nothing decorative may move or flicker. Outside a VHS frame, stay calm. */
const CalmContext = createContext(true);

export function useCalm(): boolean {
  return useContext(CalmContext);
}

export type Mood = 'haunted' | 'plain';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function defaultMood(): Mood {
  return prefersReducedMotion() ? 'plain' : 'haunted';
}

/** Tape counter: hours:minutes:seconds into the tape, starting where the demo tape is cued. */
export function useTapeCounter(startSeconds: number): string {
  const [seconds, setSeconds] = useState(startSeconds);
  useEffect(() => {
    const started = performance.now();
    const id = window.setInterval(() => setSeconds(startSeconds + Math.floor((performance.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [startSeconds]);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export interface VhsFrameProps {
  readonly tape: string;
  readonly mood: Mood;
  readonly counterStart?: number;
  readonly osdLeft?: number;
  readonly osdTop?: number;
  readonly osdRight?: number;
  readonly background?: string;
  readonly children: ReactNode;
}

export function VhsFrame({
  tape,
  mood,
  counterStart = 47 * 60,
  osdLeft = 170,
  osdTop = 14,
  osdRight = 60,
  background = '#127a76',
  children,
}: VhsFrameProps) {
  const counter = useTapeCounter(counterStart);
  const calm = isCalm(mood, prefersReducedMotion());
  return (
    <CalmContext.Provider value={calm}>
      <div className="vhs-stage">
        <div className="vhs-bezel">
          <div className={`vhs-screen vhs-screen--${mood}`} style={{ background }}>
            {children}
            <div className="vhs-osd" style={{ left: osdLeft, top: osdTop }} aria-hidden="true">
              PLAY ▶ {tape}
            </div>
            <div className="vhs-osd vhs-osd--right" style={{ top: osdTop, right: osdRight }} aria-label={`Tape counter ${counter}`}>
              SP {counter}
            </div>
            {!calm ? (
              <>
                <div className="vhs-scan" aria-hidden="true" />
                <div className="vhs-vig" aria-hidden="true" />
              </>
            ) : null}
          </div>
        </div>
      </div>
    </CalmContext.Provider>
  );
}
