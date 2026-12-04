// Spec 04-haunted-city on the real street layout (Bakewell, from OpenStreetMap): the extract is one
// connected network inside the map, it is credited, its districts make sense, and the shipped
// challenge is still winnable with three posters while phones alone fall short.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { riverDistance, TOWN_CHALLENGE_ACTIONS, TOWN_FORGED, townDistrict, townWorld } from '../../src/core/sim/osm-town.ts';
import { CHALLENGE_TICKS, DEFAULT_CONFIG, runScenario, stateHash, stats } from '../../src/core/sim/sim.ts';
import type { SimContext } from '../../src/core/sim/sim.ts';
import { MAP_H, MAP_W } from '../../src/core/sim/world.ts';

const world = townWorld();
const page = {
  page: {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW' as const, issued: 1_793_455_320, expires: 1_793_498_520, issuer: 'CIVPROT', kid: '00000000', lang: 'en' as const, edition: 1, demo: true },
    body: { rows: [] },
  },
  sig: new Uint8Array(64),
};
const ctx: SimContext = { world, config: DEFAULT_CONFIG, page, verdicts: { genuine: 'genuine', forged: 'forged' } };

describe('Haunted City on OpenStreetMap streets', () => {
  it('is one connected street network inside the 760 × 400 map', () => {
    expect(world.nodes.length).toBeGreaterThan(100);
    for (const n of world.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(MAP_W);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(MAP_H);
    }
    for (const e of world.edges) expect(e.len).toBeGreaterThan(0);
    const seen = new Set([0]);
    const queue = [0];
    while (queue.length > 0) {
      const n = queue.pop()!;
      for (const id of world.adjacency[n]!) {
        const e = world.edges[id]!;
        const other = e.a === n ? e.b : e.a;
        if (!seen.has(other)) (seen.add(other), queue.push(other));
      }
    }
    expect(seen.size).toBe(world.nodes.length);
  });

  it('credits OpenStreetMap under the ODbL, and says only the layout is real', () => {
    expect(world.attribution).toBe('Streets © OpenStreetMap contributors');
    const data = readFileSync(join(import.meta.dirname, '..', '..', 'src', 'core', 'sim', 'osm-town.data.ts'), 'utf8');
    expect(data).toMatch(/© OpenStreetMap contributors/);
    expect(data).toMatch(/Open Database License \(ODbL\) 1\.0/);
    expect(data).toMatch(/Only the layout is real/);
  });

  it('puts Riverside on the river, the shelter on higher ground, and every district on the map', () => {
    const districts = new Set(world.nodes.map((n) => townDistrict(n.x, n.y)));
    expect([...districts].sort()).toEqual(['CENTRE', 'EAST', 'NORTH', 'RIVERSIDE']);
    expect(townDistrict(world.riverside.x, world.riverside.y)).toBe('RIVERSIDE');
    expect(townDistrict(world.shelter.x, world.shelter.y)).not.toBe('RIVERSIDE');
    expect(riverDistance(world.shelter)).toBeGreaterThan(100);
    expect(townDistrict(TOWN_FORGED.x, TOWN_FORGED.y)).toBe('RIVERSIDE');
    expect(world.landmarks.map((l) => l.name)).toContain('the Old Mill Bridge');
  });

  it('runs the same way for the same seed, and never loses or invents a resident', () => {
    const a = runScenario(ctx, 40, TOWN_CHALLENGE_ACTIONS);
    const b = runScenario(ctx, 40, TOWN_CHALLENGE_ACTIONS);
    expect(stateHash(a)).toBe(stateHash(b));
    const s = stats(a);
    expect(s.reached + s.waiting).toBe(DEFAULT_CONFIG.population);
  });

  it('keeps the challenge winnable: the shipped posters reach 90% within 90 s, and phones alone do not', () => {
    const withPosters = stats(runScenario(ctx, CHALLENGE_TICKS, TOWN_CHALLENGE_ACTIONS));
    expect(withPosters.time90).toBeGreaterThanOrEqual(0);
    expect(withPosters.time90).toBeLessThanOrEqual(CHALLENGE_TICKS);
    expect(withPosters.forgedAccepted).toBe(0);
    expect(withPosters.forgedBlocked).toBeGreaterThan(0);
    const phonesOnly = stats(runScenario(ctx, CHALLENGE_TICKS, [TOWN_FORGED]));
    expect(phonesOnly.time90).toBe(-1);
    expect(phonesOnly.reachedPct).toBeLessThan(90);
  });
});
