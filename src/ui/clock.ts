// Tape time. The demo edition is fiction dated 31 Oct 2026, so the UI runs on the tape's clock:
// it starts 25 minutes after the edition was issued and ticks in real time. Core code never reads
// a clock; the UI passes this `now` in.
const STARTED = performance.now();
export const TAPE_OFFSET_SECONDS = 25 * 60;

export function tapeNow(editionIssued: number): number {
  return editionIssued + TAPE_OFFSET_SECONDS + Math.floor((performance.now() - STARTED) / 1000);
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function hhmm(unix: number): string {
  const d = new Date(unix * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export function dayMonth(unix: number): string {
  const d = new Date(unix * 1000);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]}`;
}
