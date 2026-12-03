// Seal: sign, verify and publish pages. ECDSA P-256 with SHA-256 only.
import { toArrayBuffer } from '../bytes.ts';
import { decodeSignedPage, encodeSignedPage, signingBytes } from '../page/codec.ts';
import { MAX_PAGE_BYTES, validatePage } from '../page/model.ts';
import type { Page, SignedPage } from '../page/model.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { ECDSA_SIGN, SIGNATURE_BYTES, findKey } from './keys.ts';
import type { TrustStore, TrustedKey } from './keys.ts';

export type Verdict =
  | { readonly status: 'genuine'; readonly key: TrustedKey }
  | { readonly status: 'forged'; readonly reason: string }
  | { readonly status: 'unknown-issuer'; readonly kid: string };

export async function signBytes(bytes: Uint8Array, privateKey: CryptoKey): Promise<Uint8Array> {
  return new Uint8Array(await globalThis.crypto.subtle.sign(ECDSA_SIGN, privateKey, toArrayBuffer(bytes)));
}

export async function verifyBytes(bytes: Uint8Array, sig: Uint8Array, publicKey: CryptoKey): Promise<boolean> {
  if (sig.length !== SIGNATURE_BYTES) return false;
  try {
    return await globalThis.crypto.subtle.verify(ECDSA_SIGN, publicKey, toArrayBuffer(sig), toArrayBuffer(bytes));
  } catch {
    return false;
  }
}

export async function signPage(page: Page, privateKey: CryptoKey): Promise<SignedPage> {
  return { page, sig: await signBytes(signingBytes(page), privateKey) };
}

/** The seal check. A page is genuine only if its key is trusted, belongs to its issuer, and the signature matches. */
export async function verifyPage(signed: SignedPage, store: TrustStore): Promise<Verdict> {
  const { kid, issuer } = signed.page.header;
  const key = findKey(store, kid);
  if (!key) return { status: 'unknown-issuer', kid };
  if (key.issuer !== issuer) return { status: 'forged', reason: `key ${kid} belongs to ${key.issuer}, not ${issuer}` };
  const good = await verifyBytes(signingBytes(signed.page), signed.sig, key.key);
  return good ? { status: 'genuine', key } : { status: 'forged', reason: `seal does not match ${issuer}` };
}

export type PublishError =
  | { readonly kind: 'invalid'; readonly errors: readonly string[] }
  | { readonly kind: 'too-large'; readonly bytes: number };

/** Validate, sign and size-check a page. Pages over 2,048 bytes are refused. */
export async function publish(
  page: Page,
  privateKey: CryptoKey,
): Promise<Result<{ signed: SignedPage; bytes: Uint8Array }, PublishError>> {
  const errors = validatePage(page);
  if (errors.length > 0) return err({ kind: 'invalid', errors });
  const signed = await signPage(page, privateKey);
  const bytes = encodeSignedPage(signed);
  if (bytes.length > MAX_PAGE_BYTES) return err({ kind: 'too-large', bytes: bytes.length });
  return ok({ signed, bytes });
}

export type Received =
  | { readonly kind: 'genuine'; readonly signed: SignedPage; readonly key: TrustedKey }
  | { readonly kind: 'forged'; readonly signed: SignedPage; readonly reason: string }
  | { readonly kind: 'unknown-issuer'; readonly signed: SignedPage }
  | { readonly kind: 'invalid'; readonly reason: string };

/** Everything a receiver does with incoming bytes: decode, check the page rules, then the seal. */
export async function receivePage(bytes: Uint8Array, store: TrustStore): Promise<Received> {
  const decoded = decodeSignedPage(bytes);
  if (!decoded.ok) return { kind: 'invalid', reason: decoded.error };
  const errors = validatePage(decoded.value.page);
  if (errors.length > 0) return { kind: 'invalid', reason: errors.join('; ') };
  const verdict = await verifyPage(decoded.value, store);
  if (verdict.status === 'genuine') return { kind: 'genuine', signed: decoded.value, key: verdict.key };
  if (verdict.status === 'forged') return { kind: 'forged', signed: decoded.value, reason: verdict.reason };
  return { kind: 'unknown-issuer', signed: decoded.value };
}
