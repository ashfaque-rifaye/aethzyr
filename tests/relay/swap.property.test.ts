// Spec 03-relay-protocol, Properties 9 and 10: the Mailbag swap handshake and its codecs.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { toBase64Url } from '../../src/core/bytes.ts';
import { Reassembler, toFrames } from '../../src/core/carriers/sound/frames.ts';
import { encodeSignedPage } from '../../src/core/page/codec.ts';
import { freshness } from '../../src/core/page/freshness.ts';
import { DEMO_LABEL } from '../../src/core/page/model.ts';
import type { Page, SignedPage } from '../../src/core/page/model.ts';
import { packBundle, unpackBundle } from '../../src/core/relay/bundle.ts';
import { decodeInventory, encodeInventory, inventoryFrame, inventoryLink, inventoryOf, readInventoryFrame, readInventoryLink, wanted } from '../../src/core/relay/inventory.ts';
import type { InventoryItem } from '../../src/core/relay/inventory.ts';
import { qrHops } from '../../src/core/carriers/qr.ts';
import { EMPTY_MAILBAG, MAX_HOPS, envelope, forward, hopLimit, mergeAll } from '../../src/core/relay/mailbag.ts';
import type { Envelope, Mailbag } from '../../src/core/relay/mailbag.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';
import { receivePage, signPage } from '../../src/core/seal/sign.ts';

const NOW = 1_793_457_000;
const ISSUERS = [
  { issuer: 'CIVPROT', kid: '6e971fb8' },
  { issuer: 'HARBOUR', kid: '0badc0de' },
] as const;

/** Envelopes in a small slot space (2 issuers × 4 pages × 3 editions), fresh or stale, with hops left or not. */
const envArb: fc.Arbitrary<Envelope> = fc
  .record({
    who: fc.constantFrom(...ISSUERS),
    page: fc.constantFrom(100, 300, 310, 712),
    edition: fc.integer({ min: 1, max: 3 }),
    issued: fc.constantFrom(NOW - 7200, NOW - 3600, NOW - 60),
    life: fc.constantFrom(30, 3600, 86_400),
    hops: fc.integer({ min: 0, max: MAX_HOPS }),
    sig: fc.uint8Array({ minLength: 64, maxLength: 64 }),
  })
  .map(({ who, page, edition, issued, life, hops, sig }) => {
    const header = { page, title: `P${page}`, area: 'RIVERSIDE', event: 'INFO' as const, issued, expires: issued + life, issuer: who.issuer, kid: who.kid, lang: 'en' as const, edition, demo: true };
    return { signed: { page: { header, body: { rows: [DEMO_LABEL] } }, sig }, hops, maxHops: MAX_HOPS, via: [] };
  });
const mailbagArb: fc.Arbitrary<Mailbag> = fc.array(envArb, { maxLength: 14 }).map((envs) => mergeAll(EMPTY_MAILBAG, envs));

const version = (env: Envelope): [number, number] => [env.signed.page.header.edition, env.signed.page.header.issued];
const atLeast = (a: [number, number], b: [number, number]) => a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1]);
const sameSlot = (a: Envelope, b: Envelope) => a.signed.page.header.kid === b.signed.page.header.kid && a.signed.page.header.page === b.signed.page.header.page;

describe('03-relay-protocol · swap', () => {
  it('03-relay-protocol, Property 9: a swap sends only what is missing, and afterwards nothing fresh is missing', () => {
    fc.assert(
      fc.property(mailbagArb, mailbagArb, (a, b) => {
        const offer = wanted(a, inventoryOf(b), NOW);
        const theirs = [...b.values()];
        // Only what is missing or newer: B never already holds an offered page at the same or a newer version.
        for (const env of offer) expect(theirs.some((t) => sameSlot(t, env) && atLeast(version(t), version(env)))).toBe(false);
        // Nothing stale and nothing out of hops is ever offered.
        for (const env of offer) expect(freshness(env.signed.page.header, NOW) === 'fresh' && env.hops < hopLimit(env)).toBe(true);
        // Complete: after merging the offer, B holds every fresh, relayable page of A at the same or a newer version.
        const after = [...mergeAll(b, offer).values()];
        for (const env of a.values()) {
          if (freshness(env.signed.page.header, NOW) !== 'fresh' || env.hops >= hopLimit(env)) continue;
          expect(after.some((t) => sameSlot(t, env) && atLeast(version(t), version(env)))).toBe(true);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('03-relay-protocol, Property 10: the page list and the sound bundle round-trip, and other bytes are refused without throwing', async () => {
    const item: fc.Arbitrary<InventoryItem> = fc.record({
      kid: fc.stringMatching(/^[0-9a-f]{8}$/),
      page: fc.integer({ min: 100, max: 899 }),
      edition: fc.integer({ min: 0, max: 65535 }),
      issued: fc.integer({ min: 0, max: 0xffffffff }),
    });
    fc.assert(
      fc.property(fc.array(item, { maxLength: 40 }), fc.uint8Array({ maxLength: 200 }), (items, junk) => {
        expect(decodeInventory(encodeInventory(items))).toEqual({ ok: true, value: items });
        expect(readInventoryLink(inventoryLink(items, 'https://ghost-signal.example/'))).toEqual({ ok: true, value: items });
        expect(() => decodeInventory(junk)).not.toThrow();
      }),
      { numRuns: 500 },
    );
    const bundleItem = fc.record({
      page: fc.uint8Array({ maxLength: 2048 }),
      hops: fc.integer({ min: 0, max: MAX_HOPS }),
      via: fc.array(fc.stringMatching(/^[A-Z0-9-]{1,16}$/), { maxLength: 6 }),
    });
    await fc.assert(
      fc.asyncProperty(fc.array(bundleItem, { maxLength: 6 }), fc.uint8Array({ maxLength: 300 }), async (items, junk) => {
        expect(await unpackBundle(await packBundle(items))).toEqual({ ok: true, value: items });
        const result = await unpackBundle(junk);
        expect(typeof result.ok).toBe('boolean');
      }),
      { numRuns: 200 },
    );
    // Sound frames: up to 11 pages in one frame, never under ggwave's 16-byte floor, padding ignored.
    fc.assert(
      fc.property(fc.array(item, { maxLength: 11 }), (items) => {
        const frame = inventoryFrame(items)!;
        expect(frame.length).toBeGreaterThanOrEqual(16);
        expect(frame.length).toBeLessThanOrEqual(140);
        expect(readInventoryFrame(frame)).toEqual({ ok: true, value: items });
      }),
      { numRuns: 300 },
    );
    expect(inventoryFrame(fc.sample(item, { numRuns: 12, seed: 7 }))).toBeNull();
    // A page link keeps its hop count, which a scanner reads back (0 for a first-hand poster).
    expect(qrHops('https://x/#p=abc&h=3')).toBe(3);
    expect(qrHops('https://x/#p=abc')).toBe(0);
    expect(qrHops('https://x/#p=abc&h=99')).toBe(MAX_HOPS);
  });
});

describe('Mailbag swap by sound, end to end', () => {
  let store: TrustStore;
  let issuerKey: CryptoKey;
  let kid: string;
  beforeAll(async () => {
    const keys = await generateIssuerKeys();
    issuerKey = keys.privateKey;
    const raw = await exportPublicRaw(keys.publicKey);
    kid = await keyId(raw);
    store = { keys: [await trustedKey({ issuer: 'CIVPROT', publicKey: toBase64Url(raw), demo: true })] };
  });

  it('the pages B is missing go over shuffled, repeated carousel frames and arrive genuine; a forged page is refused', async () => {
    const pages = [0, 1, 2, 3, 4].map(
      (i): Page => ({
        header: { page: 300 + i, title: `Alert ${i}`, area: 'RIVERSIDE', event: 'FLW', issued: NOW - 60, expires: NOW + 3600, issuer: 'CIVPROT', kid, lang: 'en', edition: 1, demo: true },
        body: { rows: [`^w P${300 + i} ^yCIVPROT`, '^R^k FLOOD WARNING', '^w Move uphill now.', DEMO_LABEL] },
      }),
    );
    const signed: SignedPage[] = await Promise.all(pages.map((p) => signPage(p, issuerKey)));
    const a = mergeAll(EMPTY_MAILBAG, signed.map((s) => envelope(s)));
    const b = mergeAll(EMPTY_MAILBAG, signed.slice(0, 2).map((s) => envelope(s)));
    const offer = wanted(a, decodeInventory(encodeInventory(inventoryOf(b))).ok ? inventoryOf(b) : [], NOW);
    expect(offer.map((e) => e.signed.page.header.page)).toEqual([302, 303, 304]);

    const forger = (await generateIssuerKeys()).privateKey;
    const forged = await signPage({ ...pages[0]!, header: { ...pages[0]!.header, page: 399 } }, forger);
    const sent = offer.map((e) => forward(e, 'LANTERN-3', 'genuine', NOW)!);
    const bundle = await packBundle([...sent.map((e) => ({ page: encodeSignedPage(e.signed), hops: e.hops, via: e.via })), { page: encodeSignedPage(forged), hops: 1, via: ['MOTH-7'] }]);
    const frames = toFrames(bundle, 0x2a2a);
    const heard = [...frames, ...frames.slice(0, 2)].reverse();
    const reassembler = new Reassembler();
    let done: Uint8Array | null = null;
    for (const frame of heard) done = reassembler.add(frame).done ?? done;
    expect(done).not.toBeNull();
    const unpacked = await unpackBundle(done!);
    expect(unpacked.ok).toBe(true);
    const items = unpacked.ok ? unpacked.value : [];
    expect(items.map((i) => [i.hops, i.via.join()])).toEqual([
      [1, 'LANTERN-3'],
      [1, 'LANTERN-3'],
      [1, 'LANTERN-3'],
      [1, 'MOTH-7'],
    ]);
    const received = await Promise.all(items.map((item) => receivePage(item.page, store)));
    expect(received.map((r) => r.kind)).toEqual(['genuine', 'genuine', 'genuine', 'forged']);
    const after = mergeAll(b, received.flatMap((r, i) => (r.kind === 'genuine' ? [{ ...envelope(r.signed), hops: items[i]!.hops, via: items[i]!.via }] : [])));
    expect(wanted(a, inventoryOf(after), NOW)).toEqual([]);
    expect(after.size).toBe(5);
  });
});
