// Spec 04-haunted-city, task 11: the poster advice and the Operator's debrief are templates filled
// only with the run's own numbers and the world's own place names. Nothing is invented.
import { describe, expect, it } from 'vitest';
import { adviseCluster, debrief, posterAdvice } from '../../src/core/sim/debrief.ts';
import { TOWN_CHALLENGE_ACTIONS, TOWN_FORGED, townWorld } from '../../src/core/sim/osm-town.ts';
import { CHALLENGE_TICKS, DEFAULT_CONFIG, DT_SECONDS, runScenario, stats } from '../../src/core/sim/sim.ts';
import type { SimContext } from '../../src/core/sim/sim.ts';

const world = townWorld();
const page = {
  page: {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW' as const, issued: 1_793_455_320, expires: 1_793_498_520, issuer: 'CIVPROT', kid: '00000000', lang: 'en' as const, edition: 1, demo: true },
    body: { rows: [] },
  },
  sig: new Uint8Array(64),
};
const ctx: SimContext = { world, config: DEFAULT_CONFIG, page, verdicts: { genuine: 'genuine', forged: 'forged' } };

describe('Haunted City debrief', () => {
  it('points the next poster at the biggest group still waiting, by district and a real landmark name', () => {
    const state = runScenario(ctx, 160);
    const cluster = adviseCluster(state)!;
    const advice = posterAdvice(world, state);
    expect(advice).toContain(`: ${cluster.waiting} of them.`);
    expect(world.landmarks.some((l) => advice.includes(l.name))).toBe(true);
    expect(advice).toMatch(/ in (NORTH|CENTRE|EAST|RIVERSIDE),/);
  });

  it('builds the debrief only from this run and the no-poster rerun', () => {
    const final = runScenario(ctx, CHALLENGE_TICKS, TOWN_CHALLENGE_ACTIONS);
    const baseline = runScenario(ctx, CHALLENGE_TICKS, [TOWN_FORGED]);
    const run = stats(final);
    const base = stats(baseline);
    const text = debrief(world, final, baseline);
    const seconds = Math.round(run.time90 * DT_SECONDS);
    const allowed = new Set([
      String(Math.round(base.reachedPct)),
      String(Math.round(run.reachedPct)),
      String(run.byDistrict.RIVERSIDE.reached),
      String(run.byDistrict.RIVERSIDE.total),
      String(run.forgedBlocked),
      String(adviseCluster(final)?.waiting ?? ''),
      String(Math.floor(seconds / 60)),
      String(seconds % 60).padStart(2, '0'),
    ]);
    for (const n of text.match(/\d+/g) ?? []) expect(allowed.has(n), `${n} in "${text}"`).toBe(true);
    expect(text).toContain(`from ${Math.round(base.reachedPct)}% to ${Math.round(run.reachedPct)}%`);
    expect(text).toContain(`Riverside got ${run.byDistrict.RIVERSIDE.reached} of ${run.byDistrict.RIVERSIDE.total} people.`);
  });
});
