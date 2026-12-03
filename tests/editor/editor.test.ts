// Spec 05-editor-and-operator, Requirement 1: example checks of the Ghost Editor on the two demo
// bulletins in scripts/bulletins/ and on the sentence splitter.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { draftMeta, parseBulletin } from '../../src/core/editor/bulletin.ts';
import { draftFromBulletin } from '../../src/core/editor/draft.ts';
import { splitSentences } from '../../src/core/editor/split.ts';
import { validatePage } from '../../src/core/page/model.ts';

const KEYS = { kid: '6e971fb8', issuer: 'CIVPROT', demo: true };

function draftOf(name: string) {
  const file = parseBulletin(readFileSync(join(import.meta.dirname, '..', '..', 'scripts', 'bulletins', name), 'utf8'));
  const meta = draftMeta(file.meta, KEYS);
  if (!meta.ok) throw new Error(meta.error.join('; '));
  return draftFromBulletin(file.body, meta.value, file.suggestions, file.meta.headline);
}

describe('Ghost Editor', () => {
  it('splits sentences with IDs, keeping decimals, abbreviations and bullets intact', () => {
    const sentences = splitSentences('RIVER UPDATE\n\nSt. Brendan Hall is open. The river is at 4.1 m\nand rising!\n- Bring water.\n- Go uphill');
    expect(sentences).toEqual([
      { id: 'S1', text: 'RIVER UPDATE' },
      { id: 'S2', text: 'St. Brendan Hall is open.' },
      { id: 'S3', text: 'The river is at 4.1 m and rising!' },
      { id: 'S4', text: 'Bring water.' },
      { id: 'S5', text: 'Go uphill' },
    ]);
  });

  it('drafts the evening update as a valid page and a 137-byte telegram, every fact traced', () => {
    const draft = draftOf('riverside-evening-update.txt');
    expect(draft.rejected).toEqual([]);
    expect(draft.facts.map((f) => [f.field, f.sourceIds.join()])).toEqual([
      ['WHAT', 'S2'],
      ['WHERE', 'S3'],
      ['DO THIS', 'S4'],
      ['DO THIS', 'S5'],
      ['DO THIS', 'S6'],
      ['DO THIS', 'S7'],
      ['NOTE', 'S8'],
      ['FROM', 'S9'],
      ['VALID TO', 'S10'],
    ]);
    expect(validatePage(draft.page)).toEqual([]);
    expect(draft.telegram).toEqual({ text: 'FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P301', bytes: 137, facts: ['F3'] });
    expect(draft.signable).toBe(true);
  });

  it('rejects the two unchecked suggestions in the shuttle notice and blocks signing', () => {
    const draft = draftOf('riverside-shuttle-rumour.txt');
    expect(draft.rejected.map((r) => r.reason)).toEqual(['no source sentence', '"5.2" is not in S2']);
    expect(draft.checks.find((c) => c.id === 'traced')).toMatchObject({ ok: false, blocking: true });
    expect(draft.signable).toBe(false);
    // Rejected facts never reach the page.
    expect(JSON.stringify(draft.page)).not.toMatch(/5\.2|every 10 minutes/);
  });

  it('refuses a bulletin header with a bad page number, area or times', () => {
    const meta = draftMeta({ page: '99', title: 'X', area: 'river side', issued: 'soon', expires: '2026-11-01T06:00Z' }, KEYS);
    expect(meta.ok).toBe(false);
    if (!meta.ok) expect(meta.error).toEqual(['page must be a number from 100 to 899', 'area must be 2–16 of A–Z, 0–9 and -', 'issued must be an ISO time, for example 2026-10-31T17:45Z']);
  });
});
