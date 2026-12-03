// Spec 04-haunted-city: correctness properties, as fast-check property-based tests.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { SignedPage } from '../../src/core/page/model.ts';
import { MAX_HOPS } from '../../src/core/relay/mailbag.ts';
import { createSim, DEFAULT_CONFIG, injectForged, placePoster, runScenario, stars, stateHash, stats, step } from '../../src/core/sim/sim.ts';
import type { SealVerdicts, SimConfig, SimContext } from '../../src/core/sim/sim.ts';
import { demoWorld, MAP_H, MAP_W } from '../../src/core/sim/world.ts';

const world = demoWorld();
const page: SignedPage = {
  page: {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW', issued: 1_793_455_320, expires: 1_793_455_320 + 43_200, issuer: 'CIVPROT', kid: '6e971fb8', lang: 'en', edition: 1, demo: true },
    body: { rows: [] },
  },
  sig: new Uint8Array(64),
};
const REAL: SealVerdicts = { genuine: 'genuine', forged: 'forged' };

const configArb: fc.Arbitrary<SimConfig> = fc.record({
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  population: fc.integer({ min: 20, max: 250 }),
  appShare: fc.double({ min: 0, max: 1, noNaN: true }),
  willingness: fc.double({ min: 0, max: 1, noNaN: true }),
  signed: fc.constant(true),
  maxHops: fc.integer({ min: 0, max: MAX_HOPS }),
  pageLifetime: fc.constant(DEFAULT_CONFIG.pageLifetime),
  carriers: fc.record({ sound: fc.boolean(), qr: fc.boolean() }),
});
const point = fc.record({ x: fc.integer({ min: 0, max: MAP_W }), y: fc.integer({ min: 0, max: MAP_H }) });
const actionsArb = fc.array(
  fc.record({ tick: fc.integer({ min: 0, max: 60 }), kind: fc.constantFrom('poster' as const, 'forged' as const), x: fc.integer({ min: 0, max: MAP_W }), y: fc.integer({ min: 0, max: MAP_H }) }),
  { maxLength: 4 },
);
const ctxOf = (config: SimConfig, verdicts = REAL): SimContext => ({ world, config, page, verdicts });

describe('04-haunted-city', () => {
  it('04-haunted-city, Property 1: the same seed and inputs give identical state hashes at every tick', () => {
    fc.assert(
      fc.property(configArb, actionsArb, (config, actions) => {
        const ctx = ctxOf(config);
        const run = () => {
          const hashes: number[] = [];
          let s = createSim(ctx);
          for (let t = 0; t < 60; t++) {
            for (const a of actions) if (a.tick === s.tick) s = a.kind === 'poster' ? placePoster(s, a.x, a.y) : injectForged(s, a.x, a.y);
            s = step(s, ctx);
            hashes.push(stateHash(s));
          }
          return hashes;
        };
        expect(run()).toEqual(run());
      }),
      { numRuns: 40 },
    );
  });

  it('04-haunted-city, Property 2: with no expiry before the end, the reached count never decreases', () => {
    fc.assert(
      fc.property(configArb, actionsArb, (config, actions) => {
        const history = runScenario(ctxOf(config), 80, actions).history.ghost;
        return history.every((v, i) => i === 0 || v >= history[i - 1]!);
      }),
      { numRuns: 60 },
    );
  });

  it('04-haunted-city, Property 3: with seal checks on, no forged page is ever accepted', () => {
    fc.assert(
      fc.property(configArb, fc.array(point, { minLength: 1, maxLength: 3 }), (config, sources) => {
        const final = runScenario(ctxOf(config), 80, sources.map((p, i) => ({ tick: i * 5, kind: 'forged' as const, ...p })));
        return final.forgedAccepted === 0 && final.forgedBlocked >= 0 && final.agents.forged.every((f) => f === 0);
      }),
      { numRuns: 60 },
    );
  });

  it('04-haunted-city, Property 4: reached + waiting always equals the population', () => {
    fc.assert(
      fc.property(configArb, actionsArb, fc.integer({ min: 0, max: 80 }), (config, actions, ticks) => {
        const s = stats(runScenario(ctxOf(config), ticks, actions));
        return s.reached + s.waiting === config.population && s.population === config.population;
      }),
      { numRuns: 80 },
    );
  });

  it('04-haunted-city, Property 5: once every tower is down, cell-only reach stops increasing', () => {
    fc.assert(
      fc.property(configArb, (config) => {
        const ctx = ctxOf(config);
        const lastDown = Math.max(...createSim(ctx).towers.map((t) => t.downAt));
        const history = runScenario(ctx, lastDown + 20).history.cell;
        const after = history.slice(lastDown);
        return after.every((v) => v === after[0]);
      }),
      { numRuns: 30 },
    );
  });

  it('04-haunted-city, Property 6: no resident ever holds a copy with more than maxHops hops', () => {
    fc.assert(
      fc.property(configArb, actionsArb, (config, actions) => {
        const final = runScenario(ctxOf(config), 100, actions);
        for (let i = 0; i < config.population; i++) {
          if (final.agents.reachedAt[i]! >= 0 && final.agents.hops[i]! > config.maxHops) return false;
        }
        return true;
      }),
      { numRuns: 60 },
    );
  });

  it('04-haunted-city, Property 7: stars are always 0–3 and reach is always 0–100%', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1, max: 2000 }), configArb, fc.integer({ min: 0, max: 40 }), (time90, config, ticks) => {
        const s = stats(runScenario(ctxOf(config), ticks));
        const star = stars(time90);
        return star >= 0 && star <= 3 && s.reachedPct >= 0 && s.reachedPct <= 100;
      }),
      { numRuns: 200 },
    );
  });

  it('04-haunted-city, Property 8 (added): if the bulletin itself fails the seal check, phones and posters never spread it', () => {
    fc.assert(
      fc.property(configArb, actionsArb, (config, actions) => {
        const final = runScenario(ctxOf(config, { genuine: 'forged', forged: 'forged' }), 80, actions);
        for (let i = 0; i < config.population; i++) {
          if (final.agents.reachedAt[i]! >= 0 && !final.agents.cell[i]) return false;
        }
        return true;
      }),
      { numRuns: 60 },
    );
  });

  it('teaching mode: with seal checks off, a forged page does spread (Requirement 3.3)', () => {
    const config = { ...DEFAULT_CONFIG, population: 600, signed: false };
    const final = runScenario(ctxOf(config), 120, [{ tick: 0, kind: 'forged', x: 380, y: 170 }]);
    expect(final.forgedAccepted).toBeGreaterThan(20);
  });
});
