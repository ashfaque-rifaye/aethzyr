// Control rack under the city map: Nixie counters, a phosphor oscilloscope of reach over the drill,
// and the reached / waiting / forged legend. Decorative motion follows the glow setting.
import { CHALLENGE_TICKS, TOWER_COUNT } from '../../../core/sim/sim.ts';
import type { SimState, SimStats } from '../../../core/sim/sim.ts';
import { LEGEND, nixieDigits, scopePoints } from './rack.ts';

const SCOPE_W = 300;
const SCOPE_H = 64;

function Nixie({ label, value, width, unit }: { label: string; value: number; width: number; unit?: string }) {
  return (
    <div className="nixie" role="img" aria-label={`${label}: ${Math.round(value)}${unit ?? ''}`}>
      <span className="nixie-tubes" aria-hidden="true">
        {nixieDigits(value, width).map((d, i) => (
          <span key={i} className="nixie-tube">
            {d}
          </span>
        ))}
        {unit ? <span className="nixie-unit">{unit}</span> : null}
      </span>
      <span className="nixie-label" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

export function Rack({ state, stats, glow }: { state: SimState; stats: SimStats; glow: boolean }) {
  const reach = scopePoints(state.history.ghost, stats.population, CHALLENGE_TICKS, SCOPE_W, SCOPE_H);
  const cell = scopePoints(state.history.cell, stats.population, CHALLENGE_TICKS, SCOPE_W, SCOPE_H);
  const goalY = SCOPE_H - 0.9 * SCOPE_H;
  return (
    <div className={`city-rack${glow ? ' city-rack--glow' : ''}`}>
      <Nixie label="REACH" value={stats.reachedPct} width={3} unit="%" />
      <Nixie label="FORGED BLOCKED" value={stats.forgedBlocked} width={3} />
      <Nixie label={`TOWERS UP / ${TOWER_COUNT}`} value={stats.towersUp} width={2} />
      <figure className="city-scope">
        <svg viewBox={`0 0 ${SCOPE_W} ${SCOPE_H}`} preserveAspectRatio="none" role="img" aria-label={`Reach over the drill: ${Math.round(stats.reachedPct)}% now; the dashed line is the 90% goal.`}>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1={f * SCOPE_W} x2={f * SCOPE_W} y1={0} y2={SCOPE_H} className="scope-grid" />
          ))}
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={`h${f}`} x1={0} x2={SCOPE_W} y1={f * SCOPE_H} y2={f * SCOPE_H} className="scope-grid" />
          ))}
          <line x1={0} x2={SCOPE_W} y1={goalY} y2={goalY} className="scope-goal" />
          {cell ? <polyline points={cell} className="scope-cell" /> : null}
          {reach ? <polyline points={reach} className="scope-trace" /> : null}
        </svg>
        <figcaption>
          SCOPE · <span className="scope-key scope-key--reach">signed reach</span> · <span className="scope-key scope-key--cell">by cell</span> · 90% goal
        </figcaption>
      </figure>
      <ul className="city-legend" aria-label="Map legend">
        {LEGEND.map((l) => (
          <li key={l.key}>
            <span className={`legend-mark legend-mark--${l.key}`} style={{ background: l.colour }} aria-hidden="true" />
            {l.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
