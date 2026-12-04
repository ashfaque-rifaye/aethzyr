// Spec 05-editor-and-operator, Property 6: radiogram bound. The writer (I'm Safe's offline
// shortener, src/ui/apps/safe/model.ts) and the check that guards sealing (acceptRadiogram) are
// both pure, so they run in Node.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { utf8 } from '../../src/core/bytes.ts';
import { acceptRadiogram, check, formatRadiogram, MAX_TEXT_BYTES, radiogramText } from '../../src/core/relay/radiogram.ts';
import { QUICK_ADDS, shorten } from '../../src/ui/apps/safe/model.ts';

/** Everything Property 6 asks of an accepted radiogram text. */
function expectRadiogramBody(text: string): void {
  expect(utf8(text).length).toBeLessThanOrEqual(MAX_TEXT_BYTES);
  expect(text).toBe(text.toUpperCase());
  // Radiogram style: letters, digits, "/" and "-" in words, single spaces, "X" for a full stop.
  expect(text).toMatch(/^[A-Z0-9/-]+( [A-Z0-9/-]+)*$/);
  expect(radiogramText(text)).toBe(text);
  // CHECK as a receiver counts it: the words on the text line of the formatted radiogram.
  const lines = formatRadiogram({ nr: 7, precedence: 'WELFARE', from: 'LANTERN-3', place: 'RIVERSIDE', time: '1440', to: 'RAVEN FAMILY', text });
  const ck = Number(/ CK (\d+) /.exec(lines[0]!)?.[1]);
  expect(ck).toBe(check(text));
  expect(ck).toBe(lines[3]!.split(' ').length);
}

/** Words people say in an "I'm safe" message, plus punctuation, contractions and a real word X. */
const said = fc
  .array(
    fc.oneof(
      fc.constantFrom('we', "we're", 'fine', 'ok', 'safe', 'at', 'the', 'school', 'gym', 'hall', 'with', 'dog', 'kids', 'gran', 'phone', 'battery', 'dead', 'low', 'call', 'tomorrow', 'tonight', 'hurt', 'X', 'x', 'St.', "Mary's", '4.1', '18:00'),
      fc.constantFrom('.', ',', '!', '?', '…', '—', "'", '"', '\n', '\t', '  '),
      fc.string({ maxLength: 12 }),
      fc.string({ unit: 'grapheme', maxLength: 6 }),
    ),
    { maxLength: 80 },
  )
  .map((parts) => parts.join(' '));
const anyText = fc.oneof(said, fc.string({ maxLength: 400 }), fc.string({ unit: 'grapheme', maxLength: 200 }), fc.string({ unit: 'binary', maxLength: 200 }));

/** Shelter names as a signed P310 page could print them. */
const shelterNames = fc.array(
  fc.oneof(fc.constantFrom('North School Gym', 'St Brendan Hall', "St. Mary's Hall", 'Library basement', 'Élan Centre', 'Hall 2/B', 'X Hall'), fc.string({ maxLength: 40 }), fc.string({ unit: 'grapheme', maxLength: 20 })),
  { maxLength: 4 },
);

describe('05-editor-and-operator · radiogram writer', () => {
  it('05-editor-and-operator, Property 6: any accepted radiogram text is at most 140 bytes, upper case in radiogram style, and its CHECK equals its word count', () => {
    fc.assert(
      fc.property(anyText, (text) => {
        const accepted = acceptRadiogram(text);
        const body = radiogramText(text);
        if (accepted.ok) {
          expect(accepted.value).toBe(body);
          expectRadiogramBody(accepted.value);
        } else {
          // Refused only when nothing is left, or it would not fit one sound frame.
          expect(body === '' || utf8(body).length > MAX_TEXT_BYTES).toBe(true);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it("05-editor-and-operator, Property 6 (writer): every proposal I'm Safe makes from a person's words is accepted unchanged", () => {
    // Half the time the person names one of the shelters, as people do ("we're at the school gym").
    const message = fc.tuple(anyText, shelterNames, fc.nat(), fc.boolean()).map(([words, names, i, mention]) => ({
      names,
      words: mention && names.length > 0 ? `${words} we are at ${names[i % names.length]}` : words,
    }));
    let proposals = 0;
    let places = 0;
    fc.assert(
      fc.property(message, fc.subarray([...QUICK_ADDS]), ({ words, names }, quick) => {
        const proposal = shorten(words, names, quick);
        // Nothing usable in the words: no proposal, and nothing can be sealed.
        if (proposal === '') return;
        proposals++;
        if (/(^| X )AT /.test(proposal)) places++;
        const accepted = acceptRadiogram(proposal);
        expect(accepted).toEqual({ ok: true, value: proposal });
        expectRadiogramBody(proposal);
      }),
      { numRuns: 1000 },
    );
    // Not vacuous: most runs make a proposal, and many of them name a shelter from the page.
    expect(proposals).toBeGreaterThan(600);
    expect(places).toBeGreaterThan(150);
  });
});
