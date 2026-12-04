// Swap handshake (spec 03, task 7): each receiver lists the pages it holds in a few bytes, and the
// other sends back only the pages that are missing or newer. The list is small enough for one
// sound frame (up to 11 pages) or one QR code.
// Inventory bytes: [magic 0x49][version 1][count 1] then, per page, [kid 4][page 2][edition 2][issued 4].
import { fromBase64Url, fromHex, toBase64Url, toHex } from '../bytes.ts';
import { freshness } from '../page/freshness.ts';
import { isPageNumber } from '../page/model.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { compareEnvelopes, hopLimit } from './mailbag.ts';
import type { Envelope, Mailbag } from './mailbag.ts';

export const INVENTORY_MAGIC = 0x49;
export const INVENTORY_VERSION = 1;
const HEAD = 3;
const ITEM = 12;
/** Pages per inventory (the count is one byte). */
export const MAX_INVENTORY = 255;

export interface InventoryItem {
  /** Signing key id, 8 hex digits: it names the issuer without spelling it out. */
  readonly kid: string;
  readonly page: number;
  readonly edition: number;
  readonly issued: number;
}

export function inventoryOf(mailbag: Mailbag): InventoryItem[] {
  return [...mailbag.values()]
    .map((env) => {
      const h = env.signed.page.header;
      return { kid: h.kid, page: h.page, edition: h.edition, issued: h.issued };
    })
    .sort((a, b) => a.page - b.page || (a.kid < b.kid ? -1 : a.kid > b.kid ? 1 : 0))
    .slice(0, MAX_INVENTORY);
}

export function encodeInventory(items: readonly InventoryItem[]): Uint8Array {
  const list = items.slice(0, MAX_INVENTORY);
  const out = new Uint8Array(HEAD + ITEM * list.length);
  const view = new DataView(out.buffer);
  out[0] = INVENTORY_MAGIC;
  out[1] = INVENTORY_VERSION;
  out[2] = list.length;
  list.forEach((item, i) => {
    const at = HEAD + ITEM * i;
    out.set(fromHex(item.kid) ?? new Uint8Array(4), at);
    view.setUint16(at + 4, item.page);
    view.setUint16(at + 6, item.edition);
    view.setUint32(at + 8, item.issued);
  });
  return out;
}

export function isInventory(bytes: Uint8Array): boolean {
  return bytes.length >= HEAD && bytes[0] === INVENTORY_MAGIC;
}

/** Read an inventory. Never throws. */
export function decodeInventory(bytes: Uint8Array): Result<InventoryItem[], string> {
  if (!isInventory(bytes)) return err('not a page list');
  if (bytes[1] !== INVENTORY_VERSION) return err(`unknown page-list version ${bytes[1]}`);
  const count = bytes[2]!;
  if (bytes.length !== HEAD + ITEM * count) return err(`page list should be ${HEAD + ITEM * count} bytes, got ${bytes.length}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const items: InventoryItem[] = [];
  for (let i = 0; i < count; i++) {
    const at = HEAD + ITEM * i;
    const item = { kid: toHex(bytes.subarray(at, at + 4)), page: view.getUint16(at + 4), edition: view.getUint16(at + 6), issued: view.getUint32(at + 8) };
    if (!isPageNumber(item.page)) return err(`page ${item.page} is out of range`);
    items.push(item);
  }
  return ok(items);
}

/** Pages that fit one 140-byte sound frame. */
export const INVENTORY_PER_FRAME = 11;
/** ggwave is unreliable for frames under 16 bytes. */
const MIN_SOUND_FRAME = 16;

/** The page list as one sound frame, padded to 16 bytes (an empty list is only 3). Null if it needs carousel frames. */
export function inventoryFrame(items: readonly InventoryItem[]): Uint8Array | null {
  if (items.length > INVENTORY_PER_FRAME) return null;
  const bytes = encodeInventory(items);
  if (bytes.length >= MIN_SOUND_FRAME) return bytes;
  const padded = new Uint8Array(MIN_SOUND_FRAME);
  padded.set(bytes);
  return padded;
}

/** Read a page list from a sound frame or carousel payload, ignoring any padding after it. */
export function readInventoryFrame(bytes: Uint8Array): Result<InventoryItem[], string> {
  if (!isInventory(bytes)) return err('not a page list');
  return decodeInventory(bytes.subarray(0, HEAD + ITEM * bytes[2]!));
}

export const INVENTORY_FRAGMENT_KEY = 'inv';

/** The page list as a link (`#inv=…`) for a QR code. Like a page link, the fragment never reaches a server. */
export function inventoryLink(items: readonly InventoryItem[], origin: string): string {
  return `${origin.replace(/\/+$/, '')}/#${INVENTORY_FRAGMENT_KEY}=${toBase64Url(encodeInventory(items))}`;
}

/** Read a page list from a scanned link or text. Never throws. */
export function readInventoryLink(text: string): Result<InventoryItem[], string> {
  const hash = text.indexOf('#');
  const data = hash < 0 ? null : new URLSearchParams(text.slice(hash + 1)).get(INVENTORY_FRAGMENT_KEY);
  if (!data) return err('no page list in the link');
  const bytes = fromBase64Url(data);
  return bytes ? decodeInventory(bytes) : err('page list is not base64url');
}

/** -1, 0 or 1: is `env` older than, the same as, or newer than the copy the other device listed? */
function versus(env: Envelope, item: InventoryItem): number {
  const h = env.signed.page.header;
  return Math.sign(h.edition - item.edition || h.issued - item.issued);
}

/**
 * What to send a device that listed `theirs`: every fresh page with hops left that it lacks, or
 * holds an older copy of. Nothing it already has at the same or a newer version is sent.
 * Emergency pages first, then by page number.
 */
export function wanted(mine: Mailbag, theirs: readonly InventoryItem[], now: number): Envelope[] {
  return [...mine.values()]
    .filter((env) => freshness(env.signed.page.header, now) === 'fresh' && env.hops < hopLimit(env))
    .filter((env) => {
      const h = env.signed.page.header;
      const copies = theirs.filter((item) => item.kid === h.kid && item.page === h.page);
      return copies.every((item) => versus(env, item) > 0);
    })
    .sort((a, b) => compareForSending(a, b));
}

function compareForSending(a: Envelope, b: Envelope): number {
  const pa = a.signed.page.header.page;
  const pb = b.signed.page.header.page;
  const ea = pa >= 300 && pa <= 399 ? 0 : 1;
  const eb = pb >= 300 && pb <= 399 ? 0 : 1;
  return ea - eb || pa - pb || -compareEnvelopes(a, b);
}
