// Spec 05-editor-and-operator: the Operator answers only from signed pages and always cites them.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { visibleText } from '../../src/core/page/model.ts';
import type { SignedPage } from '../../src/core/page/model.ts';
import { answer, items, NO_ANSWER, normalise } from '../../src/core/operator/operator.ts';
import { validPageArb } from '../support/arbitraries.ts';

const signedArb = validPageArb.map((page): SignedPage => ({ page, sig: new Uint8Array(64) }));
const questionArb = fc.oneof(
  fc.string({ maxLength: 80 }),
  fc.constantFrom('where can I sleep tonight? I have a dog', 'where is clean water?', 'is the river flooding', 'bus to the shelter', 'weather'),
);

function pageText(signed: SignedPage): string {
  const body = signed.page.body;
  return 'rows' in body ? normalise(body.rows.map((row) => visibleText(row) ?? '').join(' ')) : '';
}

describe('05-editor-and-operator', () => {
  it('05-editor-and-operator, Property 1: every answer sentence is copied from a page it cites, or it is the no-answer reply', () => {
    fc.assert(
      fc.property(questionArb, fc.array(signedArb, { maxLength: 6 }), (question, pages) => {
        const result = answer(question, pages);
        if (result.citations.length === 0) {
          expect(result.sentences).toEqual([NO_ANSWER]);
          return;
        }
        const cited = pages.filter((p) => result.citations.some((c) => c.page === p.page.header.page && c.issued === p.page.header.issued));
        expect(cited.length).toBeGreaterThan(0);
        for (const sentence of result.sentences) {
          expect(cited.some((p) => items(p).includes(sentence) && pageText(p).includes(sentence.split(' ')[0]!))).toBe(true);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('05-editor-and-operator, Property 2: sealed family pages are never read or cited', () => {
    fc.assert(
      fc.property(questionArb, fc.array(signedArb, { maxLength: 4 }), (question, pages) => {
        const sealed: SignedPage = {
          page: {
            header: { ...pages[0]?.page.header ?? { page: 712, title: 'Family', area: 'RIVERSIDE', event: 'WELFARE', issued: 1, expires: 2, issuer: 'CIVPROT', kid: '00000000', lang: 'en', edition: 1, demo: true }, page: 712 },
            body: { sealed: { alg: 'PBKDF2-SHA256/AES-GCM-256', iter: 1000, salt: 'AAAAAAAAAAAAAAAAAAAAAA', iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAAAAAAAAAAAAAAAAAAAA' } },
          },
          sig: new Uint8Array(64),
        };
        const result = answer(question, [...pages, sealed]);
        expect(result.citations.some((c) => c.page === 712 && pages.every((p) => p.page.header.page !== 712))).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
});
