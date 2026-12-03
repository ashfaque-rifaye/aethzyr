// Freshness: a page is stale from its expiry onwards. The caller passes `now` (unix seconds).
import type { PageHeader } from './model.ts';

export type Freshness = 'fresh' | 'stale';

export function freshness(header: Pick<PageHeader, 'expires'>, now: number): Freshness {
  return now >= header.expires ? 'stale' : 'fresh';
}

/** Seconds of life left (the "candle"), never negative. */
export function remainingSeconds(header: Pick<PageHeader, 'expires'>, now: number): number {
  return Math.max(0, header.expires - now);
}
