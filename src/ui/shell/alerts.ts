// Which emergency page Clear Channel shows (spec 06, design "AlertOverlay", requirement 6.1 and
// Property 4). A page that arrives by QR, sound or swap raises the takeover when it passed the seal
// check, is an emergency page (P300–P399), is for this receiver's area and is still fresh. Opening
// an emergency page raises it too. The takeover stays until the person closes it ("Back to the
// tape"), whatever the windows, the tape or the rewind are doing. A copy that was closed never comes
// back; a newer copy of the same page does. Pure: the caller passes the time in.
import { freshness } from '../../core/page/freshness.ts';
import { isEmergency } from '../../core/page/model.ts';
import type { PageHeader } from '../../core/page/model.ts';

export interface QueuedAlert {
  readonly page: number;
  /** The copy that raised it, or null when the person opened the page themselves. */
  readonly copy: string | null;
}

export interface Alerts {
  /** Alerts not yet closed. The takeover shows the first. */
  readonly queue: readonly QueuedAlert[];
  /** Copies already read and closed. */
  readonly closed: readonly string[];
}

export const NO_ALERTS: Alerts = { queue: [], closed: [] };

export interface ArrivedPage {
  readonly header: PageHeader;
  /** Passed the seal check against a known issuer key. */
  readonly genuine: boolean;
}

export type AlertAction =
  /** The person opened a page (any page; only emergency pages take over). */
  | { readonly type: 'open'; readonly page: number }
  /** Pages just kept from QR, sound or a swap, with this receiver's area and the time now. */
  | { readonly type: 'arrived'; readonly pages: readonly ArrivedPage[]; readonly area: string; readonly now: number }
  /** "Back to the tape": close the alert on screen. */
  | { readonly type: 'close' };

/** One copy of a page: the issuer key, the page, its edition and when it was issued. */
export function copyOf(h: Pick<PageHeader, 'kid' | 'page' | 'edition' | 'issued'>): string {
  return `${h.kid}:${h.page}:${h.edition}:${h.issued}`;
}

/** True when this arrival must take over the screen. */
export function raisesAlert(arrived: ArrivedPage, area: string, now: number, closed: readonly string[]): boolean {
  const h = arrived.header;
  return arrived.genuine && isEmergency(h.page) && h.area === area && freshness(h, now) === 'fresh' && !closed.includes(copyOf(h));
}

export function alertsReducer(state: Alerts, action: AlertAction): Alerts {
  switch (action.type) {
    case 'open': {
      if (!isEmergency(action.page)) return state;
      // The page the person asked for comes first; an alert already waiting for it keeps its copy.
      const held = state.queue.find((a) => a.page === action.page);
      const rest = state.queue.filter((a) => a.page !== action.page);
      return { ...state, queue: [{ page: action.page, copy: held?.copy ?? null }, ...rest] };
    }
    case 'arrived': {
      let queue = state.queue;
      for (const arrived of action.pages) {
        if (!raisesAlert(arrived, action.area, action.now, state.closed)) continue;
        const copy = copyOf(arrived.header);
        const at = queue.findIndex((a) => a.page === arrived.header.page);
        queue = at >= 0 ? queue.map((a, i) => (i === at ? { page: a.page, copy } : a)) : [...queue, { page: arrived.header.page, copy }];
      }
      return queue === state.queue ? state : { ...state, queue };
    }
    case 'close': {
      const [first, ...rest] = state.queue;
      if (!first) return state;
      return { queue: rest, closed: first.copy ? [...state.closed, first.copy] : state.closed };
    }
  }
}

/** The page Clear Channel shows now, or null. */
export function shownAlert(state: Alerts): number | null {
  return state.queue[0]?.page ?? null;
}
