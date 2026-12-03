// Signal Lost (designs/retro-os/P8SignalLost): what this device still holds when the connection drops.
import { freshness } from '../../../core/page/freshness.ts';
import { isEmergency } from '../../../core/page/model.ts';
import type { SignedPage } from '../../../core/page/model.ts';
import { hhmm } from '../../clock.ts';

export interface OfflineSummary {
  readonly count: number;
  readonly edition: number;
  /** Issue time of the newest page held (0 when there are none). */
  readonly newest: number;
  /** Up to four lines: fresh emergency pages first, then sealed family pages. */
  readonly highlights: readonly string[];
}

export function offlineSummary(pages: readonly SignedPage[], now: number): OfflineSummary {
  const fresh = pages.filter((p) => freshness(p.page.header, now) === 'fresh').sort((a, b) => a.page.header.page - b.page.header.page);
  const emergency = fresh.filter((p) => isEmergency(p.page.header.page) && 'rows' in p.page.body);
  const sealed = fresh.filter((p) => 'sealed' in p.page.body);
  return {
    count: pages.length,
    edition: pages.reduce((max, p) => Math.max(max, p.page.header.edition), 0),
    newest: pages.reduce((max, p) => Math.max(max, p.page.header.issued), 0),
    highlights: [
      ...emergency.map((p) => `P${p.page.header.page} ${p.page.header.title} · fresh to ${hhmm(p.page.header.expires)}`),
      ...sealed.map((p) => `P${p.page.header.page} ${p.page.header.title} (sealed)`),
    ].slice(0, 4),
  };
}

/** Keys that close the screen: any key except Tab and modifiers, and Enter or Space on a button. */
export function closesOnKey(key: string, onButton: boolean): boolean {
  if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(key)) return false;
  if (onButton && (key === 'Enter' || key === ' ')) return false;
  return true;
}
