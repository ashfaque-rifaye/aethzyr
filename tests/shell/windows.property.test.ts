// Spec 06-retro-os-shell: window-manager properties (the reducer is pure, so it runs in Node).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deskReducer, EMPTY_DESK } from '../../src/ui/shell/windows.ts';
import type { AppId, DeskAction } from '../../src/ui/shell/windows.ts';

const IDS: AppId[] = ['city', 'receiver', 'telegram', 'operator', 'dialup', 'integrity', 'control', 'challenge'];
const id = fc.constantFrom(...IDS);
const pos = fc.integer({ min: 0, max: 1400 });

function actions(withMinimize: boolean): fc.Arbitrary<DeskAction[]> {
  const one: fc.Arbitrary<DeskAction>[] = [
    fc.record({ type: fc.constant('open' as const), id, x: pos, y: pos }),
    fc.record({ type: fc.constant('close' as const), id }),
    fc.record({ type: fc.constant('focus' as const), id }),
    fc.record({ type: fc.constant('move' as const), id, x: pos, y: pos }),
  ];
  if (withMinimize) one.push(fc.record({ type: fc.constant('minimize' as const), id }), fc.record({ type: fc.constant('task' as const), id }));
  return fc.array(fc.oneof(...one), { maxLength: 40 });
}

describe('06-retro-os-shell', () => {
  it('06-retro-os-shell, Property 1: after any open, close and focus actions, exactly one open window is focused whenever one is open', () => {
    fc.assert(
      fc.property(actions(false), (list) => {
        const desk = list.reduce(deskReducer, EMPTY_DESK);
        if (desk.wins.length === 0) return desk.focus === null;
        return desk.focus !== null && desk.wins.some((w) => w.id === desk.focus);
      }),
      { numRuns: 1000 },
    );
  });

  it('06-retro-os-shell, Property 2: z values are unique and the focused window is the top visible window (minimise included)', () => {
    fc.assert(
      fc.property(actions(true), (list) => {
        const desk = list.reduce(deskReducer, EMPTY_DESK);
        const zs = desk.wins.map((w) => w.z);
        expect(new Set(zs).size).toBe(zs.length);
        const visible = desk.wins.filter((w) => !w.minimized);
        if (visible.length === 0) {
          expect(desk.focus).toBeNull();
          return;
        }
        expect(desk.focus).toBe(visible.reduce((a, b) => (b.z > a.z ? b : a)).id);
      }),
      { numRuns: 1000 },
    );
  });
});
