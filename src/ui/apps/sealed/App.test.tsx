import { describe, expect, it } from 'vitest';
import { numberGroups, sealRows, unsealRows } from '../../../core/seal/family.ts';

describe('Numbers Station', () => {
  it('shows sealed rows as five-digit groups that only the family key opens', async () => {
    const sealed = await sealRows(["I'M SAFE"], 'RAVEN-0417', { page: 712, rounds: 1000 });
    const groups = numberGroups(sealed);
    expect(groups.length).toBeGreaterThan(4);
    expect(groups.slice(0, -1).every((g) => /^\d{5}$/.test(g))).toBe(true);
    expect(await unsealRows(sealed, 'raven-0417', 712)).toEqual(["I'M SAFE"]);
    expect(await unsealRows(sealed, 'OWL-1111', 712)).toBeNull();
  });
});
