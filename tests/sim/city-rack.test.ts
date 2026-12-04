// Spec 04 tasks 8-9: control rack helpers.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { LEGEND, nixieDigits, scopePoints } from '../../src/ui/apps/city/rack.ts';

describe('Nixie counter digits', () => {
  it('always shows exactly `width` digits, clamped to the counter range', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), fc.integer({ min: 1, max: 5 }), (v, w) => {
        const d = nixieDigits(v, w);
        expect(d).toHaveLength(w);
        expect(d.every((c) => /^[0-9]$/.test(c))).toBe(true);
      }),
    );
  });
  it('pads and clamps', () => {
    expect(nixieDigits(7, 3)).toEqual(['0', '0', '7']);
    expect(nixieDigits(90.4, 3)).toEqual(['0', '9', '0']);
    expect(nixieDigits(12345, 3)).toEqual(['9', '9', '9']);
    expect(nixieDigits(-4, 2)).toEqual(['0', '0']);
  });
});

describe('Scope trace', () => {
  it('stays inside the box and moves left to right', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -50, max: 3000 }), { maxLength: 400 }), fc.integer({ min: 1, max: 2000 }), (series, pop) => {
        const pts = scopePoints(series, pop, 360, 300, 64);
        if (series.length === 0) {
          expect(pts).toBe('');
          return;
        }
        const xy = pts.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
        for (let i = 0; i < xy.length; i++) {
          const [x, y] = xy[i]!;
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(300);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(64);
          if (i > 0) expect(x).toBeGreaterThan(xy[i - 1]![0]);
        }
      }),
    );
  });
  it('maps 0% to the bottom and 100% to the top', () => {
    expect(scopePoints([0, 100], 100, 1, 300, 64)).toBe('0.0,64.0 300.0,0.0');
  });
  it('the legend names reached, waiting and forged residents', () => {
    expect(LEGEND.map((l) => l.key)).toEqual(expect.arrayContaining(['reached', 'waiting', 'forged']));
  });
});
