// Store-and-forward Mailbag: envelopes, hop and TTL rules, dedupe and merge, eviction.
// Spec: .kiro/specs/03-relay-protocol
import { freshness } from '../page/freshness.ts';
import { isEmergency } from '../page/model.ts';
import type { SignedPage } from '../page/model.ts';
import { verifyPage } from '../seal/sign.ts';
import type { TrustStore } from '../seal/keys.ts';

export const MAX_HOPS = 6;
export const MAX_VIA = 6;

export type SealStatus = 'genuine' | 'forged' | 'unknown-issuer';

/** A page in transit. The hop count and relay chain sit outside the signed body. */
export interface Envelope {
  readonly signed: SignedPage;
  readonly hops: number;
  readonly maxHops: number;
  /** Anonymous callsigns of the last relays, oldest first. */
  readonly via: readonly string[];
}

export type Mailbag = ReadonlyMap<string, Envelope>;

export const EMPTY_MAILBAG: Mailbag = new Map();

export function envelope(signed: SignedPage, maxHops = MAX_HOPS): Envelope {
  return { signed, hops: 0, maxHops: Math.min(maxHops, MAX_HOPS), via: [] };
}

/** One Mailbag slot per issuer and page number. */
export function pageKey(signed: SignedPage): string {
  return `${signed.page.header.issuer}:${signed.page.header.page}`;
}

export function hopLimit(env: Envelope): number {
  return Math.max(0, Math.min(env.maxHops, MAX_HOPS));
}

/** The relay rule: only genuine, fresh pages that still have hops left are passed on. */
export function relayRule(env: Envelope, seal: SealStatus, now: number): boolean {
  return seal === 'genuine' && env.hops < hopLimit(env) && freshness(env.signed.page.header, now) === 'fresh';
}

export async function canRelay(env: Envelope, store: TrustStore, now: number): Promise<boolean> {
  const verdict = await verifyPage(env.signed, store);
  return relayRule(env, verdict.status, now);
}

/** Pass an envelope on: one more hop, and this device's callsign added to the chain. Null if the rule forbids it. */
export function forward(env: Envelope, me: string, seal: SealStatus, now: number): Envelope | null {
  if (!relayRule(env, seal, now)) return null;
  return { ...env, hops: env.hops + 1, via: [...env.via, me].slice(-MAX_VIA) };
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
}

/**
 * A total order on envelopes for the same slot: newer edition, then later issue time, then the
 * larger signature as a tie-break, then the copy with fewer hops, then the smaller relay chain.
 * Merge keeps the maximum, so it is idempotent, commutative and associative.
 */
export function compareEnvelopes(a: Envelope, b: Envelope): number {
  const ha = a.signed.page.header;
  const hb = b.signed.page.header;
  return (
    ha.edition - hb.edition ||
    ha.issued - hb.issued ||
    compareBytes(a.signed.sig, b.signed.sig) ||
    b.hops - a.hops ||
    (a.via.join('>') < b.via.join('>') ? 1 : a.via.join('>') > b.via.join('>') ? -1 : 0)
  );
}

export function merge(mailbag: Mailbag, env: Envelope): Mailbag {
  const key = pageKey(env.signed);
  const current = mailbag.get(key);
  if (current && compareEnvelopes(current, env) >= 0) return mailbag;
  const next = new Map(mailbag);
  next.set(key, env);
  return next;
}

export function mergeAll(mailbag: Mailbag, envs: readonly Envelope[]): Mailbag {
  return envs.reduce(merge, mailbag);
}

/** Store an incoming envelope. Anything that failed the seal check is never stored. */
export function accept(mailbag: Mailbag, env: Envelope, seal: SealStatus): Mailbag {
  return seal === 'genuine' ? merge(mailbag, env) : mailbag;
}

function evictionRank(env: Envelope, now: number): number {
  const header = env.signed.page.header;
  if (freshness(header, now) === 'stale') return 0;
  return isEmergency(header.page) ? 2 : 1;
}

/** Shrink to `capacity` entries: stale pages go first, then the oldest non-emergency pages. */
export function evict(mailbag: Mailbag, capacity: number, now: number): Mailbag {
  if (mailbag.size <= capacity) return mailbag;
  const ranked = [...mailbag.entries()].sort(
    ([ka, a], [kb, b]) =>
      evictionRank(a, now) - evictionRank(b, now) ||
      a.signed.page.header.issued - b.signed.page.header.issued ||
      (ka < kb ? -1 : ka > kb ? 1 : 0),
  );
  const next = new Map(mailbag);
  for (const [key] of ranked.slice(0, mailbag.size - Math.max(0, capacity))) next.delete(key);
  return next;
}

export interface MailbagGroups {
  /**
   * Fresh sealed family pages, like FidoNet netmail. Without the key the device cannot tell which
   * family a sealed page is for, so every one is listed here and only the right key opens it.
   */
  readonly forYou: readonly Envelope[];
  /** Every other fresh page: this receiver's area first, then emergency pages, then by number. */
  readonly fresh: readonly Envelope[];
  /** Expired pages. They are kept until eviction but never offered in a swap. */
  readonly stale: readonly Envelope[];
}

/** Emergency pages first, then by page number. */
function byPriority(a: Envelope, b: Envelope): number {
  const pa = a.signed.page.header.page;
  const pb = b.signed.page.header.page;
  return Number(isEmergency(pb)) - Number(isEmergency(pa)) || pa - pb;
}

export function groups(mailbag: Mailbag, myArea: string, now: number): MailbagGroups {
  const all = [...mailbag.values()].sort(byPriority);
  const fresh = all.filter((env) => freshness(env.signed.page.header, now) === 'fresh');
  const sealed = (env: Envelope) => 'sealed' in env.signed.page.body;
  const mine = (env: Envelope) => Number(env.signed.page.header.area === myArea);
  return {
    forYou: fresh.filter(sealed),
    // Array sort is stable, so the priority order survives within each area group.
    fresh: fresh.filter((env) => !sealed(env)).sort((a, b) => mine(b) - mine(a)),
    stale: all.filter((env) => freshness(env.signed.page.header, now) === 'stale'),
  };
}

/** What to offer another device: every fresh page it lacks or holds an older copy of. Emergency pages first. */
export function offerFor(mine: Mailbag, theirs: Mailbag, now: number): Envelope[] {
  return [...mine.values()]
    .filter((env) => freshness(env.signed.page.header, now) === 'fresh' && env.hops < hopLimit(env))
    .filter((env) => {
      const other = theirs.get(pageKey(env.signed));
      return !other || compareEnvelopes(env, other) > 0;
    })
    .sort(byPriority);
}
