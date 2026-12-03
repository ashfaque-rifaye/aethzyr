// Test helper for app tests: a small demo edition signed with a throwaway key, plus a forger's key.
// Only tests import this file, so it never reaches the browser bundle.
import { toBase64Url } from '../../core/bytes.ts';
import { encodeSignedPage } from '../../core/page/codec.ts';
import { DEMO_LABEL } from '../../core/page/model.ts';
import type { Page, SignedPage } from '../../core/page/model.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../core/seal/keys.ts';
import { signPage } from '../../core/seal/sign.ts';
import type { Edition, EditionEntry } from '../data/edition.ts';

export const TEST_ISSUED = 1_793_455_320;

export function testPage(page: number, kid: string, title: string, rows: readonly string[], issued = TEST_ISSUED): Page {
  return {
    header: { page, title, area: 'RIVERSIDE', event: 'INFO', issued, expires: issued + 12 * 3600, issuer: 'CIVPROT', kid, lang: 'en', edition: 1, demo: true, fastext: [300, 310, 320, 100] },
    body: { rows: [...rows, DEMO_LABEL] },
  };
}

export interface TestEdition {
  readonly edition: Edition;
  readonly signed: readonly SignedPage[];
  /** Signs with the right issuer name and key id but the wrong key: every page it signs is forged. */
  readonly forger: CryptoKey;
  readonly kid: string;
}

export async function testEdition(make: (kid: string) => readonly Page[]): Promise<TestEdition> {
  const issuer = await generateIssuerKeys();
  const forger = await generateIssuerKeys();
  const raw = await exportPublicRaw(issuer.publicKey);
  const kid = await keyId(raw);
  const key = await trustedKey({ issuer: 'CIVPROT', publicKey: toBase64Url(raw), demo: true });
  const signed = await Promise.all(make(kid).map((page) => signPage(page, issuer.privateKey)));
  const pages = new Map<number, EditionEntry>(
    signed.map((s) => [s.page.header.page, { number: s.page.header.page, title: s.page.header.title, bytes: encodeSignedPage(s).length, received: { kind: 'genuine', signed: s, key } }]),
  );
  const edition: Edition = { issued: TEST_ISSUED, pages, telegram: null, forgedTelegram: null, forgedPage: null, store: { keys: [key] }, keyWords: ['PYRGATE', 'OAKRIDGE', 'ELMWELL', 'HOLGATE'] };
  return { edition, signed, forger: forger.privateKey, kid };
}
