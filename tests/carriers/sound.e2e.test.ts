// End to end over simulated sound: a signed telegram goes through the real ggwave modem
// (bytes → audio samples → microphone-sized chunks → bytes) and then through the seal check.
// Each test reception uses a fresh decoder, like a phone that starts listening.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { toBase64Url } from '../../src/core/bytes.ts';
import { createModem, MIN_FRAME_BYTES } from '../../src/core/carriers/sound/modem.ts';
import type { Modem } from '../../src/core/carriers/sound/modem.ts';
import { checkTelegram, packTelegram } from '../../src/core/carriers/telegram.ts';
import type { Telegram } from '../../src/core/carriers/telegram.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';

let sender: Modem;
let issuerKey: CryptoKey;
let forgerKey: CryptoKey;
let store: TrustStore;
let p300: Telegram;

async function hear(bytes: Uint8Array): Promise<Uint8Array[]> {
  const receiver = await createModem(48000);
  try {
    return receiver.decodeAll(sender.encode(bytes));
  } finally {
    receiver.free();
  }
}

beforeAll(async () => {
  sender = await createModem(48000);
  const issuer = await generateIssuerKeys();
  issuerKey = issuer.privateKey;
  forgerKey = (await generateIssuerKeys()).privateKey;
  const raw = await exportPublicRaw(issuer.publicKey);
  store = { keys: [await trustedKey({ issuer: 'CIVPROT', publicKey: toBase64Url(raw), demo: true })] };
  p300 = {
    page: 300,
    issued: 1_793_455_320,
    expires: 1_793_455_320 + 12 * 3600,
    kid: await keyId(raw),
    event: 'FLW',
    area: 'RIVERSIDE',
    text: 'FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P310',
    demo: true,
  };
}, 60_000);

describe('02-carriers sound end to end', () => {
  it('the P300 telegram survives ggwave and passes the seal check; a forged one is rejected', async () => {
    const genuine = await packTelegram(p300, issuerKey);
    const forged = await packTelegram(p300, forgerKey);
    expect(genuine.ok && forged.ok).toBe(true);
    if (!genuine.ok || !forged.ok) return;
    expect(genuine.value.length).toBeLessThanOrEqual(140);

    const heard = await hear(genuine.value);
    expect(heard).toEqual([genuine.value]);
    expect((await checkTelegram(heard[0]!, store)).status).toBe('genuine');

    const heardForged = await hear(forged.value);
    expect(heardForged).toHaveLength(1);
    expect((await checkTelegram(heardForged[0]!, store)).status).toBe('forged');
  }, 120_000);

  it('02-carriers, Property 10 (added): any 16–140-byte frame, zero bytes included, is heard exactly once and unchanged', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: MIN_FRAME_BYTES, maxLength: 140 }), async (bytes) => {
        expect(await hear(bytes)).toEqual([bytes]);
      }),
      { numRuns: 25 },
    );
  }, 600_000);

  it('refuses frames shorter than 16 bytes, where ggwave error correction is unreliable', () => {
    expect(() => sender.encode(new Uint8Array(15))).toThrow(/16–140 bytes/);
    expect(() => sender.encode(new Uint8Array(141))).toThrow(/16–140 bytes/);
  });
});
