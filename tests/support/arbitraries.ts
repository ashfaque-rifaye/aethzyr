// Shared fast-check generators for pages.
import fc from 'fast-check';
import { DEMO_LABEL, EVENTS, LANGS } from '../../src/core/page/model.ts';
import type { Page, PageHeader } from '../../src/core/page/model.ts';

const EXTRA_CHARS = ['é', 'ñ', 'ü', 'ß', '°', '·', '—', '→', '✓', '█', '▀', '▄', '€', '¿', 'Ā'];
const ASCII = Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).filter((c) => c !== '^');

export const pageChar = fc.constantFrom(...ASCII, ...EXTRA_CHARS);

export const plainText = (maxLength: number, minLength = 0) => fc.string({ unit: pageChar, minLength, maxLength });

/** Legible style prefixes only (every pair is at least 4.5:1). */
const STYLE = fc.constantFrom('', '', '^y', '^c', '^g', '^m', '^r', '^w', '^Y^k', '^B^w', '^C^k');

export const rowArb = fc.tuple(STYLE, plainText(40)).map(([style, text]) => style + text);

const code = fc.stringMatching(/^[A-Z0-9-]{2,16}$/);
const pageNumber = fc.integer({ min: 100, max: 899 });

export const headerArb: fc.Arbitrary<PageHeader> = fc
  .record({
    page: pageNumber,
    title: plainText(24, 1),
    area: code,
    event: fc.constantFrom(...EVENTS),
    issued: fc.integer({ min: 1_600_000_000, max: 2_000_000_000 }),
    life: fc.integer({ min: 1, max: 30 * 24 * 3600 }),
    issuer: code,
    kid: fc.stringMatching(/^[0-9a-f]{8}$/),
    lang: fc.constantFrom(...LANGS),
    edition: fc.integer({ min: 1, max: 65535 }),
    demo: fc.boolean(),
    fastext: fc.option(fc.tuple(pageNumber, pageNumber, pageNumber, pageNumber), { nil: undefined }),
  })
  .map(({ life, fastext, ...h }) => {
    const header: PageHeader = { ...h, expires: h.issued + life };
    return fastext === undefined ? header : { ...header, fastext };
  });

/** A page that passes validatePage (it may still be over the byte budget). */
export const validPageArb: fc.Arbitrary<Page> = fc
  .tuple(headerArb, fc.array(rowArb, { maxLength: 23 }))
  .map(([header, rows]) => ({ header, body: { rows: header.demo ? [...rows, DEMO_LABEL] : rows } }));

/** Pages with any rows at all, including invalid markup, too many rows and long rows. */
export const anyPageArb: fc.Arbitrary<Page> = fc
  .tuple(headerArb, fc.array(fc.string({ maxLength: 60 }), { maxLength: 30 }))
  .map(([header, rows]) => ({ header, body: { rows } }));
