// Clear Channel: the plain, high-contrast view for emergency pages (P300–P399), per safety.md.
// It shows labelled WHAT / WHERE / DO THIS / FROM / VALID TO fields taken only from the signed
// page. Nothing is invented: a field is copied from the page rows, or taken from the signed header.
// Spec: .kiro/specs/01-page-format (Requirement 5.3)
import { DEMO_LABEL, isEmergency, visibleText } from './model.ts';
import type { Page } from './model.ts';

export const TEXT_FIELDS = ['WHAT', 'WHERE', 'DO THIS', 'FROM'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export interface ClearField {
  readonly name: TextField;
  readonly text: string;
  /** `page`: copied from the rows. `header`: from the signed header. `missing`: the page does not say. */
  readonly source: 'page' | 'header' | 'missing';
}

export interface ClearChannelView {
  readonly page: number;
  readonly headline: string;
  readonly fields: readonly ClearField[];
  /** Other lines of the page, in order. */
  readonly notes: readonly string[];
  /** VALID TO always comes from the signed header, the value freshness checks use. */
  readonly expires: number;
  /** What the page text says under VALID TO, if anything (the page check compares it with `expires`). */
  readonly statedValidTo: string | null;
  readonly demo: boolean;
}

const LABEL_RE = /^(WHAT|WHERE|DO THIS|FROM|VALID TO)\s+(\S.*)$/;
/** The Fastext row starts with a page number, for example "300 FLOOD 310 SHELTER …". */
const FASTEXT_RE = /^\d{3}\s/;

export function normaliseText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** The Clear Channel view of an emergency page, or null for other pages and sealed pages. */
export function clearChannel(page: Page): ClearChannelView | null {
  const h = page.header;
  if (!isEmergency(h.page) || !('rows' in page.body)) return null;
  const lines = page.body.rows.map((row) => visibleText(row) ?? '');
  const found = new Map<string, string>();
  const notes: string[] = [];
  let headline = '';
  let current: string | null = null;

  // Row 0 is the Teletext header line (page number, issuer, time); the signed header covers it.
  for (let index = 1; index < lines.length; index++) {
    const raw = lines[index]!;
    const text = normaliseText(raw);
    if (!text || text.includes(DEMO_LABEL) || FASTEXT_RE.test(text)) {
      current = null;
      continue;
    }
    const label = LABEL_RE.exec(text);
    if (label && !found.has(label[1]!)) {
      current = label[1]!;
      found.set(current, label[2]!);
      continue;
    }
    if (current && /^\s{3,}\S/.test(raw)) {
      found.set(current, `${found.get(current)} ${text}`);
      continue;
    }
    current = null;
    if (!headline) headline = text;
    else notes.push(text);
  }

  const fallback: Record<TextField, string | null> = { WHAT: h.title, WHERE: h.area, 'DO THIS': null, FROM: h.issuer };
  const fields = TEXT_FIELDS.map((name): ClearField => {
    const text = found.get(name);
    if (text !== undefined) return { name, text, source: 'page' };
    const value = fallback[name];
    return value === null ? { name, text: '', source: 'missing' } : { name, text: value, source: 'header' };
  });
  return {
    page: h.page,
    headline: headline || h.title,
    fields,
    notes,
    expires: h.expires,
    statedValidTo: found.get('VALID TO') ?? null,
    demo: h.demo,
  };
}
