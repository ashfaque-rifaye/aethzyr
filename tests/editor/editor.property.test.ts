// Spec 05-editor-and-operator: the Ghost Editor's correctness properties (1 and 2) as fast-check
// properties, run over generated fake bulletins and over adversarial fact sets.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { fits, packTelegram, TELEGRAM_MAX_BYTES } from '../../src/core/carriers/telegram.ts';
import { compressTelegram } from '../../src/core/editor/compose.ts';
import type { DraftMeta } from '../../src/core/editor/compose.ts';
import { draftFromBulletin } from '../../src/core/editor/draft.ts';
import { extract } from '../../src/core/editor/extract.ts';
import { splitSentences } from '../../src/core/editor/split.ts';
import type { Sentence } from '../../src/core/editor/split.ts';
import { FIELDS, validateFacts } from '../../src/core/editor/validate.ts';
import type { Fact } from '../../src/core/editor/validate.ts';
import { generateIssuerKeys } from '../../src/core/seal/keys.ts';

const pad = (n: number) => String(n).padStart(2, '0');
const place = fc.constantFrom('Old Mill Bridge', 'Mill Lane', 'the Low Road', 'North School Gym', 'Hill Road', 'St. Brendan Hall', 'Church Street');
const time = fc.tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 })).map(([h, m]) => `${pad(h)}:${pad(m)}`);
const level = fc.tuple(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 0, max: 9 })).map(([a, b]) => `${a}.${b}`);
const count = fc.integer({ min: 1, max: 1999 }).map(String);
const word = fc.constantFrom('crews', 'water', 'the', 'bridge', 'power', 'homes', 'tonight', 'checked', 'near', 'closed', 'is', 'a');
const sentence = fc.oneof(
  fc.tuple(level, place, level, time).map(([a, p, b, t]) => `The River Ash is at ${a} m at ${p} and will peak at ${b} m at ${t}.`),
  place.map((p) => `Water is already over the road near ${p}.`),
  fc.tuple(place, count).map(([p, n]) => `Go to ${p}, which has ${n} beds and takes pets.`),
  fc.constantFrom('Move uphill now.', 'Take water, medicines and a torch.', 'Do not walk or drive through flood water.', 'Please check on your neighbours.'),
  fc.tuple(place, time).map(([p, t]) => `Residents of Riverside should leave ${p} before ${t}.`),
  fc.constant('This warning is issued by CIVPROT Riverside District.'),
  fc.tuple(time, fc.integer({ min: 1, max: 28 })).map(([t, d]) => `It remains in force until ${t} on ${d} November.`),
  fc.tuple(count, place, time).map(([n, p, t]) => `Crews checked ${n} homes near ${p} at ${t}.`),
  fc.array(fc.oneof(word, count, level), { minLength: 2, maxLength: 12 }).map((w) => `${w.join(' ')}.`.replace(/^./, (c) => c.toUpperCase())),
);
const separator = fc.constantFrom(' ', '\n', '\n\n', '\n- ');
/** A fake bulletin: an optional heading, then sentences joined with spaces, line breaks, blank lines or bullets. */
const bulletin = fc
  .tuple(fc.boolean(), fc.array(fc.tuple(sentence, separator), { minLength: 1, maxLength: 14 }))
  .map(([heading, parts]) => `${heading ? 'RIVERSIDE FLOOD UPDATE (DEMO / FICTION)\n\n' : ''}${parts.map(([s, sep]) => s + sep).join('')}`);

/** The traceability condition, written independently of the validator. */
function traced(fact: Fact, sentences: readonly Sentence[]): boolean {
  const numbers = (text: string): string[] => text.match(/\d+(?:[.,:]\d+)*/g) ?? [];
  const cited = sentences.filter((s) => fact.sourceIds.includes(s.id));
  return (
    (FIELDS as readonly string[]).includes(fact.field) &&
    fact.text.trim() !== '' &&
    fact.sourceIds.length > 0 &&
    fact.sourceIds.every((id) => sentences.some((s) => s.id === id)) &&
    numbers(fact.text).every((n) => cited.some((s) => numbers(s.text).includes(n)))
  );
}

const META: DraftMeta = { page: 301, title: 'Flood update', area: 'RIVERSIDE', issuer: 'CIVPROT', kid: '6e971fb8', issued: 1_793_469_900, expires: 1_793_512_800, edition: 1, demo: true, fastext: [300, 310, 320, 100] };
let key: CryptoKey;
beforeAll(async () => {
  key = (await generateIssuerKeys()).privateKey;
});

describe('05-editor-and-operator · Ghost Editor', () => {
  it('05-editor-and-operator, Property 1: every accepted fact cites existing sentences that hold all its numbers and times', () => {
    fc.assert(
      fc.property(bulletin, (text) => {
        const sentences = splitSentences(text);
        const extraction = extract(sentences);
        const { accepted, rejected } = validateFacts(extraction.facts, sentences);
        // The offline extractor only deletes words, so the gate accepts everything it produces…
        expect(rejected).toEqual([]);
        // …and everything accepted meets the traceability condition.
        for (const fact of accepted) expect(traced(fact, sentences)).toBe(true);
      }),
      { numRuns: 400 },
    );
  });

  it('05-editor-and-operator, Property 1 (adversarial): facts with no source, unknown sources or invented numbers are always rejected', () => {
    const field = fc.oneof(fc.constantFrom(...FIELDS), fc.constantFrom('WHEN', 'what', ''));
    const factText = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc.tuple(fc.constantFrom('Peak at', 'Shelter for', 'Buses every', 'Open until'), fc.oneof(count, level, time)).map(([a, b]) => `${a} ${b}`),
    );
    let seenAccepted = 0;
    let seenRejected = 0;
    // Facts copied from a real sentence (traced), the same with an extra number (usually invented),
    // and random facts with random, missing or unknown source IDs.
    const bulletinAndFacts = bulletin.chain((text) => {
      const sentences = splitSentences(text);
      const ids = sentences.map((s) => s.id);
      const copied = fc.constantFrom(...sentences).map((s) => ['WHAT', s.text, [s.id]] as const);
      const padded = fc.tuple(fc.constantFrom(...sentences), fc.oneof(count, time)).map(([s, n]) => ['NOTE', `${s.text} ${n}`, [s.id]] as const);
      const random = fc.tuple(field, factText, fc.array(fc.constantFrom(...ids, 'S0', 'S99', 'X'), { maxLength: 3 }));
      return fc.tuple(fc.constant(sentences), fc.array(fc.oneof(copied, padded, random), { maxLength: 8 }));
    });
    fc.assert(
      fc.property(bulletinAndFacts, ([sentences, raw]) => {
        const facts: Fact[] = raw.map(([f, t, ids], i) => ({ id: `F${i + 1}`, field: f as Fact['field'], text: t, sourceIds: [...ids] }));
        const { accepted, rejected } = validateFacts(facts, sentences);
        expect(accepted.length + rejected.length).toBe(facts.length);
        for (const fact of accepted) expect(traced(fact, sentences)).toBe(true);
        for (const { fact } of rejected) expect(traced(fact, sentences)).toBe(false);
        seenAccepted += accepted.length;
        seenRejected += rejected.length;
      }),
      { numRuns: 400 },
    );
    // Not vacuous: about 1,400 facts over 400 runs, so both sides of the gate are well covered.
    expect(seenAccepted).toBeGreaterThan(200);
    expect(seenRejected).toBeGreaterThan(200);
  });

  it('05-editor-and-operator, Property 2: the telegram fits one 140-byte frame for any accepted fact set', async () => {
    const area = fc.stringMatching(/^[A-Z0-9-]{2,16}$/);
    const page = fc.integer({ min: 100, max: 899 });
    const anyText = fc.oneof(fc.string({ maxLength: 120 }), fc.string({ unit: 'grapheme', maxLength: 60 }), fc.constant('supercalifragilisticexpialidociousandthensomemorewithoutspaces'));
    const facts = fc.array(fc.tuple(fc.constantFrom(...FIELDS), anyText), { maxLength: 6 }).map((list) => list.map(([field, text], i): Fact => ({ id: `F${i + 1}`, field, text, sourceIds: ['S1'] })));
    await fc.assert(
      fc.asyncProperty(fc.oneof(bulletin.map((b) => ({ kind: 'bulletin' as const, b })), facts.map((f) => ({ kind: 'facts' as const, f }))), anyText, area, page, async (input, headline, a, p) => {
        const telegram =
          input.kind === 'bulletin'
            ? draftFromBulletin(input.b, { ...META, area: a, page: p }, [], headline).telegram.text
            : compressTelegram(input.f, headline, a, p).text;
        expect(fits(a, telegram)).toBe(true);
        expect(telegram).toMatch(new RegExp(`SEE P${p}$`));
        const packed = await packTelegram({ page: p, issued: META.issued, expires: META.expires, kid: META.kid, event: 'FLW', area: a, text: telegram, demo: true }, key);
        expect(packed.ok).toBe(true);
        if (packed.ok) expect(packed.value.length).toBeLessThanOrEqual(TELEGRAM_MAX_BYTES);
      }),
      { numRuns: 250 },
    );
  });
});
