// Spec 05-editor-and-operator: the Operator answers only from genuine, fresh signed pages and
// always cites them. Property numbers follow the spec draft (1, 2 and 6 are Ghost Editor and
// radiogram-writer properties, not built yet).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { freshness } from '../../src/core/page/freshness.ts';
import { visibleText } from '../../src/core/page/model.ts';
import type { SignedPage } from '../../src/core/page/model.ts';
import { answer, items, NO_ANSWER, normalise } from '../../src/core/operator/operator.ts';
import type { TrustedKey } from '../../src/core/seal/keys.ts';
import type { Received } from '../../src/core/seal/sign.ts';
import type { Edition, EditionEntry } from '../../src/ui/data/edition.ts';
import { genuinePages } from '../../src/ui/data/useEdition.ts';
import { validPageArb } from '../support/arbitraries.ts';

const signedArb = validPageArb.map((page): SignedPage => ({ page, sig: new Uint8Array(64) }));
const questionArb = fc.oneof(
  fc.string({ maxLength: 80 }),
  fc.constantFrom('where can I sleep tonight? I have a dog', 'where is clean water?', 'is the river flooding', 'bus to the shelter', 'weather 40 mm'),
);
const nowArb = fc.integer({ min: 1_600_000_000, max: 2_100_000_000 });

function pageText(signed: SignedPage): string {
  const body = signed.page.body;
  return 'rows' in body ? normalise(body.rows.map((row) => visibleText(row) ?? '').join(' ')) : '';
}

function citedPages(pages: readonly SignedPage[], citations: readonly { page: number; issued: number }[]): SignedPage[] {
  return pages.filter((p) => citations.some((c) => c.page === p.page.header.page && c.issued === p.page.header.issued));
}

describe('05-editor-and-operator', () => {
  it('05-editor-and-operator, Property 3: every answer cites a page its sentences were copied from, or is the no-answer reply', () => {
    fc.assert(
      fc.property(questionArb, fc.array(signedArb, { maxLength: 6 }), nowArb, (question, pages, now) => {
        const result = answer(question, pages, now);
        if (result.citations.length === 0) {
          expect(result.sentences).toEqual([NO_ANSWER]);
          return;
        }
        const cited = citedPages(pages, result.citations);
        expect(cited.length).toBeGreaterThan(0);
        for (const sentence of result.sentences) expect(cited.some((p) => items(p).includes(sentence))).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it('05-editor-and-operator, Property 4: every number in an answer appears in the page it cites', () => {
    fc.assert(
      fc.property(questionArb, fc.array(signedArb, { maxLength: 6 }), nowArb, (question, pages, now) => {
        const result = answer(question, pages, now);
        const text = citedPages(pages, result.citations).map(pageText).join(' ');
        for (const number of result.sentences.join(' ').match(/\d+/g) ?? []) {
          if (result.citations.length > 0) expect(text).toContain(number);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('05-editor-and-operator, Property 5: stale pages and pages that failed the seal check are never cited', () => {
    const key = { kid: '00000000', issuer: 'CIVPROT', demo: true } as unknown as TrustedKey;
    fc.assert(
      fc.property(questionArb, fc.array(fc.tuple(signedArb, fc.boolean()), { maxLength: 6 }), nowArb, (question, entries, now) => {
        const pages = new Map<number, EditionEntry>();
        entries.forEach(([signed, forged], i) => {
          const received: Received = forged ? { kind: 'forged', signed, reason: 'test' } : { kind: 'genuine', signed, key };
          pages.set(i, { number: signed.page.header.page, title: signed.page.header.title, bytes: 0, received });
        });
        const edition = { pages } as unknown as Edition;
        const result = answer(question, genuinePages(edition), now);
        for (const citation of result.citations) {
          const source = entries.filter(([s]) => s.page.header.page === citation.page && s.page.header.issued === citation.issued);
          expect(source.some(([, forged]) => !forged)).toBe(true);
          for (const [s, forged] of source) if (!forged) expect(freshness(s.page.header, now)).toBe('fresh');
        }
      }),
      { numRuns: 500 },
    );
  });

  it('05-editor-and-operator, Property 7 (added): sealed family pages are never read or cited', () => {
    fc.assert(
      fc.property(questionArb, fc.array(signedArb, { maxLength: 4 }), nowArb, (question, pages, now) => {
        const sealed: SignedPage = {
          page: {
            header: { page: 712, title: 'Family', area: 'RIVERSIDE', event: 'WELFARE', issued: now - 60, expires: now + 3600, issuer: 'CIVPROT', kid: '00000000', lang: 'en', edition: 1, demo: true },
            body: { sealed: { alg: 'PBKDF2-SHA256/AES-GCM-256', iter: 1000, salt: 'AAAAAAAAAAAAAAAAAAAAAA', iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAAAAAAAAAAAAAAAAAAAA' } },
          },
          sig: new Uint8Array(64),
        };
        const result = answer(question, [...pages.filter((p) => p.page.header.page !== 712), sealed], now);
        expect(result.citations.some((c) => c.page === 712)).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
});
