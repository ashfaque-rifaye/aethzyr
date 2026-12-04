// Spec 06-retro-os-shell, Property 4: alert priority. Clear Channel's queue is pure, so it runs in
// Node. Arrivals, page opens and closes are mixed with window, tape and clock changes, and checked
// against a plain model of which alerts are waiting.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isEmergency } from '../../src/core/page/model.ts';
import type { PageHeader } from '../../src/core/page/model.ts';
import { alertsReducer, copyOf, NO_ALERTS, shownAlert } from '../../src/ui/shell/alerts.ts';
import type { Alerts, ArrivedPage } from '../../src/ui/shell/alerts.ts';
import { initialShell, shellReducer } from '../../src/ui/shell/session.ts';
import type { ShellAction } from '../../src/ui/shell/session.ts';
import { deskReducer, EMPTY_DESK } from '../../src/ui/shell/windows.ts';
import type { DeskAction } from '../../src/ui/shell/windows.ts';

const START = 1_793_457_000;
const AREAS = ['RIVERSIDE', 'NORTH', 'CENTRE', 'EAST'] as const;
const area = fc.constantFrom(...AREAS);
// Mostly Riverside, so plenty of arrivals are for this receiver's area.
const myAreaArb = fc.oneof({ weight: 3, arbitrary: fc.constant('RIVERSIDE') }, { weight: 1, arbitrary: area });

const pageNumber = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 300, max: 399 }) },
  { weight: 1, arbitrary: fc.constantFrom(299, 400, 100, 101, 600, 712, 888) },
  { weight: 1, arbitrary: fc.integer({ min: 100, max: 899 }) },
);

/** A page as it arrives: genuine or not, for any area, issued a while ago, fresh or already expired. */
interface ArrivalSpec {
  readonly page: number;
  readonly area: string;
  readonly genuine: boolean;
  readonly issuedAgo: number;
  readonly life: number;
  readonly edition: number;
  readonly kid: string;
}
const arrival: fc.Arbitrary<ArrivalSpec> = fc.record({
  page: pageNumber,
  area: fc.oneof({ weight: 3, arbitrary: fc.constant('RIVERSIDE') }, { weight: 2, arbitrary: area }, { weight: 1, arbitrary: fc.constant('ELSEWHERE') }),
  genuine: fc.boolean(),
  issuedAgo: fc.integer({ min: 0, max: 3 * 3600 }),
  life: fc.integer({ min: 1, max: 6 * 3600 }),
  edition: fc.integer({ min: 1, max: 3 }),
  kid: fc.constantFrom('6e971fb8', '0badf00d'),
});

/** The page as the receiver gets it at time `now`. */
function arrivedAt(spec: ArrivalSpec, now: number): ArrivedPage {
  const issued = now - spec.issuedAgo;
  const header: PageHeader = { page: spec.page, title: `Page ${spec.page}`, area: spec.area, event: 'FLW', issued, expires: issued + spec.life, issuer: 'CIVPROT', kid: spec.kid, lang: 'en', edition: spec.edition, demo: true };
  return { header, genuine: spec.genuine };
}

const id = fc.constantFrom('receiver', 'telegram', 'operator', 'city', 'mailbag', 'signallost');
const pos = fc.integer({ min: 0, max: 1400 });
const deskAction: fc.Arbitrary<DeskAction> = fc.oneof(
  fc.record({ type: fc.constant('open' as const), id, x: pos, y: pos }),
  fc.record({ type: fc.constant('close' as const), id }),
  fc.record({ type: fc.constant('focus' as const), id }),
  fc.record({ type: fc.constant('minimize' as const), id }),
  fc.record({ type: fc.constant('task' as const), id }),
);
const shellAction: fc.Arbitrary<ShellAction> = fc.oneof(
  fc.record({ type: fc.constant('start' as const), tape: fc.constantFrom('A' as const, 'B' as const) }),
  fc.constant({ type: 'swap' as const }),
  fc.constant({ type: 'rewound' as const }),
  fc.constant({ type: 'eject' as const }),
  fc.record({ type: fc.constant('mood' as const), mood: fc.constantFrom('haunted' as const, 'plain' as const) }),
);

type Step =
  | { readonly t: 'arrive'; readonly pages: readonly ArrivalSpec[] }
  | { readonly t: 'open'; readonly page: number }
  | { readonly t: 'close' }
  | { readonly t: 'area'; readonly area: string }
  | { readonly t: 'tick'; readonly seconds: number }
  | { readonly t: 'desk'; readonly action: DeskAction }
  | { readonly t: 'shell'; readonly action: ShellAction };

const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ t: fc.constant('arrive' as const), pages: fc.array(arrival, { minLength: 1, maxLength: 4 }) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('open' as const), page: pageNumber }) },
  { weight: 3, arbitrary: fc.constant({ t: 'close' as const }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('area' as const), area }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('tick' as const), seconds: fc.integer({ min: 0, max: 3600 }) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('desk' as const), action: deskAction }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('shell' as const), action: shellAction }) },
);

describe('06-retro-os-shell · Clear Channel priority', () => {
  it('06-retro-os-shell, Property 4: whenever a genuine, fresh emergency page for this area has arrived or been opened and not been closed, the takeover is showing, whatever the windows, tape and rewind are doing', () => {
    // Guard against a vacuous pass: count arrivals that raised the takeover and alerts that were closed.
    let raised = 0;
    let closes = 0;
    fc.assert(
      fc.property(myAreaArb, fc.array(step, { minLength: 4, maxLength: 40, size: 'medium' }), (startArea, steps) => {
        let alerts: Alerts = NO_ALERTS;
        let desk = EMPTY_DESK;
        let shell = initialShell(null, 'haunted');
        let myArea: string = startArea;
        let now = START;
        // The model: alerts still waiting (page -> the copy that raised it), and copies already closed.
        const waiting = new Map<number, string | null>();
        const closed = new Set<string>();

        for (const s of steps) {
          const before = alerts;
          switch (s.t) {
            case 'arrive': {
              const pages = s.pages.map((spec) => arrivedAt(spec, now));
              alerts = alertsReducer(alerts, { type: 'arrived', pages, area: myArea, now });
              // Forged, other-area, expired, non-emergency and already-closed copies never take over.
              for (const a of pages) {
                const h = a.header;
                if (a.genuine && isEmergency(h.page) && h.area === myArea && now < h.expires && !closed.has(copyOf(h))) {
                  waiting.set(h.page, copyOf(h));
                  raised++;
                }
              }
              break;
            }
            case 'open':
              alerts = alertsReducer(alerts, { type: 'open', page: s.page });
              if (isEmergency(s.page)) {
                waiting.set(s.page, waiting.get(s.page) ?? null);
                expect(shownAlert(alerts)).toBe(s.page);
              } else {
                expect(alerts).toBe(before);
              }
              break;
            case 'close': {
              const shown = shownAlert(alerts);
              alerts = alertsReducer(alerts, { type: 'close' });
              if (shown !== null) {
                closes++;
                const copy = waiting.get(shown);
                if (copy) closed.add(copy);
                waiting.delete(shown);
              }
              break;
            }
            case 'area':
              myArea = s.area;
              break;
            case 'tick':
              now += s.seconds;
              break;
            case 'desk':
              desk = deskReducer(desk, s.action);
              break;
            case 'shell':
              shell = shellReducer(shell, s.action);
              break;
          }
          if (s.t === 'desk' || s.t === 'shell' || s.t === 'area' || s.t === 'tick') {
            // Windows opening, closing, minimising or taking focus, a tape swap, a rewind, a mood
            // change or time passing never hides or dismisses an alert.
            expect(alerts).toBe(before);
          }
          // The property: an alert is showing exactly when one is waiting, and it is one of them.
          const queued = new Set(alerts.queue.map((q) => q.page));
          expect(queued).toEqual(new Set(waiting.keys()));
          expect(alerts.queue).toHaveLength(queued.size);
          if (waiting.size > 0) expect(waiting.has(shownAlert(alerts)!)).toBe(true);
          else expect(shownAlert(alerts)).toBeNull();
          for (const q of alerts.queue) if (q.copy) expect(closed.has(q.copy)).toBe(false);
        }
      }),
      { numRuns: 500 },
    );
    expect(raised).toBeGreaterThan(300);
    expect(closes).toBeGreaterThan(300);
  });
});
