// Haunted City · Blackout Simulator: 2,000 seeded residents, the app's relay rule and seal check,
// forged-page injection, QR posters and the drill, "Light Up the Town". Spec: .kiro/specs/04-haunted-city
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SignedPage } from '../../../core/page/model.ts';
import type { SealStatus } from '../../../core/relay/mailbag.ts';
import { debrief } from '../../../core/sim/debrief.ts';
import { CHALLENGE_TICKS, createSim, DEFAULT_CONFIG, injectForged, placePoster, runScenario, stats, step } from '../../../core/sim/sim.ts';
import type { SimConfig, SimContext, SimState } from '../../../core/sim/sim.ts';
import { townWorld } from '../../../core/sim/osm-town.ts';
import { districtOf, MAP_H, MAP_W } from '../../../core/sim/world.ts';
import { CityCanvas } from './CityCanvas.tsx';
import { Rack } from './Rack.tsx';
import { DRILL_BRIEF, DRILL_NAME, DRILL_STEPS, howtoSeen, markHowtoSeen } from './drill.ts';
import { challengeOver, elapsed, goalLine, postersLeft, reachedLine, resultOf, SIM_LABEL } from './model.ts';
import type { ChallengeResult } from './model.ts';
import './city.css';

const STUB_PAGE: SignedPage = {
  page: {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW', issued: 1_793_455_320, expires: 1_793_455_320 + 43_200, issuer: 'CIVPROT', kid: '00000000', lang: 'en', edition: 1, demo: true },
    body: { rows: [] },
  },
  sig: new Uint8Array(64),
};

export interface CityPreset {
  /** Simulated ticks to run before showing (deep links and screenshots). */
  readonly ticks: number;
  readonly actions: readonly { tick: number; kind: 'poster' | 'forged'; x: number; y: number }[];
}

export interface CityAppProps {
  /** The signed P300 the residents pass on, and the real seal-check verdicts for it and for the forged copy. */
  readonly page: SignedPage | null;
  readonly verdicts: { genuine: SealStatus; forged: SealStatus } | null;
  readonly glow: boolean;
  readonly preset?: CityPreset;
  readonly onForged: (district: string) => void;
  readonly onFinished: (result: ChallengeResult) => void;
}

type Speed = 1 | 10 | 60;

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function CityApp({ page, verdicts, glow, preset, onForged, onFinished }: CityAppProps) {
  const world = useMemo(() => townWorld(), []);
  const [config, setConfig] = useState<SimConfig>(DEFAULT_CONFIG);
  const ctx: SimContext = useMemo(
    () => ({ world, config, page: page ?? STUB_PAGE, verdicts: verdicts ?? { genuine: 'genuine', forged: 'forged' } }),
    [world, config, page, verdicts],
  );
  const [state, setState] = useState<SimState>(() => (preset ? runScenario(ctx, preset.ticks, preset.actions) : createSim(ctx)));
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [mode, setMode] = useState<'none' | 'poster' | 'forged'>('none');
  const [armed, setArmed] = useState(false);
  const live = useRef(state);
  live.current = state;
  const finished = useRef(false);
  // The how-to shows the first time a fresh drill opens on this device (not on the design deep link).
  const [howto, setHowto] = useState(() => !preset && !howtoSeen(localStore()));
  const gotIt = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (howto) gotIt.current?.focus();
  }, [howto]);
  const closeHowto = () => {
    markHowtoSeen(localStore());
    setHowto(false);
  };

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    let debt = 0;
    const loop = (time: number) => {
      debt += ((time - last) / 1000) * 4 * speed;
      last = time;
      let s = live.current;
      let steps = 0;
      while (debt >= 1 && steps < 120 && !challengeOver(s)) {
        s = step(s, ctx);
        debt -= 1;
        steps += 1;
      }
      if (steps > 0) setState(s);
      if (challengeOver(s)) {
        setRunning(false);
        return;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [running, speed, ctx]);

  useEffect(() => {
    if (!challengeOver(state) || finished.current) return;
    finished.current = true;
    const final = state;
    window.setTimeout(() => {
      const actions = final.forgedSources.map((f) => ({ tick: 0, kind: 'forged' as const, x: f.x, y: f.y }));
      const baseline = runScenario(ctx, CHALLENGE_TICKS, actions);
      onFinished(resultOf(final, debrief(world, final, baseline)));
    }, 30);
  }, [state, ctx, world, onFinished]);

  function reset(next: SimConfig = config) {
    finished.current = false;
    setRunning(false);
    setState(createSim({ ...ctx, config: next }));
  }

  function mapClick(x: number, y: number) {
    if (mode === 'poster' && postersLeft(state) > 0) {
      setState(placePoster(state, x, y));
      if (postersLeft(state) <= 1) setMode('none');
    } else if (mode === 'forged' && armed) {
      setState(injectForged(state, x, y));
      setMode('none');
      setArmed(false);
      if (config.signed) onForged(districtOf(world, x, y));
    }
  }

  const s = stats(state);
  const label = `${SIM_LABEL}. ${reachedLine(s)}. Forged blocked ${s.forgedBlocked}. Towers up ${s.towersUp} of 14. ${elapsed(state.tick)}.`;
  // Announce milestones only: the counter changes several times a second, too often for a live region.
  const milestone = challengeOver(state)
    ? `Drill over: ${Math.round(s.reachedPct)}% reached.`
    : [90, 75, 50, 25].find((m) => s.reachedPct >= m)
      ? `${[90, 75, 50, 25].find((m) => s.reachedPct >= m)}% reached.`
      : '';

  return (
    <div className="city">
      <div className="city-tools">
        <button type="button" className="raised" onClick={() => setRunning(true)} disabled={running || challengeOver(state)}>
          ▶ Run
        </button>
        <button type="button" className="raised" onClick={() => setRunning(false)} disabled={!running}>
          ❚❚ Pause
        </button>
        <button
          type="button"
          className={`raised city-danger${armed ? ' is-armed' : ''}`}
          aria-pressed={mode === 'forged'}
          onClick={() => {
            if (!armed) {
              setArmed(true);
              setMode('forged');
            } else {
              setArmed(false);
              setMode('none');
            }
          }}
        >
          {armed ? '⚠ Click the map to inject…' : '⚠ Inject forged page'}
        </button>
        <button type="button" className="raised" aria-pressed={mode === 'poster'} onClick={() => setMode(mode === 'poster' ? 'none' : 'poster')} disabled={postersLeft(state) === 0}>
          ▦ Place QR poster ({postersLeft(state)})
        </button>
        <span className="city-knobs">
          <label>
            <input
              type="checkbox"
              checked={config.signed}
              onChange={(e) => {
                const next = { ...config, signed: e.target.checked };
                setConfig(next);
                reset(next);
              }}
            />
            Seal checks
          </label>
          <label htmlFor="city-relay">Relay</label>
          <input
            id="city-relay"
            type="range"
            min={0}
            max={100}
            value={Math.round(config.willingness * 100)}
            onChange={(e) => {
              const next = { ...config, willingness: Number(e.target.value) / 100 };
              setConfig(next);
              reset(next);
            }}
          />
          <select aria-label="Speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value) as Speed)} className="raised">
            <option value={1}>1×</option>
            <option value={10}>10×</option>
            <option value={60}>60×</option>
          </select>
          <button type="button" className="raised" onClick={() => reset()}>
            Reset
          </button>
        </span>
      </div>
      <div className="city-map sunken">
        <CityCanvas world={world} state={state} glow={glow} placing={mode !== 'none'} label={label} onMapClick={mapClick} />
        <span className="city-label city-label--tl">{SIM_LABEL}</span>
        <span className="city-label city-label--br">DEMO / FICTION · NOT A REAL ALERT</span>
        {world.attribution ? (
          <span className="city-label city-label--bl">
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              {world.attribution}
            </a>{' '}
            · real streets, fictional places and events
          </span>
        ) : null}
        <span className="city-district">
          RIVERSIDE · {s.byDistrict.RIVERSIDE.reached < s.byDistrict.RIVERSIDE.total * 0.5 ? 'STILL DARK' : `${s.byDistrict.RIVERSIDE.reached}/${s.byDistrict.RIVERSIDE.total} REACHED`}
        </span>
        {state.tick === 0 && !running && !howto ? (
          // Clicks pass through to the map, so posters can be placed while the brief shows.
          <p className="city-brief">
            <strong>{DRILL_NAME}.</strong> {DRILL_BRIEF}
          </p>
        ) : null}
        {howto ? (
          <section className="city-howto" role="dialog" aria-labelledby="city-howto-title">
            <h2 id="city-howto-title">{DRILL_NAME}</h2>
            <p>{DRILL_BRIEF}</p>
            <ol>
              {DRILL_STEPS.map((step) => (
                <li key={step.title}>
                  <strong>{step.title}.</strong> {step.text}
                </li>
              ))}
            </ol>
            <button type="button" className="raised os98-default" ref={gotIt} onClick={closeHowto}>
              Got it
            </button>
          </section>
        ) : null}
      </div>
      <div className="os98-status-row">
        <span className="sunken" style={{ flex: 2 }}>
          {reachedLine(s)}
          <span className="visually-hidden" aria-live="polite">
            {milestone}
          </span>
        </span>
        <span className="sunken" style={{ flex: 1 }}>
          Forged blocked: {s.forgedBlocked}
        </span>
        <span className="sunken" style={{ flex: 1 }}>
          {elapsed(state.tick)} · seed {config.seed}
        </span>
        <span className="sunken city-goal" style={{ flex: 1.6 }}>
          {goalLine(state)}
        </span>
      </div>
      <Rack state={state} stats={s} glow={glow} />
    </div>
  );
}

export const CITY_MAP = { w: MAP_W, h: MAP_H };
