// Ghost Broadcast: an old television showing Ghost Signal's own signed pages as a 1950s–80s style
// broadcast. This file is the pure part: the channels, the order the Teletext carousel shows pages
// in (spec 06, Property 6), and the ticker lines. No real news, broadcasters or footage.
import { clearChannel } from '../../../core/page/clearchannel.ts';
import { isEmergency, visibleText } from '../../../core/page/model.ts';
import type { SignedPage } from '../../../core/page/model.ts';

/** The carousel changes page every 8 seconds. */
export const CAROUSEL_MS = 8000;

export type ChannelNo = 1 | 2 | 3;

export const CHANNELS: readonly { readonly n: ChannelNo; readonly name: string; readonly note: string }[] = [
  { n: 1, name: 'Teletext', note: 'the signed pages, a new one every 8 seconds' },
  { n: 2, name: 'News', note: 'the newsreader reads the warning, radio style' },
  { n: 3, name: 'Test card', note: 'the tone stays off until you turn it on' },
];

export function nextChannel(n: ChannelNo): ChannelNo {
  return n === 3 ? 1 : ((n + 1) as ChannelNo);
}

/** Pages on the carousel: genuine pages with readable rows (not sealed), P100–P399, lowest first, one each. */
export function carouselPages(pages: readonly SignedPage[]): SignedPage[] {
  const seen = new Set<number>();
  return [...pages]
    .filter((p) => 'rows' in p.page.body && p.page.header.page >= 100 && p.page.header.page <= 399)
    .sort((a, b) => a.page.header.page - b.page.header.page)
    .filter((p) => {
      if (seen.has(p.page.header.page)) return false;
      seen.add(p.page.header.page);
      return true;
    });
}

/**
 * The page after `current`: the next higher page number on the carousel, or the lowest one after
 * the highest. `order` is ascending. If `current` has just left the carousel, the next higher page
 * still follows, so a page is never skipped.
 */
export function nextInCarousel(order: readonly number[], current: number | null): number | null {
  if (order.length === 0) return null;
  if (current === null) return order[0]!;
  return order.find((n) => n > current) ?? order[0]!;
}

/** The page the newsreader reads: the lowest emergency page, else the first page on the carousel. */
export function newsPage(pages: readonly SignedPage[]): SignedPage | null {
  return pages.find((p) => isEmergency(p.page.header.page)) ?? pages[0] ?? null;
}

/** One ticker line per page: the page, its title and what to do (or its first line), then the label. */
export function tickerItems(pages: readonly SignedPage[]): string[] {
  const items = pages.map((p) => {
    const h = p.page.header;
    const doThis = clearChannel(p.page)?.fields.find((f) => f.name === 'DO THIS')?.text;
    const rows = 'rows' in p.page.body ? p.page.body.rows : [];
    const first = rows.map((row) => (visibleText(row) ?? '').trim()).find((line, i) => i > 1 && line.length > 0 && !line.startsWith('DEMO'));
    return `P${h.page} ${h.title.toUpperCase()}${doThis ? ` · ${doThis}` : first ? ` · ${first}` : ''}`;
  });
  return items.length > 0 ? [...items, 'DEMO / FICTION · NOT A REAL ALERT'] : [];
}
