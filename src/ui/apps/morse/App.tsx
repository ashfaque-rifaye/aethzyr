// Morse Beacon (designs/retro-os/OS98Morse): readable with no app. Beeps at 600 Hz, a small flash
// panel at 5 wpm (never more than 3 flashes a second), or the torch where the phone allows it.
import { useEffect, useRef, useState } from 'react';
import { flashSchedule, flashWpm, LOOP_SECONDS, MAX_BEACON_CHARS, maxFlashesPerSecond, timing, toMorseString } from '../../../core/carriers/morse/morse.ts';
import type { Segment } from '../../../core/carriers/morse/morse.ts';
import { MORSE_TONE_HZ } from '../../../core/carriers/sound/tones.ts';
import { audioContext, closeAudio, scheduleTone } from '../../audio/sound.ts';
import { prefersReducedMotion } from '../../shell/VhsFrame.tsx';
import type { AppCtx } from '../types.ts';

type Output = 'beep' | 'flash' | 'torch';

/** Loop every 30 s, or 2 s after the message ends if it is longer than that. */
export function loopDelayMs(schedule: readonly Segment[]): number {
  const duration = schedule.reduce((sum, s) => sum + s.ms, 0);
  return Math.max(LOOP_SECONDS * 1000, duration + 2000);
}

/**
 * Torch control behind feature detection (some Android phones). Returns null where unsupported.
 * `release` stops the camera, which also turns the torch off: Stop used to leave both on.
 */
async function openTorch(): Promise<{ light: (on: boolean) => void; release: () => void } | null> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const track = stream.getVideoTracks()[0];
    const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
    const release = () => stream.getTracks().forEach((t) => t.stop());
    if (!track || !caps.torch) {
      release();
      return null;
    }
    return { light: (on: boolean) => void track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => undefined), release };
  } catch {
    return null;
  }
}

export function MorseApp(_props: { ctx: AppCtx }) {
  const [text, setText] = useState('SOS P310');
  const [output, setOutput] = useState<Output>('beep');
  const [optIn, setOptIn] = useState(false);
  const [running, setRunning] = useState(false);
  const [lit, setLit] = useState(false);
  const [note, setNote] = useState('');
  const timers = useRef<number[]>([]);
  const stopRef = useRef<() => void>(() => undefined);
  // Each Start is one run; a Stop (or closing the window) while the torch permission is pending
  // ends that run, so it cannot start beaconing afterwards.
  const runId = useRef(0);
  const wpm = flashWpm({ optIn });
  const schedule: Segment[] = output === 'beep' ? timing(text, 12) : flashSchedule(text, { optIn });
  const reduced = prefersReducedMotion();

  function stop() {
    runId.current++;
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    stopRef.current();
    stopRef.current = () => undefined;
    setLit(false);
    setRunning(false);
  }
  useEffect(() => stop, []);

  async function start() {
    stop();
    const run = runId.current;
    setNote('');
    setRunning(true);
    let light: (on: boolean) => void = setLit;
    if (output === 'torch') {
      const torch = await openTorch();
      if (run !== runId.current) {
        torch?.release();
        return;
      }
      if (!torch) {
        setNote('No torch control on this device: using the screen flash panel instead.');
      } else {
        light = torch.light;
        stopRef.current = torch.release;
      }
    }
    // One audio context for the whole beacon, closed by Stop. A new context on every loop left the
    // previous one open, one more every 30 seconds.
    const audio = output === 'beep' ? audioContext() : null;
    if (audio) {
      void audio.resume();
      stopRef.current = () => closeAudio(audio);
    }
    const loop = () => {
      if (audio) {
        scheduleTone(audio, schedule, audio.currentTime + 0.05, MORSE_TONE_HZ);
      } else {
        let t = 0;
        for (const seg of schedule) {
          timers.current.push(window.setTimeout(() => light(seg.on), t));
          t += seg.ms;
        }
        timers.current.push(window.setTimeout(() => light(false), t));
      }
      // Never start a loop before the last one has finished: overlapping loops would double the flash rate.
      timers.current.push(window.setTimeout(loop, loopDelayMs(schedule)));
    };
    loop();
  }

  return (
    <div className="gs morse">
      <label className="gs-label" htmlFor="morse-text">
        Message (short is best: SOS, a page number, a shelter code)
      </label>
      <input
        id="morse-text"
        className="gs-field gs-mono"
        maxLength={MAX_BEACON_CHARS}
        value={text}
        onChange={(e) => setText(e.target.value.toUpperCase())}
      />
      <p className="gs-mono gs-panel" aria-label="Morse code">
        {toMorseString(text).replace(/\./g, '·').replace(/-/g, '–') || '—'}
      </p>
      <p className="gs-label">
        {running ? 'Sending' : 'Ready'} · {output === 'beep' ? '12' : wpm} wpm · loop every {LOOP_SECONDS} s
      </p>
      <fieldset className="gs-panel" style={{ margin: 0 }}>
        <legend className="gs-label">Send as</legend>
        {(
          [
            ['beep', 'Beeps (600 Hz)'],
            ['flash', 'Screen flash (small panel)'],
            ['torch', 'Torch (some Android phones)'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="gs-row">
            <input type="radio" name="morse-out" checked={output === value} onChange={() => setOutput(value)} disabled={running} />
            {label}
          </label>
        ))}
        <label className="gs-row">
          <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} disabled={running} />
          Faster flash (opt-in, still capped below 3 a second)
        </label>
      </fieldset>
      <p className="gs-note">
        Speed {wpm} wpm · this message peaks at {maxFlashesPerSecond(flashSchedule(text, { optIn }))} flashes in any second (limit 3).
        {reduced ? ' Reduce motion is on: the flash panel only lights while you are sending.' : ''}
      </p>
      <div
        className="morse-panel"
        aria-hidden="true"
        style={{ width: 'min(340px, 100%)', height: 120, border: '2px solid #1a1a1a', background: lit ? '#ffffff' : '#1a1a1a' }}
      />
      {note ? <p className="gs-note" role="status">{note}</p> : null}
      <div className="gs-row">
        <button type="button" className="gs-btn" onClick={stop} disabled={!running}>
          Stop
        </button>
        <button type="button" className="gs-btn gs-btn--primary" onClick={() => void start()} disabled={running || !toMorseString(text)}>
          Start beacon
        </button>
      </div>
    </div>
  );
}
