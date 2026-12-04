// QR carrier: a whole signed page in one QR code, as a URL fragment (#p=...), so a phone's
// camera can open Ghost Signal while the data never reaches a server.
import { fromBase64Url, toBase64Url } from '../bytes.ts';
import { deflateRaw, inflateRaw } from '../compress.ts';
import { decodeSignedPage, encodeSignedPage } from '../page/codec.ts';
import { MAX_PAGE_BYTES } from '../page/model.ts';
import type { SignedPage } from '../page/model.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { MAX_HOPS } from '../relay/mailbag.ts';
import type { TrustStore } from '../seal/keys.ts';
import { receivePage } from '../seal/sign.ts';
import type { Received } from '../seal/sign.ts';

export const QR_FRAGMENT_KEY = 'p';

/** Byte-mode capacity of QR versions 1–40 at error-correction level M (ISO/IEC 18004). */
export const QR_BYTE_CAPACITY_M = [
  14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666, 711, 779, 857, 911,
  997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911, 1989, 2099, 2213, 2331,
] as const;

/** Smallest QR version (1–40) holding `bytes` in byte mode at level M, or null if none can. */
export function qrVersionFor(bytes: number): number | null {
  const index = QR_BYTE_CAPACITY_M.findIndex((capacity) => capacity >= bytes);
  return index < 0 ? null : index + 1;
}

/** A page link. A page passed on in a swap also carries its hop count (`&h=`), which sits outside the seal like the envelope's. */
export async function toQR(signed: SignedPage, origin: string, hops = 0): Promise<string> {
  const packed = await deflateRaw(encodeSignedPage(signed));
  return `${origin.replace(/\/+$/, '')}/#${QR_FRAGMENT_KEY}=${toBase64Url(packed)}${hops > 0 ? `&h=${hops}` : ''}`;
}

/** The hop count in a page link: 0 for a first-hand poster, at most MAX_HOPS. */
export function qrHops(text: string): number {
  const hash = text.indexOf('#');
  const hops = hash < 0 ? 0 : Number(new URLSearchParams(text.slice(hash + 1)).get('h') ?? 0);
  return Number.isInteger(hops) && hops > 0 ? Math.min(hops, MAX_HOPS) : 0;
}

/** The serialised page inside a scanned QR text or URL. Never throws. */
export async function qrBytes(text: string): Promise<Result<Uint8Array, string>> {
  const hash = text.indexOf('#');
  if (hash < 0) return err('no URL fragment');
  const params = new URLSearchParams(text.slice(hash + 1));
  const data = params.get(QR_FRAGMENT_KEY);
  if (!data) return err('no page in the fragment');
  const packed = fromBase64Url(data);
  if (!packed) return err('fragment is not base64url');
  const bytes = await inflateRaw(packed, MAX_PAGE_BYTES);
  if (!bytes) return err('page data is corrupt or over 2 KB');
  return ok(bytes);
}

/** Read a scanned QR text or URL back into a signed page. Never throws. Does not check the seal. */
export async function fromQR(text: string): Promise<Result<SignedPage, string>> {
  const bytes = await qrBytes(text);
  return bytes.ok ? decodeSignedPage(bytes.value) : bytes;
}

/** Everything a receiver does with a scanned QR: unpack, decode, check the page rules, then the seal. */
export async function receiveQR(text: string, store: TrustStore): Promise<Received> {
  const bytes = await qrBytes(text);
  return bytes.ok ? receivePage(bytes.value, store) : { kind: 'invalid', reason: bytes.error };
}

export function qrPayloadBytes(url: string): number {
  return new TextEncoder().encode(url).length;
}
