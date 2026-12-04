// Spec 01 task 7: keyWords() turns a public key into four place-like words people can read aloud.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { byteWord, keyWords } from '../../src/core/seal/keys.ts';
import { fromBase64Url } from '../../src/core/bytes.ts';
import { DEMO_ISSUER_KEY_WORDS, DEMO_ISSUER_PUBLIC_KEY } from '../../src/demo/demo-keys.ts';

describe('keyWords', () => {
  it('gives the demo key the four words printed on posters and seal lines', async () => {
    const raw = fromBase64Url(DEMO_ISSUER_PUBLIC_KEY)!;
    expect(await keyWords(raw)).toEqual([...DEMO_ISSUER_KEY_WORDS]);
  });

  it('is deterministic and always four upper-case words from the bundled list', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 80 }), async (raw) => {
        const a = await keyWords(raw);
        const b = await keyWords(raw);
        expect(a).toEqual(b);
        expect(a).toHaveLength(4);
        for (const w of a) expect(w).toMatch(/^[A-Z]{5,8}$/);
      }),
      { numRuns: 100 },
    );
  });

  it('maps all 256 bytes to 256 different words', () => {
    const words = new Set(Array.from({ length: 256 }, (_, b) => byteWord(b)));
    expect(words.size).toBe(256);
  });

  it('a one-byte change in the key changes the words', async () => {
    const raw = fromBase64Url(DEMO_ISSUER_PUBLIC_KEY)!;
    const other = raw.slice();
    other[10] = other[10]! ^ 0x01;
    expect(await keyWords(other)).not.toEqual(await keyWords(raw));
  });
});
