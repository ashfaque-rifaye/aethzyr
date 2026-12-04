// Mailbag bundle (spec 03, task 7): the pages one receiver sends another by sound, packed into one
// deflated blob that travels as carousel frames. Every page inside still carries its own seal and
// is checked on arrival; the bundle itself proves nothing. Each page keeps its hop count and relay
// chain, so the hop limit still holds after a swap.
// Before deflate: [magic 0x42][count 1] then, per page,
//   [hops 1][via length 1][via: callsigns joined by ","][page length 2][serialised signed page].
import { concat, fromUtf8, utf8 } from '../bytes.ts';
import { deflateRaw, inflateRaw } from '../compress.ts';
import { MAX_PAGE_BYTES } from '../page/model.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { MAX_HOPS, MAX_VIA } from './mailbag.ts';

export const BUNDLE_MAGIC = 0x42;
export const MAX_BUNDLE_PAGES = 255;
const CALLSIGN = /^[A-Z0-9-]{1,16}$/;
const LIMIT = 2 + MAX_BUNDLE_PAGES * (4 + 255 + MAX_PAGE_BYTES);

export interface BundleItem {
  /** The serialised signed page. */
  readonly page: Uint8Array;
  /** Hops so far, counting the one to the receiver. */
  readonly hops: number;
  /** Anonymous callsigns of the relays, oldest first. */
  readonly via: readonly string[];
}

export async function packBundle(items: readonly BundleItem[]): Promise<Uint8Array> {
  const list = items.slice(0, MAX_BUNDLE_PAGES);
  const parts: Uint8Array[] = [new Uint8Array([BUNDLE_MAGIC, list.length])];
  for (const item of list) {
    if (item.page.length > MAX_PAGE_BYTES) throw new Error(`a page of ${item.page.length} B is over the 2 KB page budget`);
    if (!Number.isInteger(item.hops) || item.hops < 0 || item.hops > MAX_HOPS) throw new Error(`hops must be 0–${MAX_HOPS}`);
    const via = item.via.slice(-MAX_VIA);
    if (!via.every((callsign) => CALLSIGN.test(callsign))) throw new Error('relay callsigns must be 1–16 of A–Z, 0–9 and -');
    const chain = utf8(via.join(','));
    parts.push(new Uint8Array([item.hops, chain.length]), chain, new Uint8Array([item.page.length >> 8, item.page.length & 255]), item.page);
  }
  return deflateRaw(concat(parts));
}

/** Unpack a received bundle, ready for the seal check on every page. Never throws. */
export async function unpackBundle(bytes: Uint8Array): Promise<Result<BundleItem[], string>> {
  const raw = await inflateRaw(bytes, LIMIT);
  if (!raw) return err('bundle is corrupt or too large');
  if (raw.length < 2 || raw[0] !== BUNDLE_MAGIC) return err('not a Mailbag bundle');
  const count = raw[1]!;
  const items: BundleItem[] = [];
  let at = 2;
  for (let i = 0; i < count; i++) {
    if (at + 2 > raw.length) return err(`bundle ends before page ${i + 1}`);
    const hops = raw[at]!;
    const chainLength = raw[at + 1]!;
    at += 2;
    if (hops > MAX_HOPS) return err(`page ${i + 1} claims ${hops} hops, over the limit of ${MAX_HOPS}`);
    if (at + chainLength + 2 > raw.length) return err(`page ${i + 1} has a bad relay chain`);
    const chain = fromUtf8(raw.slice(at, at + chainLength));
    at += chainLength;
    const via = chain ? chain.split(',').filter(Boolean) : [];
    if (chain === null || via.length > MAX_VIA || !via.every((callsign) => CALLSIGN.test(callsign))) return err(`page ${i + 1} has a bad relay chain`);
    const length = (raw[at]! << 8) | raw[at + 1]!;
    at += 2;
    if (length > MAX_PAGE_BYTES || at + length > raw.length) return err(`page ${i + 1} has a bad length`);
    items.push({ page: raw.slice(at, at + length), hops, via });
    at += length;
  }
  if (at !== raw.length) return err('bundle has extra bytes');
  return ok(items);
}
