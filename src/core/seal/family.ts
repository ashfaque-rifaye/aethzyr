// Family-sealed pages: a passphrase is stretched with PBKDF2-SHA256 into an AES-GCM-256 key.
// The routing header stays readable; only the rows are encrypted. Keys never leave the device.
import { fromBase64Url, fromUtf8, toArrayBuffer, toBase64Url, utf8 } from '../bytes.ts';
import { deflateRaw, inflateRaw } from '../compress.ts';
import type { SealedBody } from '../page/model.ts';

export const SEAL_ALG = 'PBKDF2-SHA256/AES-GCM-256' as const;
export const DEFAULT_ROUNDS = 100_000;

/** Family passphrases such as "RAVEN-0417" are case- and spacing-insensitive. */
export function normalisePassphrase(passphrase: string): string {
  return passphrase.normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase();
}

function additionalData(page: number): ArrayBuffer {
  return toArrayBuffer(utf8(`ghost-signal/sealed/v1/P${page}`));
}

export async function deriveFamilyKey(passphrase: string, salt: Uint8Array, rounds: number): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const base = await subtle.importKey('raw', toArrayBuffer(utf8(normalisePassphrase(passphrase))), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: toArrayBuffer(salt), iterations: rounds },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface SealOptions {
  readonly page: number;
  readonly rounds?: number;
  readonly salt?: Uint8Array;
  readonly iv?: Uint8Array;
}

/** Encrypt page rows to a family passphrase. The rows are compressed first to fit the 2 KB budget. */
export async function sealRows(rows: readonly string[], passphrase: string, options: SealOptions): Promise<SealedBody> {
  const rounds = options.rounds ?? DEFAULT_ROUNDS;
  const salt = options.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = options.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveFamilyKey(passphrase, salt, rounds);
  const plain = await deflateRaw(utf8(JSON.stringify(rows)));
  const ct = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: additionalData(options.page) },
    key,
    toArrayBuffer(plain),
  );
  return { alg: SEAL_ALG, iter: rounds, salt: toBase64Url(salt), iv: toBase64Url(iv), ct: toBase64Url(new Uint8Array(ct)) };
}

/** Decrypt a sealed body. Returns null for a wrong passphrase, tampering, or malformed data. */
export async function unsealRows(sealed: SealedBody, passphrase: string, page: number): Promise<string[] | null> {
  const salt = fromBase64Url(sealed.salt);
  const iv = fromBase64Url(sealed.iv);
  const ct = fromBase64Url(sealed.ct);
  if (sealed.alg !== SEAL_ALG || !salt || salt.length !== 16 || !iv || iv.length !== 12 || !ct) return null;
  try {
    const key = await deriveFamilyKey(passphrase, salt, sealed.iter);
    const plain = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: additionalData(page) },
      key,
      toArrayBuffer(ct),
    );
    const inflated = await inflateRaw(new Uint8Array(plain));
    const text = inflated ? fromUtf8(inflated) : null;
    if (text === null) return null;
    const rows: unknown = JSON.parse(text);
    return Array.isArray(rows) && rows.every((row) => typeof row === 'string') ? rows : null;
  } catch {
    return null;
  }
}

/** The number-group view: ciphertext shown as base-10 groups of five digits. */
export function numberGroups(sealed: SealedBody): string[] {
  const bytes = fromBase64Url(sealed.ct) ?? new Uint8Array();
  const digits = Array.from(bytes, (byte) => byte.toString().padStart(3, '0')).join('');
  return digits.match(/.{1,5}/g) ?? [];
}
