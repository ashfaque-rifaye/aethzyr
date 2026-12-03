import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChallengeResults } from './Challenge.tsx';
import { clock, elapsed, loadScores, rankScores, saveScore, SCORE_KEY } from './model.ts';
import type { ChallengeResult } from './model.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

const result: ChallengeResult = {
  stats: {
    population: 2000,
    reached: 1806,
    waiting: 194,
    reachedPct: 90.3,
    cellReached: 247,
    radioReached: 688,
    forgedBlocked: 34,
    forgedAccepted: 0,
    averageHops: 2,
    towersUp: 0,
    time90: 309,
    seconds: 90,
    byDistrict: { NORTH: { reached: 1, total: 1 }, CENTRE: { reached: 1, total: 1 }, EAST: { reached: 1, total: 1 }, RIVERSIDE: { reached: 283, total: 285 } },
  },
  stars: 2,
  posters: 3,
  debrief: 'Next time, place a poster near the bus depot first.',
  time90: 77.25,
};

describe('Haunted City', () => {
  it('formats simulated time', () => {
    expect(clock(309)).toBe('1:17');
    expect(elapsed(188)).toBe('T+00:47');
  });

  it('keeps the five best scores, best reach first, then fastest', () => {
    const ranked = rankScores([
      { callsign: 'A', pct: 80, time90: null },
      { callsign: 'B', pct: 91, time90: 80 },
      { callsign: 'C', pct: 91, time90: 72 },
    ]);
    expect(ranked.map((s) => s.callsign)).toEqual(['C', 'B', 'A']);
  });

  it('survives corrupt storage and saves scores', () => {
    expect(loadScores(memoryStorage({ [SCORE_KEY]: '{not json' }))).toEqual([]);
    const store = memoryStorage();
    expect(saveScore(store, { callsign: 'LANTERN-3', pct: 90.3, time90: 77 })).toHaveLength(1);
    expect(loadScores(store)[0]?.callsign).toBe('LANTERN-3');
  });

  it('shows the results, stars, debrief and the fiction label', () => {
    render(<ChallengeResults result={result} onReplay={() => {}} />);
    expect(screen.getByText('90%')).toBeTruthy();
    expect(screen.getByRole('img', { name: '2 of 3 stars' })).toBeTruthy();
    expect(screen.getByText(/place a poster near the bus depot/)).toBeTruthy();
    expect(screen.getByText(/SIMULATION · FICTION/)).toBeTruthy();
  });
});
