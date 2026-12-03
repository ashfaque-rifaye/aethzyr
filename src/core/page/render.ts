// Renderer: any page to an exact 40×24 grid of cells. Pure, total, no DOM.
import { fromBase64Url } from '../bytes.ts';
import { COLS, DEMO_LABEL, ROWS, cellsText, isAllowedChar, parseRow } from './model.ts';
import type { Cell, Page, PageHeader, SealedBody } from './model.ts';

export type Grid = readonly (readonly Cell[])[];

function plainCells(source: string): Cell[] {
  return Array.from(source).map((ch) => ({ ch: isAllowedChar(ch) ? ch : '?', fg: 'w', bg: 'k' }));
}

function centred(text: string): string {
  const chars = Array.from(text).slice(0, COLS);
  const left = Math.floor((COLS - chars.length) / 2);
  return ' '.repeat(left) + chars.join('');
}

/** The permanent label row shown on every demo page: black on yellow. */
export function labelRow(): Cell[] {
  const text = Array.from(centred(DEMO_LABEL).padEnd(COLS, ' '));
  return text.map((ch) => ({ ch, fg: 'k', bg: 'y' }));
}

/** Number-group view of a sealed page, for devices without the family key. */
export function sealedRows(sealed: SealedBody, header: PageHeader): string[] {
  const bytes = fromBase64Url(sealed.ct) ?? new Uint8Array();
  const digits = Array.from(bytes, (byte) => byte.toString().padStart(3, '0')).join('');
  const groups = digits.match(/.{1,5}/g) ?? [];
  const rows = [
    `^Y^k P${header.page} ${header.issuer}`.padEnd(COLS + 4, ' '),
    '',
    '^c SEALED FAMILY PAGE',
    '^w Only devices with the family key',
    '^w can read this page.',
    '',
  ];
  for (let i = 0; i < groups.length && rows.length < ROWS - 2; i += 6) {
    rows.push(`^g ${groups.slice(i, i + 6).join(' ')}`);
  }
  return rows;
}

function hasDemoLabel(grid: readonly (readonly Cell[])[]): boolean {
  return grid.some((row) => cellsText(row).includes(DEMO_LABEL));
}

/** Render a page to exactly 24 rows of 40 cells. Invalid markup is shown as plain text, never thrown. */
export function render(page: Page): Grid {
  const rows = 'rows' in page.body ? page.body.rows : sealedRows(page.body.sealed, page.header);
  const grid: Cell[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const source = rows[r] ?? '';
    const parsed = parseRow(source);
    const line = (parsed.ok ? parsed.value : plainCells(source)).slice(0, COLS);
    const last = line.at(-1);
    const fill: Cell = { ch: ' ', fg: last?.fg ?? 'w', bg: last?.bg ?? 'k' };
    while (line.length < COLS) line.push(fill);
    grid.push(line);
  }
  if (page.header.demo && !hasDemoLabel(grid)) grid[ROWS - 1] = labelRow();
  return grid;
}
