// 90-Second Blackout Challenge results (designs/retro-os/OS98Challenge.dc.html).
import { useState } from 'react';
import { TOWER_COUNT } from '../../../core/sim/sim.ts';
import { loadScores, rankScores, saveScore } from './model.ts';
import type { ChallengeResult, Score } from './model.ts';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function time(seconds: number | null): string {
  if (seconds === null) return '—';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ChallengeResults({ result, onReplay }: { result: ChallengeResult | null; onReplay: () => void }) {
  const [scores, setScores] = useState<Score[]>(() => loadScores(storage()));
  const [saved, setSaved] = useState(false);
  if (!result) {
    return <p style={{ padding: 16 }}>Run the 90-second challenge in Haunted City to see your results.</p>;
  }
  const pct = Math.round(result.stats.reachedPct);
  const radioPct = Math.round((result.stats.radioReached / result.stats.population) * 100);
  const table = rankScores(scores);
  return (
    <div className="challenge">
      <div className="challenge-score sunken">
        <span className="challenge-kicker">{result.time90 !== null ? 'SIGNAL RESTORED' : 'STILL DARK IN PLACES'}</span>
        <div className="challenge-pct">{pct}%</div>
        <div className="challenge-time">{result.time90 !== null ? `90% in ${time(result.time90)}` : 'missed 90%'}</div>
        <div className="challenge-stars" role="img" aria-label={`${result.stars} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <svg key={i} width="40" height="40" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z" fill={i < result.stars ? '#ffd36e' : '#3b3b48'} />
            </svg>
          ))}
        </div>
        <table className="challenge-table">
          <caption>HIGH SCORES · HOLLOWMERE FLOOD</caption>
          <tbody>
            {table.map((score, i) => (
              <tr key={`${score.callsign}-${i}`} className={i === 0 ? 'is-top' : undefined}>
                <td>{i + 1}.</td>
                <td>{score.callsign}</td>
                <td className="num">
                  {Math.round(score.pct)}% {time(score.time90)}
                </td>
              </tr>
            ))}
            <tr className="is-baseline">
              <td>—</td>
              <td>RADIO ONLY</td>
              <td className="num">{radioPct}%</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="challenge-side">
        <fieldset className="challenge-run">
          <legend>Your run</legend>
          <span>
            Forged pages blocked
            <strong className="is-red">{result.stats.forgedBlocked}</strong>
          </span>
          <span>
            QR posters placed
            <strong>{result.posters}</strong>
          </span>
          <span>
            Average hops
            <strong>{result.stats.averageHops.toFixed(1)}</strong>
          </span>
          <span>
            Towers up
            <strong>
              {result.stats.towersUp} / {TOWER_COUNT}
            </strong>
          </span>
        </fieldset>
        <div className="challenge-debrief">
          <div className="challenge-debrief-head">OPERATOR'S DEBRIEF · offline, from this run's numbers</div>
          {result.debrief}
        </div>
        <span className="challenge-note">Simulation only. Numbers come from the model, not a real city. SIMULATION · FICTION</span>
        <div className="challenge-actions">
          <button type="button" className="raised" onClick={onReplay}>
            Replay
          </button>
          <button
            type="button"
            className="raised os98-default"
            disabled={saved}
            onClick={() => {
              setScores(saveScore(storage(), { callsign: 'LANTERN-3', pct: result.stats.reachedPct, time90: result.time90 }));
              setSaved(true);
            }}
          >
            {saved ? 'Saved' : 'Save score'}
          </button>
        </div>
      </div>
    </div>
  );
}
