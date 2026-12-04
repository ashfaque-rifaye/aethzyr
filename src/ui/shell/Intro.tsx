// The opening, before the boot screen: about 10 seconds of a dead channel coming to life. VHS
// tracking noise and static, a flickering AETHZYR / GHOST SIGNAL title, a slow fade from static to
// our own test card, and a typed "Searching for a signal..." then "SIGNAL FOUND".
// Rules (safety.md): any key, click or tap skips it, and it says so. It plays in full on the first
// visit only, then a 2-second version. With reduced motion or the Plain mood it is a still title
// card for 2 seconds. The title dips twice a second at most and each tracking band passes a point
// once a second, both under 3 flashes a second. The hum is two low sine tones checked by the tone
// guard, far from any alert tone, and it only starts when the person turns the sound on. The DEMO /
// FICTION label is always on screen. The app preloads meanwhile (preload.ts).
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { assertSafeTones, HUM_HZ } from '../../core/carriers/sound/tones.ts';
import { TestCard } from '../apps/setup/App.tsx';
import { closesOnKey } from '../apps/signallost/model.ts';
import { audioContext, closeAudio } from '../audio/sound.ts';
import { preloadApp } from '../preload.ts';
import { isCalm } from './motion.ts';
import { prefersReducedMotion } from './VhsFrame.tsx';
import type { Mood } from './VhsFrame.tsx';
import './intro.css';

export type IntroKind = 'full' | 'short' | 'still';

export const INTRO_MS: Readonly<Record<IntroKind, number>> = { full: 10_000, short: 2_000, still: 2_000 };
export const INTRO_SEEN_KEY = 'ghost-signal:intro-seen';
const SEARCHING = 'Searching for a signal...';
const FOUND = 'SIGNAL FOUND';
/** Typing speed: one character every 55 ms. */
const TYPE_MS = 55;

export function introKind(seen: boolean, calm: boolean): IntroKind {
  return calm ? 'still' : seen ? 'short' : 'full';
}

export function introSeen(): boolean {
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Private mode: the full intro may play again next time.
  }
}

/** Start the hum for `ms`; returns a function that fades it out. */
function startHum(ms: number): () => void {
  let ctx: AudioContext;
  try {
    ctx = audioContext();
  } catch {
    return () => undefined;
  }
  const tones = assertSafeTones(HUM_HZ.map((hz) => ({ hz, ms })));
  const master = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  master.connect(filter).connect(ctx.destination);
  const now = ctx.currentTime;
  const end = now + Math.max(1.5, ms / 1000);
  master.gain.setValueAtTime(0, now);
  master.gain.linearRampToValueAtTime(0.05, now + 1);
  master.gain.setValueAtTime(0.05, end - 0.8);
  master.gain.linearRampToValueAtTime(0, end);
  for (const tone of tones) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = tone.hz;
    osc.connect(master);
    osc.start(now);
    osc.stop(end + 0.05);
  }
  void ctx.resume();
  let stopped = false;
  return () => {
    // Runs once: the sound button and the end of the intro can both stop the hum.
    if (stopped) return;
    stopped = true;
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      window.setTimeout(() => closeAudio(ctx), 500);
    } catch {
      closeAudio(ctx);
    }
  };
}

export interface IntroProps {
  readonly mood: Mood;
  /** The full intro has played on this device before. */
  readonly seen: boolean;
  readonly phone?: boolean;
  readonly onDone: () => void;
}

export function Intro({ mood, seen, phone = false, onDone }: IntroProps) {
  const [kind] = useState<IntroKind>(() => introKind(seen, isCalm(mood, prefersReducedMotion())));
  const [typed, setTyped] = useState(kind === 'still' ? FOUND : '');
  const [sound, setSound] = useState(false);
  const stopHum = useRef<(() => void) | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const started = useRef(performance.now());

  useEffect(() => {
    markIntroSeen();
    preloadApp();
  }, []);

  // The script: what is typed when, and when it ends.
  useEffect(() => {
    const timers: number[] = [];
    const type = (text: string, at: number) => {
      for (let i = 0; i <= text.length; i++) timers.push(window.setTimeout(() => setTyped(text.slice(0, i)), at + i * TYPE_MS));
    };
    if (kind === 'full') {
      type(SEARCHING, 1500);
      type(FOUND, 7600);
    } else if (kind === 'short') {
      type(FOUND, 250);
    }
    timers.push(window.setTimeout(() => done.current(), INTRO_MS[kind]));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [kind]);

  // Any key, click or tap skips (Tab, modifiers, and Enter or Space on the sound button do not).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const onButton = event.target instanceof Element && event.target.closest('button') !== null;
      if (closesOnKey(event.key, onButton)) done.current();
    };
    const onPointer = () => done.current();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  useEffect(() => () => stopHum.current?.(), []);

  function toggleSound(event: ReactPointerEvent<HTMLButtonElement> | ReactKeyboardEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (sound) {
      stopHum.current?.();
      stopHum.current = null;
      setSound(false);
    } else {
      stopHum.current = startHum(Math.max(1500, INTRO_MS[kind] - (performance.now() - started.current)));
      setSound(true);
    }
  }

  return (
    <main className={`intro intro--${kind}${phone ? ' intro--phone' : ''}`} aria-label="Ghost Signal intro" aria-describedby="intro-skip">
      <div className="vhs-stage">
        <div className="vhs-bezel">
          <div className="intro-screen">
            <div className={`intro-card${kind === 'still' ? '' : ' intro-reveal'}`}>
              <TestCard />
            </div>
            {kind !== 'still' ? (
              <svg className="intro-static" aria-hidden="true">
                <filter id="intro-static-noise">
                  <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" stitchTiles="stitch" />
                  <feColorMatrix type="saturate" values="0" />
                </filter>
                <rect width="100%" height="100%" filter="url(#intro-static-noise)" />
              </svg>
            ) : null}
            {kind === 'full' ? (
              <div className="intro-bands" aria-hidden="true">
                <div className="intro-band" />
                <div className="intro-band" />
                <div className="intro-band" />
              </div>
            ) : null}
            <h1 className={`intro-title${kind === 'full' ? ' intro-flicker' : ''}`}>
              <span className="intro-brand">AETHZYR</span>
              <span className="intro-logo">GHOST SIGNAL</span>
            </h1>
            <p className="intro-typed" role="status">
              {typed}
              <span className="intro-caret" aria-hidden="true">
                ▌
              </span>
            </p>
            <div className="intro-osd intro-osd--left" aria-hidden="true">
              PLAY ▶
            </div>
            <div className="intro-osd intro-osd--right" aria-hidden="true">
              CH 03
            </div>
            <p className="intro-demo">DEMO / FICTION · NOT A REAL ALERT</p>
            <p className="intro-skip" id="intro-skip">
              press any key to skip
            </p>
            <button
              type="button"
              className="intro-sound"
              aria-pressed={sound}
              onPointerDown={toggleSound}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  toggleSound(event);
                }
              }}
            >
              {sound ? '♪ Sound on' : '♪ Sound off'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
