// Haunted City calibration: for one world and the default config (seed 2026), the reach with no
// posters, and the best three-landmark poster placements for the 90-second challenge.
//   node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/dev/city-calibrate.ts [osm|grid]
import { townWorld } from '../../src/core/sim/osm-town.ts';
import { CHALLENGE_TICKS, DEFAULT_CONFIG, DT_SECONDS, runScenario, stats } from '../../src/core/sim/sim.ts';
import type { SimContext } from '../../src/core/sim/sim.ts';
import { demoWorld } from '../../src/core/sim/world.ts';

const world = process.argv[2] === 'grid' ? demoWorld() : townWorld();
const page = {
  page: {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW' as const, issued: 1_793_455_320, expires: 1_793_498_520, issuer: 'CIVPROT', kid: '00000000', lang: 'en' as const, edition: 1, demo: true },
    body: { rows: [] },
  },
  sig: new Uint8Array(64),
};
const ctx: SimContext = { world, config: DEFAULT_CONFIG, page, verdicts: { genuine: 'genuine', forged: 'forged' } };
const clock = (ticks: number) => (ticks < 0 ? 'missed' : `${Math.floor((ticks * DT_SECONDS) / 60)}:${String(Math.round((ticks * DT_SECONDS) % 60)).padStart(2, '0')}`);

const base = stats(runScenario(ctx, CHALLENGE_TICKS));
console.log(`${world.name}: ${world.nodes.length} nodes, ${world.edges.length} edges, ${world.landmarks.length} landmarks`);
console.log(`no posters: ${base.reachedPct.toFixed(1)}% at 90 s, 90% ${clock(base.time90)} · ${JSON.stringify(base.byDistrict)}`);

const spots = world.landmarks;
const results: { names: string; pct: number; time90: number }[] = [];
for (let i = 0; i < spots.length; i++) {
  for (let j = i + 1; j < spots.length; j++) {
    for (let k = j + 1; k < spots.length; k++) {
      const actions = [spots[i]!, spots[j]!, spots[k]!].map((s) => ({ tick: 0, kind: 'poster' as const, x: s.x, y: s.y }));
      const s = stats(runScenario(ctx, CHALLENGE_TICKS, actions));
      results.push({ names: `${spots[i]!.name} + ${spots[j]!.name} + ${spots[k]!.name}`, pct: s.reachedPct, time90: s.time90 });
    }
  }
}
results.sort((a, b) => b.pct - a.pct);
console.log(`${results.length} three-landmark placements; best five:`);
for (const r of results.slice(0, 5)) console.log(`  ${r.pct.toFixed(1)}% · 90% ${clock(r.time90)} · ${r.names}`);
console.log(`placements reaching 90% within 90 s: ${results.filter((r) => r.time90 >= 0).length}`);
console.log(`landmarks: ${spots.map((s) => `${s.name} (${s.x},${s.y})`).join('; ')}`);
console.log(`shelter (${world.shelter.x},${world.shelter.y}) · you (${world.riverside.x},${world.riverside.y})`);

// Greedy search over every junction (degree 3 or more): is the challenge winnable with three posters anywhere?
if (process.argv.includes('--search')) {
  const junctions = world.nodes.filter((_, i) => (world.adjacency[i]?.length ?? 0) >= 3);
  let chosen: { x: number; y: number }[] = [];
  for (let round = 0; round < 3; round++) {
    let best: { node: { x: number; y: number }; pct: number; time90: number } | null = null;
    for (const node of junctions) {
      if (chosen.some((c) => Math.hypot(c.x - node.x, c.y - node.y) < 30)) continue;
      const actions = [...chosen, node].map((s) => ({ tick: 0, kind: 'poster' as const, x: s.x, y: s.y }));
      const s = stats(runScenario(ctx, CHALLENGE_TICKS, actions));
      if (!best || s.reachedPct > best.pct) best = { node, pct: s.reachedPct, time90: s.time90 };
    }
    chosen = [...chosen, best!.node];
    console.log(`poster ${round + 1}: (${best!.node.x}, ${best!.node.y}) → ${best!.pct.toFixed(1)}%, 90% ${clock(best!.time90)}`);
  }
}
