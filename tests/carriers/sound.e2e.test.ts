// End to end over simulated sound: a signed telegram goes through the real ggwave modem
// (bytes → audio samples → bytes) and then through the seal check.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { toBase64Url } from '../../src/core/bytes.ts';
import { createModem } from '../../src/core/carriers/sound/modem.ts';
import type { Modem } from '../../src/core/carriers/sound/modem.ts';
import { checkTelegram, packTelegram } from '../../src/core/carriers/telegram.ts';
import type { Telegram } from '../../src/core/carriers/telegram.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';

let modem: Modem;
let issuerKey: CryptoKey;
let forgerKey: CryptoKey;
let store: TrustStore;
let p300: Telegram;

beforeAll(async () => {
  modem = await createModem(48000);
  const issuer = await generateIssuerKeys();
  issuerKey = issuer.privateKey;
  forgerKey = (await generateIssuerKeys()).privateKey;
  const raw = await exportPublicRaw(issuer.publicKey);
  store = { keys: [await trustedKey({ issuer: 'CIVPROT', publicKey: toBase64Url(raw), demo: true })] };
  p300 = {
    page: 300,
    issued: 1_796_306_520,
    expires: 1_796_306_520 + 6 * 3600,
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

    const heard = modem.decode(modem.encode(genuine.value));
    expect(heard).toEqual(genuine.value);
    expect((await checkTelegram(heard!, store)).status).toBe('genuine');

    const heardForged = modem.decode(modem.encode(forged.value));
    expect((await checkTelegram(heardForged!, store)).status).toBe('forged');
  }, 120_000);

  it('02-carriers, Property 10 (added): any 1–140 bytes, zero bytes included, survive the ggwave modem unchanged', () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 140 }), (bytes) => {
        expect(modem.decode(modem.encode(bytes))).toEqual(bytes);
      }),
      { numRuns: 12 },
    );
  }, 300_000);
});
