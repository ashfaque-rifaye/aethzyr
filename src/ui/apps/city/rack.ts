// Control rack helpers for the Haunted City (spec 04, tasks 8 and 9): Nixie counter digits and the
// oscilloscope trace of reach over time. Pure functions so they can be tested without a DOM.

/** Digits for a Nixie counter: the value clamped to 0..10^width-1, left-padded with zeros. */
export function nixieDigits(value: number, width: number): string[] {
  const max = 10 ** width - 1;
  const v = Math.min(max, Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));
  return String(v).padStart(width, '0').split('');
}

/**
 * SVG polyline points for the scope: one point per tick, x across the whole drill (0..ticks),
 * y from the bottom (0%) to the top (100%) of the box. Values are clamped into the box.
 */
export function scopePoints(series: readonly number[], population: number, ticks: number, w: number, h: number): string {
  if (series.length === 0 || population <= 0 || ticks <= 0) return '';
  const out: string[] = [];
  const last = Math.min(series.length, ticks + 1);
  for (let t = 0; t < last; t++) {
    const frac = Math.min(1, Math.max(0, (series[t] ?? 0) / population));
    const x = (t / ticks) * w;
    const y = h - frac * h;
    out.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return out.join(' ');
}

/** Legend entries; colours match CityCanvas. */
export const LEGEND = [
  { key: 'reached', label: 'Reached (signed P300)', colour: '#8ff3ff' },
  { key: 'waiting', label: 'Still waiting', colour: '#3b4552' },
  { key: 'forged', label: 'Forged, rejected', colour: '#ff4b3a' },
  { key: 'tower', label: 'Cell tower', colour: '#c9d2bd' },
  { key: 'poster', label: 'QR poster', colour: '#c9a24d' },
] as const;
