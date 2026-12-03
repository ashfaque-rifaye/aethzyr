// Setup (designs/retro-os/OS98Setup): the first-run wizard. The area and language stay on this
// device. The test card is our own design, the chime is original (never an alert tone), and the
// practice drill opens the demo P300 in Clear Channel, the way a real alert would arrive.
import { useState } from 'react';
import { LANGS } from '../../../core/page/model.ts';
import { playChime } from '../../audio/sound.ts';
import { AREAS, saveSettings, useSettings } from '../../data/settings.ts';
import { GHOST } from '../../skins/os98/icons.tsx';
import type { AppCtx } from '../types.ts';
import { AREA_NAMES, COLOUR_BARS, firstStep, GREY_STEPS, LANG_NAMES, STEPS, stepMark } from './model.ts';
import './setup.css';

const HEADINGS = ['Choose your area', 'Choose your language', 'Calibrate your receiver', 'Run a practice drill'] as const;

export function TestCard() {
  return (
    <svg className="setup-card" viewBox="0 0 280 190" role="img" aria-label="Ghost Signal test card: eight colour bars, the ghost in a circle, two finder squares and eight grey steps">
      <rect width="280" height="190" fill="#2a2a2a" />
      {COLOUR_BARS.map((colour, i) => (
        <rect key={colour} x={i * 35} y="0" width="35" height="36" fill={colour} />
      ))}
      <circle cx="140" cy="95" r="46" fill="#1c1c1c" stroke="#ffffff" strokeWidth="2" />
      <g transform="translate(122 79) scale(3.6)" style={{ shapeRendering: 'crispEdges' }}>
        <path fill="#ffffff" d={GHOST} />
      </g>
      {[8, 242].map((x) => (
        <g key={x}>
          <rect x={x - 3} y="45" width="36" height="36" fill="#ffffff" />
          <rect x={x} y="48" width="30" height="30" fill="#000000" />
          <rect x={x + 4} y="52" width="22" height="22" fill="#ffffff" />
          <rect x={x + 8} y="56" width="14" height="14" fill="#000000" />
        </g>
      ))}
      {GREY_STEPS.map((grey, i) => (
        <rect key={grey} x={i * 35} y="154" width="35" height="36" fill={grey} />
      ))}
    </svg>
  );
}

function Art() {
  return (
    <svg className="setup-art" viewBox="0 0 220 470" aria-hidden="true">
      <rect width="220" height="470" fill="url(#setup-sky)" />
      <defs>
        <linearGradient id="setup-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1f6e" />
          <stop offset="0.6" stopColor="#1c3f8f" />
          <stop offset="1" stopColor="#2a8f9f" />
        </linearGradient>
      </defs>
      <g fill="#ffffff" opacity="0.9">
        <circle cx="30" cy="40" r="1.5" />
        <circle cx="170" cy="70" r="1.5" />
        <circle cx="90" cy="110" r="1" />
        <circle cx="190" cy="160" r="1" />
        <circle cx="40" cy="200" r="1" />
      </g>
      <path d="M110 120 L80 400 H140 Z" fill="none" stroke="#c3c3c3" strokeWidth="3" />
      <path d="M95 260 L125 260 M88 330 L132 330 M102 190 L118 190" stroke="#c3c3c3" strokeWidth="3" />
      <circle cx="110" cy="118" r="8" fill="#ff9398" />
      <g fill="none" stroke="#ff9398" strokeWidth="2">
        <path d="M88 96 a30 30 0 0 1 44 0" />
        <path d="M74 82 a50 50 0 0 1 72 0" opacity="0.6" />
        <path d="M60 68 a70 70 0 0 1 100 0" opacity="0.3" />
      </g>
      <g transform="translate(150 360) scale(4)" style={{ shapeRendering: 'crispEdges' }}>
        <path fill="#e8f7ff" d={GHOST} />
      </g>
      <rect x="0" y="420" width="220" height="50" fill="#0a3a2a" />
    </svg>
  );
}

export function SetupApp({ ctx }: { ctx: AppCtx }) {
  const settings = useSettings();
  const [step, setStep] = useState(() => firstStep(ctx.screen));
  const [checks, setChecks] = useState({ grey: false, camera: false, chime: false });
  const [cameraNote, setCameraNote] = useState('');
  const [drilled, setDrilled] = useState(false);
  const id = STEPS[step]?.id ?? 'area';
  const last = step === STEPS.length - 1;
  const tick = (key: keyof typeof checks) => setChecks((c) => ({ ...c, [key]: !c[key] }));

  async function testCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNote('No camera on this device. Pages still arrive by sound and Morse.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      for (const track of stream.getTracks()) track.stop();
      setChecks((c) => ({ ...c, camera: true }));
      setCameraNote('Camera works. Nothing was recorded or sent.');
    } catch {
      setCameraNote('No camera access. Pages still arrive by sound and Morse.');
    }
  }

  function finish() {
    saveSettings({ setupDone: true });
    ctx.close?.();
  }

  return (
    <div className={`gs setup setup--${ctx.variant}`}>
      {ctx.variant === 'pilot' ? null : <Art />}
      <div className="setup-main">
        <h2 className="setup-heading">{HEADINGS[step]}</h2>
        <ol className="setup-steps" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s.id} className={i === step ? 'is-current' : i > step ? 'is-todo' : undefined} aria-current={i === step ? 'step' : undefined}>
              {stepMark(i, step)} {s.label}
              {i < step && s.id === 'area' ? `: ${AREA_NAMES[settings.area] ?? settings.area}` : ''}
              {i < step && s.id === 'lang' ? `: ${LANG_NAMES[settings.lang]}` : ''}
            </li>
          ))}
        </ol>

        {id === 'area' ? (
          <fieldset className="setup-choices">
            <legend>Which area are you in?</legend>
            {AREAS.map((area) => (
              <label key={area}>
                <input type="radio" name="setup-area" checked={settings.area === area} onChange={() => saveSettings({ area })} />
                {AREA_NAMES[area]}
              </label>
            ))}
            <p className="gs-note">Pages for other areas are dimmed and marked "not your area". The choice stays on this device, and Ghost Signal never reads your location.</p>
          </fieldset>
        ) : null}

        {id === 'lang' ? (
          <fieldset className="setup-choices">
            <legend>Which language do you read?</legend>
            {LANGS.map((lang) => (
              <label key={lang}>
                <input type="radio" name="setup-lang" checked={settings.lang === lang} onChange={() => saveSettings({ lang })} />
                {LANG_NAMES[lang]}
              </label>
            ))}
            <p className="gs-note">This demo edition is in English only. Your choice is saved for editions that carry more languages.</p>
          </fieldset>
        ) : null}

        {id === 'card' ? (
          <div className="setup-cardrow">
            <div className="setup-cardframe">
              <TestCard />
            </div>
            <div className="setup-checks">
              <label>
                <input type="checkbox" checked={checks.grey} onChange={() => tick('grey')} />I can see all 8 grey steps
              </label>
              <label>
                <input type="checkbox" checked={checks.camera} onChange={() => tick('camera')} />
                My camera works
              </label>
              <button type="button" className="gs-btn" onClick={() => void testCamera()}>
                Test camera
              </button>
              {cameraNote ? (
                <span className="gs-note" role="status">
                  {cameraNote}
                </span>
              ) : null}
              <label>
                <input type="checkbox" checked={checks.chime} onChange={() => tick('chime')} />I heard the test chime
              </label>
              <button type="button" className="gs-btn" onClick={() => void playChime()}>
                ♪ Play test chime
              </button>
              <span className="gs-note">Original chime, never a real alert tone.</span>
            </div>
          </div>
        ) : null}

        {id === 'drill' ? (
          <div className="setup-drill">
            <p>
              Practise once, so a real alert never takes you by surprise. The drill opens the demo flood warning (P300) the way an emergency page arrives: in Clear Channel, with plain,
              high-contrast text and no effects.
            </p>
            <div className="gs-row">
              <button
                type="button"
                className="gs-btn gs-btn--primary"
                onClick={() => {
                  setDrilled(true);
                  ctx.openPage(300);
                }}
              >
                Start practice drill
              </button>
            </div>
            {drilled ? (
              <p className="gs-good" role="status">
                Drill started. Close the alert card when you have read it.
              </p>
            ) : null}
            <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p>
          </div>
        ) : null}

        <p className="setup-why">
          Why? When the towers go down, your {ctx.variant === 'pilot' ? 'phone' : 'computer'} becomes a receiver. This check makes sure the screen, camera and speaker work before you
          need them.
        </p>
        <div className="setup-nav">
          <button type="button" className="gs-btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
            &lt; Back
          </button>
          <button type="button" className="gs-btn gs-btn--primary" onClick={() => (last ? finish() : setStep(step + 1))}>
            {last ? 'Finish' : 'Next >'}
          </button>
          {ctx.close ? (
            <button type="button" className="gs-btn" onClick={ctx.close}>
              Cancel
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
