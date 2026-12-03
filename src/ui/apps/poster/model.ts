// Poster Maker (spec 02, Requirement 1.3): the words on an A4 poster for one signed page. The text
// comes from the page itself: its title bar is the headline and its body lines are the summary.
import { cellsText, DEMO_LABEL, parseRow } from '../../../core/page/model.ts';
import type { Page } from '../../../core/page/model.ts';

export interface PosterText {
  readonly headline: string;
  readonly lines: readonly string[];
  /** Text for each tear-off tab. */
  readonly tab: string;
}

function plain(row: string): string {
  const parsed = parseRow(row);
  return (parsed.ok ? cellsText(parsed.value) : row).trim();
}

/** The Fastext row ("300 FLOOD 310 SHELTER 320 WATER 100") names coloured keys; it means nothing on paper. */
export function isFastextRow(line: string): boolean {
  const tokens = line.split(/\s+/).filter(Boolean);
  return tokens.filter((t) => /^\d{3}$/.test(t)).length >= 3 && tokens.length <= 8;
}

export function posterText(page: Page, maxLines = 9): PosterText {
  const h = page.header;
  const rows = 'rows' in page.body ? page.body.rows.map(plain) : [];
  const headline = rows[1] || h.title.toUpperCase();
  const lines = rows
    .slice(2)
    .filter((line) => line !== '' && line !== DEMO_LABEL && !isFastextRow(line))
    .slice(0, maxLines);
  return { headline, lines, tab: `P${h.page} ${h.title.toUpperCase()}` };
}
