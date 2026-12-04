// Spec 03 task 8: the reach count in Pass It On.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addPass, estimateReach, parsePasses } from '../../src/ui/apps/relay/passes.ts';

describe('pass tally', () => {
  it('each recorded pass adds exactly one to its page and kind', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom(100, 300, 310), fc.constantFrom('sound' as const, 'poster' as const)), { maxLength: 40 }), (events) => {
        let all = {};
        for (const [p, k] of events) all = addPass(all, p, k);
        const back = parsePasses(JSON.stringify(all));
        for (const p of [100, 300, 310]) {
          const want = (k: string) => events.filter(([q, kk]) => q === p && kk === k).length;
          const got = back[String(p)] ?? { sound: 0, poster: 0 };
          expect(got.sound).toBe(want('sound'));
          expect(got.poster).toBe(want('poster'));
        }
      }),
    );
  });
  it('ignores junk in storage', () => {
    expect(parsePasses('not json')).toEqual({});
    expect(parsePasses('{"300":{"sound":-2,"poster":"x"},"abc":{"sound":1}}')).toEqual({ '300': { sound: 0, poster: 0 } });
  });
  it('scales the model estimate to the town and never exceeds it', () => {
    fc.assert(fc.property(fc.integer({ min: -10, max: 5000 }), fc.integer({ min: 1, max: 3000 }), (r, pop) => {
      const e = estimateReach(r, pop);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(2000);
    }));
    expect(estimateReach(300, 600)).toBe(1000);
  });
});
