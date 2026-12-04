// Pass It On (designs/retro-os/OS98Relay): who you got the page from, how many hops it may still
// travel, and how long it stays valid. No streaks, no leaderboards, no guilt.
import { useMemo } from 'react';
import { posterAdvice } from '../../../core/sim/debrief.ts';
import { DEFAULT_CONFIG, runScenario, stats } from '../../../core/sim/sim.ts';
import { townWorld } from '../../../core/sim/osm-town.ts';
import { hhmm } from '../../clock.ts';
import type { AppCtx } from '../types.ts';
import { MY_CALLSIGN } from '../types.ts';
import { candle, relayView } from './model.ts';
import { estimateReach, passesFor } from './passes.ts';

export function RelayApp({ ctx }: { ctx: AppCtx }) {
  const received = ctx.edition?.pages.get(300)?.received;
  const signed = received?.kind === 'genuine' ? received.signed : null;
  const view = signed ? relayView(signed, ctx.now) : null;
  const { tip, estimate } = useMemo(() => {
    if (!signed) return { tip: '', estimate: 0 };
    const world = townWorld();
    const state = runScenario({ world, config: { ...DEFAULT_CONFIG, population: 600 }, page: signed, verdicts: { genuine: 'genuine', forged: 'forged' } }, 160);
    return { tip: posterAdvice(world, state), estimate: estimateReach(stats(state).reached, 600) };
  }, [signed]);
  const passes = passesFor(300);
  if (!signed || !view) return <p className="gs">Waiting for a signed P300…</p>;
  const h = signed.page.header;
  const chain = [
    { name: h.issuer, note: 'source · signed' },
    ...view.env.via.map((callsign, i) => ({ name: callsign === MY_CALLSIGN ? `${callsign} (you)` : callsign, note: `hop ${i + 1}` })),
  ];
  const points = chain.map((_, i) => ({ x: 60 + i * 150, y: 70 + (i % 2) * 40 }));
  return (
    <div className="gs relay">
      <div className="gs-cols">
        <section className="gs-panel">
          <div className="gs-label">You · {MY_CALLSIGN}</div>
          <div className="gs-label">Signal life</div>
          <div className="gs-big">{candle(view.remaining)}</div>
          <p className="gs-note">until the page burns out ({hhmm(h.expires)})</p>
          <p className="gs-mono">
            Hop {view.env.hops} of {view.env.maxHops} {view.canPassOn ? '· you can pass it on' : '· hop limit reached'}
          </p>
        </section>
        <section className="gs-panel" aria-label="Reach">
          <div className="gs-label">Reach</div>
          <div className="gs-big">{passes.sound + passes.poster}</div>
          <p className="gs-note">
            times this phone passed P300 on: {passes.sound} by sound, {passes.poster} by poster. Counted here only; nothing is reported.
          </p>
          <p className="gs-mono">Downstream: about {estimate.toLocaleString('en-GB')} residents in 40 s (Haunted City model · SIMULATION)</p>
        </section>
        <section className="gs-panel" aria-label="Relay chain">
          <div className="gs-label">Relay chain</div>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            {chain.map((c) => (
              <li key={c.name}>
                {c.name} · {c.note}
              </li>
            ))}
            {view.canPassOn ? <li>phones near you · hop {view.env.hops + 1}</li> : null}
          </ol>
        </section>
      </div>
      <svg className="gs-svg gs-panel" viewBox="0 0 560 150" role="img" aria-label={`Relay map: ${chain.map((c) => c.name).join(' to ')}`}>
        <polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#0a1f6e" strokeWidth="3" strokeDasharray="6 4" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={i === points.length - 1 ? 12 : 8} fill={i === 0 ? '#c9a24d' : i === points.length - 1 ? '#155d2c' : '#0a1f6e'} />
            <text x={p.x} y={p.y + 30} textAnchor="middle" fontSize="15" fill="#000000">
              {chain[i]!.name}
            </text>
          </g>
        ))}
      </svg>
      <div className="gs-row">
        <button type="button" className="gs-btn gs-btn--primary" onClick={() => ctx.openApp('telegram')} disabled={!view.canPassOn}>
          Whisper again (send by sound)
        </button>
        <button type="button" className="gs-btn" onClick={() => ctx.openApp('poster')}>
          Print QR poster
        </button>
      </div>
      <section className="gs-panel" aria-label="Operator tip">
        <div className="gs-label">Operator tip · from the Haunted City model (SIMULATION · FICTION)</div>
        <p style={{ margin: 0 }}>{tip} Walk past and whisper it, or pin a QR poster there.</p>
      </section>
      <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p>
    </div>
  );
}
