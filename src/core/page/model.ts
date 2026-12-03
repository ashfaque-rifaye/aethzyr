// Page model: a self-contained, signed Teletext-style page of 40×24 characters.
// Spec: .kiro/specs/01-page-format
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { fromBase64Url } from '../bytes.ts';

export const COLS = 40;
export const ROWS = 24;
export const MAX_PAGE_BYTES = 2048;
export const DEMO_LABEL = 'DEMO / FICTION · NOT A REAL ALERT';

export const COLORS = ['k', 'r', 'g', 'y', 'b', 'm', 'c', 'w'] as const;
export type Color = (typeof COLORS)[number];

/**
 * Teletext-style palette. Blue is darkened so white and yellow text on blue stay above 4.5:1;
 * the price is that blue text on black is too dark, and validation rejects it.
 */
export const PALETTE: Readonly<Record<Color, string>> = {
  k: '#000000',
  r: '#ff3b3b',
  g: '#00e000',
  y: '#ffff00',
  b: '#1f4fff',
  m: '#ff4dff',
  c: '#00ffff',
  w: '#ffffff',
};
export const MIN_CONTRAST = 4.5;

export const EVENTS = ['INFO', 'INDEX', 'WX', 'FLW', 'SHL', 'WTR', 'EVAC', 'WELFARE', 'DRILL', 'TEST'] as const;
export type EventCode = (typeof EVENTS)[number];
export const LANGS = ['en', 'es', 'fr'] as const;
export type Lang = (typeof LANGS)[number];

export interface PageHeader {
  readonly page: number;
  readonly title: string;
  readonly area: string;
  readonly event: EventCode;
  /** Unix seconds. */
  readonly issued: number;
  /** Unix seconds, after `issued`. */
  readonly expires: number;
  readonly issuer: string;
  /** Signing key id: first 4 bytes of SHA-256(raw public key), as 8 hex digits. */
  readonly kid: string;
  readonly lang: Lang;
  readonly edition: number;
  /** Demo and simulated pages are always fiction and carry the DEMO label. */
  readonly demo: boolean;
  /** Fastext links: red, green, yellow, cyan. */
  readonly fastext?: readonly [number, number, number, number];
}

export interface SealedBody {
  readonly alg: 'PBKDF2-SHA256/AES-GCM-256';
  readonly iter: number;
  readonly salt: string;
  readonly iv: string;
  readonly ct: string;
}

export type PageBody = { readonly rows: readonly string[] } | { readonly sealed: SealedBody };

export interface Page {
  readonly header: PageHeader;
  readonly body: PageBody;
}

export interface SignedPage {
  readonly page: Page;
  /** 64-byte raw ECDSA P-256 signature (r‖s). */
  readonly sig: Uint8Array;
}

export interface Cell {
  readonly ch: string;
  readonly fg: Color;
  readonly bg: Color;
}

const CODE_RE = /^[A-Z0-9-]{2,16}$/;
const KID_RE = /^[0-9a-f]{8}$/;

/** Characters a page may show: one grid cell each. "^" is reserved for style codes ("^^" shows a caret). */
export function isAllowedChar(ch: string): boolean {
  const cp = ch.codePointAt(0);
  if (cp === undefined || ch.length !== 1) return false;
  return (
    (cp >= 0x20 && cp <= 0x7e && cp !== 0x5e) ||
    (cp >= 0xa0 && cp <= 0x17f && cp !== 0xad) ||
    (cp >= 0x2010 && cp <= 0x2027) ||
    (cp >= 0x2190 && cp <= 0x21ff) ||
    (cp >= 0x2500 && cp <= 0x25ff) ||
    cp === 0x20ac ||
    cp === 0x2713 ||
    cp === 0x2717
  );
}

function isColor(code: string): code is Color {
  return (COLORS as readonly string[]).includes(code);
}

/**
 * Parse one row of page markup into visible cells.
 * `^r ^g ^y ^b ^m ^c ^w ^k` set the text colour, the same letters in capitals set the background,
 * `^n` resets to white on black, and `^^` is a literal caret. Style codes take no cell.
 */
export function parseRow(row: string): Result<Cell[], string> {
  const cells: Cell[] = [];
  let fg: Color = 'w';
  let bg: Color = 'k';
  const chars = Array.from(row);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (ch === '^') {
      const code = chars[i + 1];
      i += 1;
      if (code === undefined) return err('row ends with a lone "^"');
      if (code === '^') {
        cells.push({ ch: '^', fg, bg });
      } else if (code === 'n') {
        fg = 'w';
        bg = 'k';
      } else if (isColor(code)) {
        fg = code;
      } else if (isColor(code.toLowerCase()) && code !== code.toLowerCase()) {
        bg = code.toLowerCase() as Color;
      } else {
        return err(`unknown style code "^${code}"`);
      }
      continue;
    }
    if (!isAllowedChar(ch)) {
      return err(`character U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')} is not allowed`);
    }
    cells.push({ ch, fg, bg });
  }
  return ok(cells);
}

export function cellsText(cells: readonly Cell[]): string {
  return cells.map((cell) => cell.ch).join('');
}

/** The visible text of a row (style codes removed), or null if the markup is invalid. */
export function visibleText(row: string): string | null {
  const parsed = parseRow(row);
  return parsed.ok ? cellsText(parsed.value) : null;
}

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function legible(fg: Color, bg: Color): boolean {
  return contrastRatio(PALETTE[fg], PALETTE[bg]) >= MIN_CONTRAST;
}

function isBlank(ch: string): boolean {
  return ch === ' ' || ch === '\u00a0';
}

function isUint32(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
}

export function isPageNumber(n: number): boolean {
  return Number.isInteger(n) && n >= 100 && n <= 899;
}

export function isEmergency(page: number): boolean {
  return page >= 300 && page <= 399;
}

/** Every rule a page must meet before it can be published. Returns readable errors, or [] if valid. */
export function validatePage(page: Page): string[] {
  const errors: string[] = [];
  const h = page.header;
  if (!isPageNumber(h.page)) errors.push('page number must be 100–899');
  const title = Array.from(h.title);
  if (title.length < 1 || title.length > 24 || !title.every(isAllowedChar)) {
    errors.push('title must be 1–24 allowed characters with no style codes');
  }
  if (!CODE_RE.test(h.area)) errors.push('area must match [A-Z0-9-]{2,16}');
  if (!(EVENTS as readonly string[]).includes(h.event)) errors.push(`unknown event code "${h.event}"`);
  if (!isUint32(h.issued) || !isUint32(h.expires) || h.expires <= h.issued) {
    errors.push('issued and expires must be unix seconds, with expires after issued');
  }
  if (!CODE_RE.test(h.issuer)) errors.push('issuer must match [A-Z0-9-]{2,16}');
  if (!KID_RE.test(h.kid)) errors.push('kid must be 8 lowercase hex digits');
  if (!(LANGS as readonly string[]).includes(h.lang)) errors.push(`unsupported language "${h.lang}"`);
  if (!Number.isInteger(h.edition) || h.edition < 1 || h.edition > 65535) errors.push('edition must be 1–65535');
  if (typeof h.demo !== 'boolean') errors.push('demo must be true or false');
  if (h.fastext !== undefined && (h.fastext.length !== 4 || !h.fastext.every(isPageNumber))) {
    errors.push('fastext must be four page numbers');
  }

  if ('rows' in page.body) {
    const rows = page.body.rows;
    if (rows.length > ROWS) {
      errors.push(`page has ${rows.length} rows: rows ${ROWS + 1}–${rows.length} overflow`);
    }
    let hasLabel = false;
    rows.forEach((row, index) => {
      const parsed = parseRow(row);
      if (!parsed.ok) {
        errors.push(`row ${index + 1}: ${parsed.error}`);
        return;
      }
      const cells = parsed.value;
      if (cells.length > COLS) errors.push(`row ${index + 1} is ${cells.length} characters (max ${COLS})`);
      const unreadable = cells.find((cell) => !isBlank(cell.ch) && !legible(cell.fg, cell.bg));
      if (unreadable) {
        errors.push(`row ${index + 1}: colour ${unreadable.fg} on ${unreadable.bg} is below ${MIN_CONTRAST}:1`);
      }
      if (cellsText(cells).includes(DEMO_LABEL)) hasLabel = true;
    });
    if (h.demo && !hasLabel) errors.push(`demo pages must show "${DEMO_LABEL}"`);
  } else {
    const s = page.body.sealed;
    if (s.alg !== 'PBKDF2-SHA256/AES-GCM-256') errors.push('unknown sealing algorithm');
    if (!Number.isInteger(s.iter) || s.iter < 1000 || s.iter > 10_000_000) errors.push('PBKDF2 rounds must be 1,000–10,000,000');
    if (fromBase64Url(s.salt)?.length !== 16) errors.push('salt must be 16 bytes');
    if (fromBase64Url(s.iv)?.length !== 12) errors.push('iv must be 12 bytes');
    const ct = fromBase64Url(s.ct);
    if (!ct || ct.length < 16) errors.push('ciphertext must be at least 16 bytes');
  }
  return errors;
}

/**
 * Word-wrap plain text into lines of at most `width` characters, breaking at spaces and
 * splitting words that are longer than a line. No visible character is lost or reordered.
 */
export function wrap(text: string, width = COLS): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    let rest = Array.from(word);
    if (rest.length === 0) continue;
    while (rest.length > width) {
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(rest.slice(0, width).join(''));
      rest = rest.slice(width);
    }
    if (rest.length === 0) continue;
    const piece = rest.join('');
    const candidate = line ? `${line} ${piece}` : piece;
    if (Array.from(candidate).length <= width) {
      line = candidate;
    } else {
      lines.push(line);
      line = piece;
    }
  }
  if (line) lines.push(line);
  return lines;
}
