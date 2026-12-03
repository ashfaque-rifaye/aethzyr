// Issuer keys: ECDSA P-256 only (WebCrypto), key ids, trust store and human-readable key words.
import { fromBase64Url, toArrayBuffer, toHex } from '../bytes.ts';

export const ECDSA_KEY = { name: 'ECDSA', namedCurve: 'P-256' } as const;
export const ECDSA_SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;
export const SIGNATURE_BYTES = 64;

export interface TrustedKey {
  readonly kid: string;
  readonly issuer: string;
  /** Demo keys sign fiction only: anything they sign is shown as DEMO, never as a real alert. */
  readonly demo: boolean;
  readonly raw: Uint8Array;
  readonly key: CryptoKey;
}

export interface TrustStore {
  readonly keys: readonly TrustedKey[];
}

export interface TrustEntry {
  readonly issuer: string;
  /** Uncompressed P-256 public key (65 bytes), base64url. */
  readonly publicKey: string;
  readonly demo: boolean;
}

function subtle(): SubtleCrypto {
  return globalThis.crypto.subtle;
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await subtle().digest('SHA-256', toArrayBuffer(bytes)));
}

/** Key id: the first 4 bytes of SHA-256 of the raw public key, as 8 hex digits. */
export async function keyId(raw: Uint8Array): Promise<string> {
  return toHex((await sha256(raw)).subarray(0, 4));
}

export async function generateIssuerKeys(): Promise<CryptoKeyPair> {
  return (await subtle().generateKey(ECDSA_KEY, true, ['sign', 'verify'])) as CryptoKeyPair;
}

export async function importPublicKey(raw: Uint8Array): Promise<CryptoKey> {
  return subtle().importKey('raw', toArrayBuffer(raw), ECDSA_KEY, true, ['verify']);
}

export async function importPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return subtle().importKey('jwk', jwk, ECDSA_KEY, false, ['sign']);
}

export async function exportPublicRaw(key: CryptoKey): Promise<Uint8Array> {
  return new Uint8Array(await subtle().exportKey('raw', key));
}

export async function trustedKey(entry: TrustEntry): Promise<TrustedKey> {
  const raw = fromBase64Url(entry.publicKey);
  if (!raw || raw.length !== 65) throw new Error(`Public key for ${entry.issuer} must be 65 bytes of base64url`);
  return { kid: await keyId(raw), issuer: entry.issuer, demo: entry.demo, raw, key: await importPublicKey(raw) };
}

export async function buildTrustStore(entries: readonly TrustEntry[]): Promise<TrustStore> {
  return { keys: await Promise.all(entries.map(trustedKey)) };
}

export function findKey(store: TrustStore, kid: string): TrustedKey | undefined {
  return store.keys.find((key) => key.kid === kid);
}

// 16 × 16 syllables give 256 place-like words. Original list, not a published word list.
const STARTS = ['ash', 'bel', 'cor', 'dun', 'elm', 'fen', 'gar', 'hol', 'ivy', 'jun', 'kel', 'lun', 'mor', 'nor', 'oak', 'pyr'];
const ENDS = ['bay', 'crest', 'dale', 'ford', 'gate', 'haven', 'hill', 'lake', 'moor', 'port', 'ridge', 'stone', 'vale', 'well', 'wick', 'wood'];

export function byteWord(byte: number): string {
  return `${STARTS[(byte >> 4) & 15]}${ENDS[byte & 15]}`.toUpperCase();
}

/** Four words people can read aloud to compare a key with the printed area card. */
export async function keyWords(raw: Uint8Array): Promise<[string, string, string, string]> {
  const digest = await sha256(raw);
  return [byteWord(digest[4]!), byteWord(digest[5]!), byteWord(digest[6]!), byteWord(digest[7]!)];
}
