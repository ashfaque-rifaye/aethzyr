// Receiver view model: seal line, freshness, area and size comparison for a page.
import { freshness } from '../../../core/page/freshness.ts';
import type { PageHeader } from '../../../core/page/model.ts';
import type { Received } from '../../../core/seal/sign.ts';
import { hhmm } from '../../clock.ts';

/** A typical web page today is over 2 MB (product.md). */
export const TYPICAL_WEB_PAGE_BYTES = 2_000_000;

export function sizeLine(bytes: number): string {
  const times = Math.round(TYPICAL_WEB_PAGE_BYTES / Math.max(1, bytes));
  return `${bytes.toLocaleString('en-GB')} B · about ${times.toLocaleString('en-GB')}× smaller than a typical 2 MB web page`;
}

export function sealLine(received: Received, keyWords: readonly string[]): string {
  switch (received.kind) {
    case 'genuine':
      return `✓ Seal checked · ${received.key.issuer}${received.key.demo ? ' (demo key)' : ''} · ${keyWords.join(' ')}`;
    case 'forged':
      return `✗ FORGED – REJECTED · ${received.reason}`;
    case 'unknown-issuer':
      return '? Unverified · unknown issuer key';
    case 'invalid':
      return `✗ Unreadable · ${received.reason}`;
  }
}

export function freshLine(header: PageHeader, now: number, myArea: string): string {
  const state = freshness(header, now) === 'stale' ? `STALE since ${hhmm(header.expires)}` : `Fresh to ${hhmm(header.expires)}`;
  const area = header.area === myArea ? `${header.area} (your area)` : `${header.area} (not your area)`;
  return `${state} · ${area} · signed ${hhmm(header.issued)}`;
}

/** Stale pages and pages for other areas are dimmed, never hidden. */
export function shouldDim(header: PageHeader, now: number, myArea: string): boolean {
  return freshness(header, now) === 'stale' || header.area !== myArea;
}

export function parsePageInput(text: string): number | null {
  const n = Number.parseInt(text, 10);
  return /^\d{3}$/.test(text.trim()) && n >= 100 && n <= 899 ? n : null;
}
