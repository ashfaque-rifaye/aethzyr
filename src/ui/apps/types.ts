// What every registry app receives, whichever skin hosts it.
import type { Edition } from '../data/edition.ts';

export type Variant = 'os98' | 'p8' | 'pilot';

export interface AppCtx {
  readonly edition: Edition | null;
  /** Tape time, unix seconds (0 until the edition has loaded). */
  readonly now: number;
  readonly variant: Variant;
  /** Open a page in the skin's receiver (emergency pages open in Clear Channel). */
  readonly openPage: (page: number) => void;
  /** Open another registry app, or 'telegram' / 'listen' / 'receiver'. */
  readonly openApp: (id: string) => void;
}

/** The demo receiver's area. */
export const MY_AREA = 'RIVERSIDE';
/** This device's anonymous callsign. */
export const MY_CALLSIGN = 'LANTERN-3';
