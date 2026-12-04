// Spec 06-retro-os-shell, Property 3: state survives switching. The shell state (tape, rewind, mood
// and the page open in the Receiver) is pure, so it runs in Node. The Mailbag and the keys are not
// part of it: they live in the edition store (src/ui/data/edition.ts), outside every desktop.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { initialShell, shellReducer, switchOS } from '../../src/ui/shell/session.ts';
import type { Shell, ShellAction } from '../../src/ui/shell/session.ts';

const tape = fc.constantFrom('A' as const, 'B' as const);
const mood = fc.constantFrom('haunted' as const, 'plain' as const);
const screen = fc.constantFrom(null, 'OSBoot', 'OSRewind', 'OS98', 'OS98Start', 'OS98Safe', 'OSAlert', 'OSPhantom', 'OSPhantomMore', 'P8Sealed', 'P8SignalLost');
// Sign Off Air (eject) is rarer than the other presses, so most runs still end on a desk.
const action: fc.Arbitrary<ShellAction> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constant('start' as const), tape }) },
  { weight: 4, arbitrary: fc.constant({ type: 'swap' as const }) },
  { weight: 4, arbitrary: fc.constant({ type: 'rewound' as const }) },
  { weight: 4, arbitrary: fc.record({ type: fc.constant('mood' as const), mood }) },
  { weight: 4, arbitrary: fc.record({ type: fc.constant('page' as const), page: fc.integer({ min: 100, max: 899 }) }) },
  { weight: 1, arbitrary: fc.constant({ type: 'eject' as const }) },
);

/** Any state the shell can reach: a deep link, then any presses of the shell's controls. */
const reachable: fc.Arbitrary<Shell> = fc
  .tuple(screen, mood, fc.array(action, { maxLength: 40 }))
  .map(([s, m, actions]) => actions.reduce(shellReducer, initialShell(s, m)));

describe('06-retro-os-shell · switching tapes', () => {
  it('06-retro-os-shell, Property 3: for any shell state, switching to either tape keeps the open page and the mood, and goes through the rewind to that tape', () => {
    let switched = 0;
    fc.assert(
      fc.property(reachable, tape, (s, to) => {
        const rewinding = switchOS(s, to);
        const after = shellReducer(rewinding, { type: 'rewound' });
        // Nothing the person was reading is lost, whatever happens to the view.
        for (const state of [rewinding, after]) {
          expect(state.page).toBe(s.page);
          expect(state.mood).toBe(s.mood);
        }
        if (s.view.kind === 'desk' && s.view.tape !== to) {
          switched++;
          expect(rewinding.view).toEqual({ kind: 'rewind', from: s.view.tape, to });
          expect(after.view).toEqual({ kind: 'desk', tape: to });
        } else {
          // Already on that tape, booting, or mid-rewind: a switch changes nothing.
          expect(rewinding).toBe(s);
        }
      }),
      { numRuns: 1000 },
    );
    // Not vacuous: about a quarter of runs really swap tapes (on a desk, switching to the other tape).
    expect(switched).toBeGreaterThan(150);
  });

  it('06-retro-os-shell, Property 3 (Swap Tape button): any run of swaps and rewinds keeps the open page and the mood, and each finished rewind flips the tape', () => {
    fc.assert(
      fc.property(reachable, fc.array(fc.constantFrom({ type: 'swap' as const }, { type: 'rewound' as const }), { minLength: 1, maxLength: 30 }), (s, presses) => {
        let state = s;
        for (const press of presses) {
          const before = state;
          state = shellReducer(state, press);
          expect(state.page).toBe(s.page);
          expect(state.mood).toBe(s.mood);
          if (press.type === 'rewound' && before.view.kind === 'rewind' && before.view.frozen === undefined) {
            expect(state.view).toEqual({ kind: 'desk', tape: before.view.to });
            expect(before.view.to).not.toBe(before.view.from);
          }
        }
      }),
      { numRuns: 500 },
    );
  });
});
