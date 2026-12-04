// ARRL-style welfare radiograms ("I'm safe"). CHECK is the word count of the text.
import { utf8 } from '../bytes.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';

export const PRECEDENCES = ['EMERGENCY', 'PRIORITY', 'WELFARE'] as const;
export type Precedence = (typeof PRECEDENCES)[number];
export const MAX_TEXT_BYTES = 140;

export interface Radiogram {
  readonly nr: number;
  readonly precedence: Precedence;
  /** Anonymous callsign of the station of origin, such as LANTERN-3. */
  readonly from: string;
  readonly place: string;
  /** Filed time as HHMM (24-hour). */
  readonly time: string;
  readonly to: string;
  readonly text: string;
}

/** Radiogram style: upper case, "X" for a full stop, single spaces. */
export function radiogramText(text: string): string {
  return text
    .toUpperCase()
    .replace(/[\s.!?]+$/, '')
    .replace(/[.!?]+/g, ' X ')
    .replace(/[^A-Z0-9 /-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** CHECK: the number of whitespace-separated words; "X" counts as a word. */
export function check(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function fitsOneFrame(text: string): boolean {
  return utf8(text).length <= MAX_TEXT_BYTES;
}

/**
 * Accept radiogram text for sealing (spec 05, requirement 3 and Property 6). The text is put in
 * radiogram style (upper case, "X" for a full stop, letters, digits, "/" and "-", single spaces),
 * and refused if nothing is left or it would not fit one 140-byte sound frame.
 */
export function acceptRadiogram(text: string): Result<string> {
  const body = radiogramText(text);
  if (body === '') return err('nothing to send yet');
  const bytes = utf8(body).length;
  if (bytes > MAX_TEXT_BYTES) return err(`${bytes} bytes: shorten it to ${MAX_TEXT_BYTES}`);
  return ok(body);
}

/** The message preamble and text in the traditional order. */
export function formatRadiogram(r: Radiogram): string[] {
  return [
    `NR ${r.nr} ${r.precedence[0]} ${r.from} CK ${check(r.text)} ${r.place} ${r.time}`,
    `TO ${r.to}`,
    'BT',
    r.text,
    'BT',
    r.from,
  ];
}
