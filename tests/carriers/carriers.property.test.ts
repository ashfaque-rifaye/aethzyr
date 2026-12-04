// Spec 02-carriers: correctness properties, as fast-check property-based tests.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { toBase64Url } from '../../src/core/bytes.ts';
import { fromMorse, flashSchedule, isMorseText, maxFlashesPerSecond, MORSE_CHARS, toMorse } from '../../src/core/carriers/morse/morse.ts';
import { codesIn, spell, toScript } from '../../src/core/carriers/onair.ts';
import { fromQR, QR_BYTE_CAPACITY_M, qrPayloadBytes, toQR } from '../../src/core/carriers/qr.ts';
import { FRAME_MAX_BYTES, Reassembler, toFrames } from '../../src/core/carriers/sound/frames.ts';
import { assertSafeTones, FORBIDDEN_TONES_HZ, HUM_HZ, isForbiddenTone, MORSE_TONE_HZ, SIGN_ON_CHIME, TEST_CARD_TONE_HZ, TONE_GUARD_HZ } from '../../src/core/carriers/sound/tones.ts';
import { checkTelegram, packTelegram, TELEGRAM_MAX_BYTES } from '../../src/core/carriers/telegram.ts';
import type { Telegram } from '../../src/core/carriers/telegram.ts';
import { encodeSignedPage } from '../../src/core/page/codec.ts';
import { EVENTS, MAX_PAGE_BYTES } from '../../src/core/page/model.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';
import { validPageArb } from '../support/arbitraries.ts';

let issuerKey: CryptoKey;
let forgerKey: CryptoKey;
let kid: string;
let store: TrustStore;

beforeAll(async () => {
  const issuer = await generateIssuerKeys();
  issuerKey = issuer.privateKey;
  forgerKey = (await generateIssuerKeys()).privateKey;
  const raw = await exportPublicRaw(issuer.publicKey);
  kid = await keyId(raw);
  store = { keys: [await trustedKey({ issuer: 'CIVPROT', publicKey: toBase64Url(raw), demo: true })] };
});

const telegramArb = (maxText: number): fc.Arbitrary<Omit<Telegram, 'kid'>> =>
  fc
    .record({
      page: fc.integer({ min: 100, max: 899 }),
      issued: fc.integer({ min: 0, max: 0xffff_0000 }),
      minutes: fc.integer({ min: 1, max: 0xffff }),
      event: fc.constantFrom(...EVENTS),
      area: fc.stringMatching(/^[A-Z0-9-]{2,16}$/),
      text: fc.string({ unit: fc.integer({ min: 0x20, max: 0x7e }).map((c) => String.fromCharCode(c)), minLength: 1, maxLength: maxText }),
      demo: fc.boolean(),
    })
    .map(({ minutes, ...t }) => ({ ...t, expires: t.issued + minutes * 60 }));

describe('02-carriers', () => {
  it('02-carriers, Property 1: fromQR(toQR(p)) equals p, and the payload fits one QR code at level M', async () => {
    let largest = 0;
    await fc.assert(
      fc.asyncProperty(validPageArb, fc.uint8Array({ minLength: 64, maxLength: 64 }), async (page, sig) => {
        const signed = { page, sig };
        fc.pre(encodeSignedPage(signed).length <= MAX_PAGE_BYTES);
        const url = await toQR(signed, 'https://ghost-signal.example');
        largest = Math.max(largest, qrPayloadBytes(url));
        expect(qrPayloadBytes(url)).toBeLessThanOrEqual(QR_BYTE_CAPACITY_M[39]);
        const back = await fromQR(url);
        expect(back.ok && back.value).toEqual(signed);
      }),
      { numRuns: 300 },
    );
    expect(largest).toBeGreaterThan(0);
  });

  it('02-carriers, Property 2: every packed telegram is at most 140 bytes including its signature, and only over-long ones are refused', async () => {
    await fc.assert(
      fc.asyncProperty(telegramArb(100), async (t) => {
        const result = await packTelegram({ ...t, kid }, issuerKey);
        const needed = 16 + t.area.length + t.text.length + 64;
        if (result.ok) return result.value.length <= TELEGRAM_MAX_BYTES && result.value.length === needed;
        return result.error.kind === 'too-long' && needed > TELEGRAM_MAX_BYTES && result.error.excess === needed - 140;
      }),
      { numRuns: 500 },
    );
  });

  it('02-carriers, Property 3: carousel frames reassemble to the same bytes in any order, with any duplicates', () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ minLength: 1, maxLength: 2048 }),
        fc.integer({ min: 0, max: 65535 }),
        fc.array(fc.nat(), { maxLength: 40 }),
        fc.nat(),
        (data, msgId, extra, seed) => {
          const frames = toFrames(data, msgId);
          expect(frames.every((f) => f.length <= FRAME_MAX_BYTES)).toBe(true);
          if (data.length >= 11) expect(frames.every((f) => f.length >= 16)).toBe(true);
          const delivery = [...frames, ...extra.map((i) => frames[i % frames.length]!)];
          delivery.sort((a, b) => ((a[3]! * 7919 + seed) % 101) - ((b[3]! * 7919 + seed) % 101));
          const receiver = new Reassembler();
          let done: Uint8Array | null = null;
          for (const frame of delivery) done = receiver.add(frame).done ?? done;
          expect(done).toEqual(data);
        },
      ),
      { numRuns: 500 },
    );
  });

  it('02-carriers, Property 4: if every frame arrives at least once within N carousel cycles, the receiver completes', () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ minLength: 1, maxLength: 2048 }),
        fc.integer({ min: 1, max: 6 }),
        fc.infiniteStream(fc.boolean()),
        (data, cycles, losses) => {
          const frames = toFrames(data, 7);
          const lastChance = frames.map((_, i) => (i * 13) % cycles);
          const receiver = new Reassembler();
          let done: Uint8Array | null = null;
          const loss = losses[Symbol.iterator]();
          for (let cycle = 0; cycle < cycles; cycle++) {
            frames.forEach((frame, i) => {
              const lost = loss.next().value === true && cycle !== lastChance[i];
              if (!lost) done = receiver.add(frame).done ?? done;
            });
          }
          expect(done).toEqual(data);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('02-carriers, Property 5: fromMorse(toMorse(t)) equals t in upper case for Morse-supported text', () => {
    const word = fc.string({ unit: fc.constantFrom(...MORSE_CHARS), minLength: 1, maxLength: 10 });
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 6 }), (words) => {
        const text = words.join(' ');
        return isMorseText(text) && fromMorse(toMorse(text)) === text.toUpperCase();
      }),
      { numRuns: 1000 },
    );
  });

  it('02-carriers, Property 6: no flash schedule ever has more than 3 flashes in any 1-second window, even with opt-in', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: fc.constantFrom(...MORSE_CHARS, ' '), maxLength: 40 }),
        fc.integer({ min: 1, max: 60 }),
        fc.boolean(),
        (text, wpm, optIn) => maxFlashesPerSecond(flashSchedule(text, { wpm, optIn })) <= 3,
      ),
      { numRuns: 1000 },
    );
  });

  it('02-carriers, Property 7: every alphanumeric code in a page appears fully spelled in the on-air script', () => {
    fc.assert(
      fc.property(validPageArb, (page) => {
        if (!('rows' in page.body)) return true;
        const script = toScript(page).join('\n');
        const codes = page.body.rows.flatMap((row) => codesIn(row.replace(/\^./g, '')));
        return codes.every((code) => script.includes(spell(code)));
      }),
      { numRuns: 500 },
    );
  });

  it('02-carriers, Property 8 (added): a telegram passes the seal check only with the issuer key, and any changed byte fails it', async () => {
    await fc.assert(
      fc.asyncProperty(telegramArb(40), fc.nat(), fc.integer({ min: 1, max: 255 }), async (t, position, delta) => {
        const packed = await packTelegram({ ...t, kid }, issuerKey);
        fc.pre(packed.ok);
        if (!packed.ok) return;
        const verdict = await checkTelegram(packed.value, store);
        expect(verdict.status).toBe('genuine');
        if (verdict.status === 'genuine') expect(verdict.telegram).toEqual({ ...t, kid });
        const forged = await packTelegram({ ...t, kid }, forgerKey);
        if (forged.ok) expect((await checkTelegram(forged.value, store)).status).toBe('forged');
        const tampered = packed.value.slice();
        const i = position % tampered.length;
        tampered[i] = (tampered[i]! + delta) % 256;
        expect((await checkTelegram(tampered, store)).status).not.toBe('genuine');
      }),
      { numRuns: 300 },
    );
  });

  it('02-carriers, Property 9 (added): no tone we can play is within 40 Hz of the EAS/WEA (853, 960 Hz) or weather-radio (1050 Hz) tones', () => {
    expect(() => assertSafeTones(SIGN_ON_CHIME)).not.toThrow();
    expect(isForbiddenTone(MORSE_TONE_HZ)).toBe(false);
    for (const hz of [...HUM_HZ, TEST_CARD_TONE_HZ]) expect(isForbiddenTone(hz)).toBe(false);
    fc.assert(
      fc.property(fc.double({ min: 20, max: 20000, noNaN: true }), (hz) => {
        const near = FORBIDDEN_TONES_HZ.some((f) => Math.abs(hz - f) < TONE_GUARD_HZ);
        const blocked = (() => {
          try {
            assertSafeTones([{ hz, ms: 100 }]);
            return false;
          } catch {
            return true;
          }
        })();
        return blocked === near;
      }),
      { numRuns: 2000 },
    );
  });
});
