// Spec 01-page-format: correctness properties, as fast-check property-based tests.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { decodeSignedPage, encodeSignedPage } from '../../src/core/page/codec.ts';
import { freshness } from '../../src/core/page/freshness.ts';
import { COLS, DEMO_LABEL, MAX_PAGE_BYTES, ROWS, cellsText, legible, validatePage, visibleText, wrap } from '../../src/core/page/model.ts';
import { clearChannel, normaliseText } from '../../src/core/page/clearchannel.ts';
import type { Page } from '../../src/core/page/model.ts';
import { render } from '../../src/core/page/render.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';
import { publish, receivePage, signPage } from '../../src/core/seal/sign.ts';
import { headerArb, plainText, validPageArb, anyPageArb } from '../support/arbitraries.ts';
import { toBase64Url } from '../../src/core/bytes.ts';

const strip = (s: string) => s.replace(/\s/g, '');

let privateKey: CryptoKey;
let store: TrustStore;
let kid: string;
const ISSUER = 'CIVPROT';

/** Give a generated page the test issuer and key id, so its seal can be checked. */
function asIssued(page: Page): Page {
  return { ...page, header: { ...page.header, issuer: ISSUER, kid } };
}

beforeAll(async () => {
  const pair = await generateIssuerKeys();
  privateKey = pair.privateKey;
  const raw = await exportPublicRaw(pair.publicKey);
  kid = await keyId(raw);
  store = { keys: [await trustedKey({ issuer: ISSUER, publicKey: toBase64Url(raw), demo: true })] };
});

describe('01-page-format', () => {
  it('01-page-format, Property 1: render returns exactly 24 rows of 40 cells for any page', () => {
    fc.assert(
      fc.property(anyPageArb, (page) => {
        const grid = render(page);
        return grid.length === ROWS && grid.every((row) => row.length === COLS);
      }),
      { numRuns: 500 },
    );
  });

  it('01-page-format, Property 2: wrap is lossless and every line fits in 40 columns', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), fc.integer({ min: 1, max: 40 }), (text, width) => {
        const lines = wrap(text, width);
        return strip(lines.join('')) === strip(text) && lines.every((line) => Array.from(line).length <= width);
      }),
      { numRuns: 1000 },
    );
  });

  it('01-page-format, Property 3: decode(encode(p)) equals p for every page within the budget', () => {
    fc.assert(
      fc.property(validPageArb, fc.uint8Array({ minLength: 64, maxLength: 64 }), (page, sig) => {
        const bytes = encodeSignedPage({ page, sig });
        fc.pre(bytes.length <= MAX_PAGE_BYTES);
        const decoded = decodeSignedPage(bytes);
        expect(decoded.ok).toBe(true);
        if (decoded.ok) expect(decoded.value).toEqual({ page, sig });
      }),
      { numRuns: 500 },
    );
  });

  it('01-page-format, Property 4: every page publish() accepts is at most 2,048 bytes, and bigger pages are refused', async () => {
    await fc.assert(
      fc.asyncProperty(validPageArb, async (page) => {
        const result = await publish(asIssued(page), privateKey);
        if (result.ok) return result.value.bytes.length <= MAX_PAGE_BYTES;
        return result.error.kind === 'too-large' && result.error.bytes > MAX_PAGE_BYTES;
      }),
      { numRuns: 200 },
    );
  });

  it('01-page-format, Property 5: changing any byte of a signed page means it is never accepted as genuine', async () => {
    await fc.assert(
      fc.asyncProperty(
        validPageArb,
        fc.nat(),
        fc.integer({ min: 1, max: 255 }),
        async (page, position, delta) => {
          const signed = await signPage(asIssued(page), privateKey);
          const bytes = encodeSignedPage(signed);
          fc.pre(bytes.length <= MAX_PAGE_BYTES);
          expect((await receivePage(bytes, store)).kind).toBe('genuine');
          const tampered = bytes.slice();
          const index = position % tampered.length;
          tampered[index] = (tampered[index]! + delta) % 256;
          const received = await receivePage(tampered, store);
          expect(received.kind).not.toBe('genuine');
        },
      ),
      { numRuns: 300 },
    );
  });

  it('01-page-format, Property 6: decode never throws on arbitrary bytes', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 2500 }), (bytes) => {
        const result = decodeSignedPage(bytes);
        return typeof result.ok === 'boolean';
      }),
      { numRuns: 1000 },
    );
  });

  it('01-page-format, Property 7: freshness is monotonic (stale at t means stale at every later t)', () => {
    fc.assert(
      fc.property(headerArb, fc.integer({ min: 0, max: 2_100_000_000 }), fc.nat(10_000_000), (header, t, later) => {
        if (freshness(header, t) === 'stale') return freshness(header, t + later) === 'stale';
        return true;
      }),
      { numRuns: 1000 },
    );
  });

  it('01-page-format, Property 8 (added): every visible character of a valid page has contrast of at least 4.5:1', () => {
    fc.assert(
      fc.property(validPageArb, (page) => {
        expect(validatePage(page)).toEqual([]);
        return render(page).every((row) => row.every((cell) => cell.ch === ' ' || legible(cell.fg, cell.bg)));
      }),
      { numRuns: 500 },
    );
  });

  it('01-page-format, Property 10 (added): Clear Channel shows only what the signed page says, and every labelled field round-trips', () => {
    const visible = (page: Page) =>
      normaliseText(('rows' in page.body ? page.body.rows : []).map((row) => visibleText(row) ?? '').join(' '));
    const word = fc.stringMatching(/^[A-Za-z0-9,.()]{1,8}$/);
    const phrase = fc.array(word, { minLength: 1, maxLength: 3 }).map((w) => w.join(' '));
    // (a) Any emergency page: page fields are copied text, header fields are exact, VALID TO is the signed expiry.
    fc.assert(
      fc.property(validPageArb, fc.integer({ min: 300, max: 399 }), (base, number) => {
        const page: Page = { ...base, header: { ...base.header, page: number } };
        const view = clearChannel(page);
        expect(view).not.toBeNull();
        if (!view) return;
        const text = visible(page);
        expect(view.expires).toBe(page.header.expires);
        expect(view.fields.map((f) => f.name)).toEqual(['WHAT', 'WHERE', 'DO THIS', 'FROM']);
        for (const field of view.fields) {
          if (field.source === 'page') expect(text).toContain(field.text);
          if (field.source === 'header') {
            const expected = { WHAT: page.header.title, WHERE: page.header.area, FROM: page.header.issuer }[field.name as 'WHAT' | 'WHERE' | 'FROM'];
            expect(field.text).toBe(expected);
          }
        }
        for (const note of view.notes) expect(text).toContain(note);
        expect(clearChannel({ ...page, header: { ...page.header, page: 299 } })).toBeNull();
      }),
      { numRuns: 500 },
    );
    // (b) Pages written with the labels give back exactly those fields.
    fc.assert(
      fc.property(headerArb, phrase, phrase, phrase, phrase, (header, what, where, doThis, from) => {
        const page: Page = {
          header: { ...header, page: 300, demo: true },
          body: { rows: ['^w P300 CIVPROT', '^R^k FLOOD WARNING', '', `^y WHAT     ^w${what}`, `^y WHERE    ^w${where}`, `^y DO THIS  ^w${doThis}`, `^y FROM     ^w${from}`, DEMO_LABEL] },
        };
        const fields = clearChannel(page)?.fields ?? [];
        expect(fields.map((f) => [f.text, f.source])).toEqual([what, where, doThis, from].map((t) => [t, 'page']));
      }),
      { numRuns: 300 },
    );
  });

  it('01-page-format, Property 9 (added): every demo page shows the DEMO / FICTION label, and pages without it are refused', () => {
    fc.assert(
      fc.property(validPageArb, plainText(40), (page, filler) => {
        if (!page.header.demo) return true;
        const shown = render(page).some((row) => cellsText(row).includes(DEMO_LABEL));
        const withoutLabel: Page = { ...page, body: { rows: [filler.replace(DEMO_LABEL, '')] } };
        return shown && validatePage(withoutLabel).some((e) => e.includes('DEMO / FICTION'));
      }),
      { numRuns: 300 },
    );
  });
});
