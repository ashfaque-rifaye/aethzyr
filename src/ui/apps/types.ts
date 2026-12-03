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
  /** Close this app's window (or its full-screen takeover). */
  readonly close?: () => void;
  /** The `?screen=` design the page was opened with, so an app can start in that design's state. */
  readonly screen?: string | null;
}

/** This device's anonymous callsign. The area lives in Setup (src/ui/data/settings.ts). */
export const MY_CALLSIGN = 'LANTERN-3';
