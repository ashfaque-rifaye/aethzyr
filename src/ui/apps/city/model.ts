// Haunted City view model: labels, the challenge rules and the local high-score table.
import { CHALLENGE_POSTERS, CHALLENGE_TICKS, DT_SECONDS, stats, stars } from '../../../core/sim/sim.ts';
import type { SimState, SimStats } from '../../../core/sim/sim.ts';

export const SIM_LABEL = 'SIMULATION · FICTION';
export const SCORE_KEY = 'ghost-signal:city-scores';

export function clock(ticks: number): string {
  const s = Math.max(0, Math.round(ticks * DT_SECONDS));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function elapsed(ticks: number): string {
  const s = Math.max(0, Math.round(ticks * DT_SECONDS));
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function reachedLine(s: SimStats): string {
  return `Reached ${s.reached.toLocaleString('en-GB')} / ${s.population.toLocaleString('en-GB')} (${Math.round(s.reachedPct)}%)`;
}

export function goalLine(state: SimState): string {
  if (state.time90 >= 0) return `★ 90% in ${clock(state.time90)} · beat 1:30`;
  return `Goal: 90% by 1:30 · ${clock(Math.max(0, CHALLENGE_TICKS - state.tick))} left`;
}

export function postersLeft(state: SimState): number {
  return Math.max(0, CHALLENGE_POSTERS - state.posters.length);
}

export function challengeOver(state: SimState): boolean {
  return state.tick >= CHALLENGE_TICKS;
}

export interface Score {
  readonly callsign: string;
  readonly pct: number;
  /** Seconds to 90%, or null if 90% was not reached. */
  readonly time90: number | null;
}

export interface ChallengeResult {
  readonly stats: SimStats;
  readonly stars: 0 | 1 | 2 | 3;
  readonly posters: number;
  readonly debrief: string;
  readonly time90: number | null;
}

export function resultOf(final: SimState, debriefText: string): ChallengeResult {
  const s = stats(final);
  return {
    stats: s,
    stars: stars(final.time90),
    posters: final.posters.length,
    debrief: debriefText,
    time90: final.time90 >= 0 ? final.time90 * DT_SECONDS : null,
  };
}

/** Best first: higher reach, then faster to 90%. */
export function rankScores(scores: readonly Score[]): Score[] {
  return [...scores].sort((a, b) => b.pct - a.pct || (a.time90 ?? 1e9) - (b.time90 ?? 1e9)).slice(0, 5);
}

export function loadScores(storage: Pick<Storage, 'getItem'> | null): Score[] {
  try {
    const raw = storage?.getItem(SCORE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is Score =>
        typeof s === 'object' && s !== null && typeof (s as Score).callsign === 'string' && typeof (s as Score).pct === 'number',
    );
  } catch {
    return [];
  }
}

export function saveScore(storage: Pick<Storage, 'getItem' | 'setItem'> | null, score: Score): Score[] {
  const next = rankScores([...loadScores(storage), score]);
  try {
    storage?.setItem(SCORE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: keep the table in memory only.
  }
  return next;
}
