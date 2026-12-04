// The Operator's debrief and poster advice: a heuristic and a template filled with the run's own
// numbers. Nothing is invented, and no LLM runs in the client.
import { DT_SECONDS, stats } from './sim.ts';
import type { SimState } from './sim.ts';
import { districtOf, nearestLandmark } from './world.ts';
import type { World } from './world.ts';

/** The densest cluster of residents still waiting, as a 40-unit cell centre, away from existing posters. */
export function adviseCluster(state: SimState): { x: number; y: number; waiting: number } | null {
  const size = 40;
  const covered = (x: number, y: number) => state.posters.some((p) => Math.hypot(p.x - x, p.y - y) < 60);
  const counts = new Map<string, { x: number; y: number; waiting: number }>();
  const a = state.agents;
  for (let i = 0; i < a.reachedAt.length; i++) {
    if (a.reachedAt[i]! >= 0) continue;
    const cx = Math.floor(a.x[i]! / size);
    const cy = Math.floor(a.y[i]! / size);
    const key = `${cx},${cy}`;
    const cell = counts.get(key) ?? { x: cx * size + size / 2, y: cy * size + size / 2, waiting: 0 };
    cell.waiting += 1;
    counts.set(key, cell);
  }
  let best: { x: number; y: number; waiting: number } | null = null;
  for (const cell of counts.values()) {
    if (covered(cell.x, cell.y)) continue;
    if (!best || cell.waiting > best.waiting) best = cell;
  }
  return best;
}

export function posterAdvice(world: World, state: SimState): string {
  const cluster = adviseCluster(state);
  if (!cluster) return 'Everyone has the page. No poster needed.';
  const place = nearestLandmark(world, cluster.x, cluster.y);
  return `Most people still waiting are in ${districtOf(world, cluster.x, cluster.y)}, near ${place.name}: ${cluster.waiting} of them.`;
}

function clock(ticks: number): string {
  const s = Math.round(ticks * DT_SECONDS);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** One paragraph with one concrete suggestion, built only from this run and a no-poster rerun. */
export function debrief(world: World, final: SimState, withoutPosters: SimState): string {
  const run = stats(final);
  const base = stats(withoutPosters);
  const parts: string[] = [];
  if (final.posters.length > 0) {
    const first = nearestLandmark(world, final.posters[0]!.x, final.posters[0]!.y);
    const gain = Math.round(run.reachedPct - base.reachedPct);
    parts.push(
      gain > 0
        ? `Your posters, starting at ${first.name}, lifted reach from ${Math.round(base.reachedPct)}% to ${Math.round(run.reachedPct)}%.`
        : `Your posters, starting at ${first.name}, did not add reach in this run.`,
    );
  } else {
    parts.push(`Without posters, phones alone reached ${Math.round(run.reachedPct)}%.`);
  }
  const river = run.byDistrict.RIVERSIDE;
  parts.push(`Riverside got ${river.reached} of ${river.total} people.`);
  if (run.forgedBlocked > 0) parts.push(`${run.forgedBlocked} forged copies were refused by the seal check.`);
  const cluster = adviseCluster(final);
  if (cluster) {
    parts.push(`Next time, place a poster near ${nearestLandmark(world, cluster.x, cluster.y).name} first: ${cluster.waiting} people were still waiting there.`);
  }
  if (final.time90 >= 0) parts.push(`You reached 90% at ${clock(final.time90)}.`);
  return parts.join(' ');
}
