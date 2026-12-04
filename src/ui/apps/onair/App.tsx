// Read On Air (designs/retro-os/P8OnAir): a teleprompter for reading a signed page over radio,
// with codes spelled in the ICAO alphabet, an offline voice, and a microphone level check.
import { useEffect, useRef, useState } from 'react';
import { toScript } from '../../../core/carriers/onair.ts';
import { audioContext, closeAudio } from '../../audio/sound.ts';
import { canSpeak, speakLines, stopSpeaking } from '../../audio/speech.ts';
import { genuinePages } from '../../data/useEdition.ts';
import type { AppCtx } from '../types.ts';
import { levelOf, paceSeconds, VENUES } from './model.ts';
import type { Venue } from './model.ts';

function MicLevel() {
  const [level, setLevel] = useState<{ db: number; advice: string } | null>(null);
  const [state, setState] = useState<'off' | 'starting' | 'on'>('off');
  const [error, setError] = useState('');
  // Releases the microphone; it runs once and then resets, so Stop followed by closing the window
  // no longer closes the audio context twice (an uncaught InvalidStateError in the QA pass).
  const release = useRef<() => void>(() => undefined);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release.current();
    };
  }, []);

  function stop() {
    release.current();
    release.current = () => undefined;
    setLevel(null);
    setState('off');
  }

  async function start() {
    setState('starting');
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        // The window closed while the browser asked for the microphone: give it straight back.
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const ctx = audioContext();
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      const id = window.setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        setLevel(levelOf(data));
      }, 250);
      release.current = () => {
        window.clearInterval(id);
        stream.getTracks().forEach((t) => t.stop());
        closeAudio(ctx);
      };
      setState('on');
    } catch {
      setState('off');
      setError('No microphone available.');
    }
  }

  return (
    <section className="gs-panel" aria-label="Level">
      <div className="gs-label">Level</div>
      <div style={{ height: 14, border: '1px solid #1a1a1a', background: '#ffffff' }} aria-hidden="true">
        <div style={{ height: '100%', width: `${level ? Math.round(((level.db + 60) / 63) * 100) : 0}%`, background: '#155d2c' }} />
      </div>
      <p className="gs-note" aria-live="polite">
        {level ? `${level.db} dB · ${level.advice}` : error || '-60 to +3 dB'}
      </p>
      {/* Keyed on the state, not on a first reading, so a second press cannot open a second microphone. */}
      <button type="button" className="gs-btn" disabled={state === 'starting'} onClick={() => (state === 'on' ? stop() : void start())}>
        {state === 'on' ? 'Stop level check' : state === 'starting' ? 'Starting…' : 'Check my level'}
      </button>
    </section>
  );
}

export function OnAirApp({ ctx }: { ctx: AppCtx }) {
  const pages = genuinePages(ctx.edition).filter((p) => 'rows' in p.page.body);
  const [pageNo, setPageNo] = useState(310);
  const [current, setCurrent] = useState(0);
  const [reading, setReading] = useState(false);
  const [venue, setVenue] = useState<Venue>('radio');
  const page = (pages.find((p) => p.page.header.page === pageNo) ?? pages[0])?.page;
  const script = page ? toScript(page) : [];
  useEffect(() => stopSpeaking, []);

  function read() {
    const ok = speakLines(script, { onLine: setCurrent, onDone: () => setReading(false) });
    setReading(ok);
  }

  return (
    <div className="gs onair">
      <div className="gs-row" role="group" aria-label="Channel">
        {pages.map((p) => (
          <button
            key={p.page.header.page}
            type="button"
            className="gs-btn"
            aria-pressed={p.page.header.page === page?.header.page}
            onClick={() => {
              setPageNo(p.page.header.page);
              setCurrent(0);
            }}
          >
            P{p.page.header.page}
          </button>
        ))}
      </div>
      <div className="gs-label">
        Read On Air · P{page?.header.page} {page?.header.title}
      </div>
      <ol className="gs-panel gs-mono" style={{ margin: 0, paddingLeft: 32, maxHeight: 300, overflow: 'auto' }} aria-label="Script">
        {script.map((line, i) => (
          <li key={i} style={i === current ? { background: '#ffd84a', color: '#000000' } : undefined} aria-current={i === current ? 'step' : undefined}>
            {line}
          </li>
        ))}
      </ol>
      <p className="gs-note">
        Pace: slow · about {paceSeconds(script)} s · {canSpeak() ? 'offline voice where available' : 'no voice on this device: read it yourself'}
      </p>
      <div className="gs-row">
        <button type="button" className="gs-btn" onClick={() => setCurrent((c) => Math.min(script.length - 1, c + 1))}>
          Practise: next line
        </button>
        <button type="button" className="gs-btn gs-btn--primary" onClick={() => (reading ? (stopSpeaking(), setReading(false)) : read())} disabled={!canSpeak()}>
          {reading ? 'Stop reading' : 'Read it for me'}
        </button>
      </div>
      <div className="gs-cols">
        <MicLevel />
        <fieldset className="gs-panel" style={{ margin: 0 }}>
          <legend className="gs-label">Where are you reading it?</legend>
          {VENUES.map((v) => (
            <label key={v.id} className="gs-row">
              <input type="radio" name="venue" checked={venue === v.id} onChange={() => setVenue(v.id)} />
              {v.label}
            </label>
          ))}
          <p className="gs-note">{VENUES.find((v) => v.id === venue)?.tip}</p>
        </fieldset>
      </div>
      <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p>
    </div>
  );
}
