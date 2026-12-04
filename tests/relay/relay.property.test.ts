// Spec 03-relay-protocol: correctness properties, as fast-check property-based tests.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { toBase64Url } from '../../src/core/bytes.ts';
import { deflateRaw, inflateRawSync, storedDeflateRaw } from '../../src/core/compress.ts';
import { freshness } from '../../src/core/page/freshness.ts';
import type { Page, SignedPage } from '../../src/core/page/model.ts';
import {
  EMPTY_MAILBAG,
  MAX_HOPS,
  accept,
  canRelay,
  envelope,
  evict,
  forward,
  merge,
  mergeAll,
  pageKey,
} from '../../src/core/relay/mailbag.ts';
import type { Envelope, Mailbag } from '../../src/core/relay/mailbag.ts';
import { check, radiogramText } from '../../src/core/relay/radiogram.ts';
import { sealRows, unsealRows } from '../../src/core/seal/family.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, trustedKey } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';
import { signPage } from '../../src/core/seal/sign.ts';
import { plainText, rowArb, validPageArb } from '../support/arbitraries.ts';

const ISSUER = 'CIVPROT';
let issuerKey: CryptoKey;
let forgerKey: CryptoKey;
let kid: string;
let store: TrustStore;

beforeAll(async () => {
  const issuer = await generateIssuerKeys();
  const forger = await generateIssuerKeys();
  issuerKey = issuer.privateKey;
  forgerKey = forger.privateKey;
  const raw = await exportPublicRaw(issuer.publicKey);
  kid = await keyId(raw);
  store = { keys: [await trustedKey({ issuer: ISSUER, publicKey: toBase64Url(raw), demo: true })] };
});

function issued(page: Page): Page {
  return { ...page, header: { ...page.header, issuer: ISSUER, kid } };
}

/** Envelopes without real signatures, for the pure merge and eviction rules. */
const envelopeArb: fc.Arbitrary<Envelope> = fc
  .record({
    page: validPageArb,
    sig: fc.uint8Array({ minLength: 64, maxLength: 64 }),
    hops: fc.integer({ min: 0, max: MAX_HOPS }),
    via: fc.array(fc.constantFrom('LANTERN-3', 'MOTH-7', 'OWL-2', 'WREN-9'), { maxLength: 6 }),
  })
  .map(({ page, sig, hops, via }) => ({ signed: { page, sig } as SignedPage, hops, maxHops: MAX_HOPS, via }));

/** A small slot space, so editions of the same page collide often. */
const slotEnvelopeArb = fc
  .tuple(envelopeArb, fc.constantFrom(300, 310, 320), fc.constantFrom('CIVPROT', 'HARBOUR'))
  .map(([env, page, issuer]) => ({
    ...env,
    signed: { ...env.signed, page: { ...env.signed.page, header: { ...env.signed.page.header, page, issuer } } },
  }));

const sameBag = (a: Mailbag, b: Mailbag) => {
  expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
};

describe('03-relay-protocol', () => {
  it('03-relay-protocol, Property 1: a page that fails the seal check is never relayed or stored', async () => {
    await fc.assert(
      fc.asyncProperty(validPageArb, fc.integer({ min: 0, max: MAX_HOPS }), async (page, hops) => {
        const forged = await signPage(issued(page), forgerKey);
        const env = { ...envelope(forged), hops };
        const now = page.header.issued;
        expect(await canRelay(env, store, now)).toBe(false);
        expect(forward(env, 'OWL-2', 'forged', now)).toBeNull();
        expect(accept(EMPTY_MAILBAG, env, 'forged').size).toBe(0);
      }),
      { numRuns: 100 },
    );
  });

  it('03-relay-protocol, Property 2: hops never exceed maxHops (6), and relaying stops exactly there', async () => {
    await fc.assert(
      fc.asyncProperty(validPageArb, fc.integer({ min: 1, max: 12 }), async (page, maxHops) => {
        const signed = await signPage(issued(page), issuerKey);
        const now = page.header.issued;
        let env: Envelope | null = envelope(signed, maxHops);
        let relays = 0;
        while (env) {
          expect(env.hops).toBeLessThanOrEqual(Math.min(maxHops, MAX_HOPS));
          const next: Envelope | null = forward(env, `RELAY-${relays}`, 'genuine', now);
          if (!next) break;
          env = next;
          relays += 1;
        }
        expect(relays).toBe(Math.min(maxHops, MAX_HOPS));
        expect(await canRelay(env!, store, now)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('03-relay-protocol, Property 3: merge is idempotent', () => {
    fc.assert(
      fc.property(fc.array(slotEnvelopeArb, { maxLength: 8 }), slotEnvelopeArb, (envs, env) => {
        const once = merge(mergeAll(EMPTY_MAILBAG, envs), env);
        sameBag(merge(once, env), once);
      }),
      { numRuns: 500 },
    );
  });

  it('03-relay-protocol, Property 4: merge is commutative (arrival order does not matter)', () => {
    fc.assert(
      fc.property(fc.array(slotEnvelopeArb, { maxLength: 8 }), slotEnvelopeArb, slotEnvelopeArb, (envs, a, b) => {
        const base = mergeAll(EMPTY_MAILBAG, envs);
        sameBag(merge(merge(base, a), b), merge(merge(base, b), a));
      }),
      { numRuns: 500 },
    );
  });

  it('03-relay-protocol, Property 5: after merging editions in any order, the Mailbag holds the highest edition', () => {
    fc.assert(
      fc.property(fc.array(slotEnvelopeArb, { minLength: 1, maxLength: 10 }), fc.nat(), (envs, seed) => {
        const shuffled = [...envs].sort((x, y) => ((x.hops * 31 + seed) % 7) - ((y.hops * 31 + seed) % 7));
        const bag = mergeAll(EMPTY_MAILBAG, shuffled);
        for (const [key, kept] of bag) {
          const editions = envs.filter((e) => pageKey(e.signed) === key).map((e) => e.signed.page.header.edition);
          expect(kept.signed.page.header.edition).toBe(Math.max(...editions));
        }
        expect(bag.size).toBe(new Set(envs.map((e) => pageKey(e.signed))).size);
      }),
      { numRuns: 500 },
    );
  });

  it('03-relay-protocol, Property 6: open(seal(rows, key), key) returns the rows, and any other key fails', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(rowArb, { maxLength: 23 }),
        fc.stringMatching(/^[A-Z]{3,8}-[0-9]{4}$/),
        fc.stringMatching(/^[A-Z]{3,8}-[0-9]{4}$/),
        fc.integer({ min: 100, max: 899 }),
        async (rows, key, otherKey, page) => {
          fc.pre(key !== otherKey);
          const sealed = await sealRows(rows, key, { page, rounds: 1000 });
          expect(await unsealRows(sealed, key, page)).toEqual(rows);
          expect(await unsealRows(sealed, key.toLowerCase(), page)).toEqual(rows);
          expect(await unsealRows(sealed, otherKey, page)).toBeNull();
        },
      ),
      { numRuns: 60 },
    );
  });

  it('03-relay-protocol, Property 7: CHECK equals the number of whitespace-separated words', () => {
    fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[A-Z0-9]{1,8}$/), { maxLength: 25 }), fc.constantFrom(' ', '  ', '\t'), (words, sep) => {
        return check(words.join(sep)) === words.length && check(radiogramText(words.join(sep))) === words.length;
      }),
      { numRuns: 500 },
    );
  });

  it('03-relay-protocol, Property 8: no fresh emergency page is evicted while a stale page remains', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(envelopeArb, { selector: (e) => pageKey(e.signed), maxLength: 12 }),
        fc.nat(12),
        fc.integer({ min: 1_600_000_000, max: 2_100_000_000 }),
        (envs, capacity, now) => {
          const bag = mergeAll(EMPTY_MAILBAG, envs);
          const kept = evict(bag, capacity, now);
          expect(kept.size).toBe(Math.min(bag.size, capacity));
          const staleLeft = [...kept.values()].some((e) => freshness(e.signed.page.header, now) === 'stale');
          const evictedFreshEmergency = [...bag.entries()].some(
            ([key, e]) =>
              !kept.has(key) &&
              freshness(e.signed.page.header, now) === 'fresh' &&
              e.signed.page.header.page >= 300 &&
              e.signed.page.header.page <= 399,
          );
          expect(staleLeft && evictedFreshEmergency).toBe(false);
        },
      ),
      { numRuns: 500 },
    );
  });

  it('03-relay-protocol, Property 11 (added): merge is associative, so any meeting order gives the same Mailbag', () => {
    fc.assert(
      fc.property(
        fc.array(slotEnvelopeArb, { maxLength: 5 }),
        fc.array(slotEnvelopeArb, { maxLength: 5 }),
        fc.array(slotEnvelopeArb, { maxLength: 5 }),
        (a, b, c) => {
          const left = mergeAll(mergeAll(mergeAll(EMPTY_MAILBAG, a), b), c);
          const right = mergeAll(EMPTY_MAILBAG, [...a, ...mergeAll(mergeAll(EMPTY_MAILBAG, b), c).values()]);
          sameBag(left, right);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('03-relay-protocol, Property 12 (added): the pure-TS inflate fallback reads both the platform deflate and stored blocks', async () => {
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.uint8Array({ maxLength: 3000 }), plainText(2000).map((s) => new TextEncoder().encode(s))), async (bytes) => {
        expect(inflateRawSync(await deflateRaw(bytes))).toEqual(bytes);
        expect(inflateRawSync(storedDeflateRaw(bytes))).toEqual(bytes);
      }),
      { numRuns: 300 },
    );
  });
});
