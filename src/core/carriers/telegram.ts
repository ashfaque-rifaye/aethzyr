// Newsflash telegram: one ggwave frame of at most 140 bytes INCLUDING its 64-byte P-256 signature.
// Layout: [ver|flags 1][page 2][issued 4][valid-min 2][kid 4][event 1][reserved 1][areaLen 1][area][text][sig 64]
// Spec: .kiro/specs/02-carriers
import { concat, fromHex, toHex } from '../bytes.ts';
import { EVENTS, isPageNumber } from '../page/model.ts';
import type { EventCode } from '../page/model.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { findKey } from '../seal/keys.ts';
import type { TrustStore, TrustedKey } from '../seal/keys.ts';
import { signBytes, verifyBytes } from '../seal/sign.ts';

export const TELEGRAM_MAX_BYTES = 140;
export const TELEGRAM_SIG_BYTES = 64;
export const TELEGRAM_VERSION = 1;
const FIXED_HEADER = 15;
const HEADER_BYTES = FIXED_HEADER + 1;
/** Bytes left for the area and the text together. */
export const TELEGRAM_FREE_BYTES = TELEGRAM_MAX_BYTES - HEADER_BYTES - TELEGRAM_SIG_BYTES;

export interface Telegram {
  readonly page: number;
  /** Unix seconds. */
  readonly issued: number;
  /** Unix seconds; stored as whole minutes after `issued`. */
  readonly expires: number;
  /** Signing key id, 8 hex digits. */
  readonly kid: string;
  readonly event: EventCode;
  readonly area: string;
  /** Printable ASCII, telegram style: "FLOOD WARNING STOP MOVE UPHILL STOP SEE P310". */
  readonly text: string;
  readonly demo: boolean;
}

export type TelegramError =
  | { readonly kind: 'too-long'; readonly bytes: number; readonly excess: number }
  | { readonly kind: 'invalid'; readonly reason: string };

const AREA_RE = /^[A-Z0-9-]{2,16}$/;
const TEXT_RE = /^[\x20-\x7e]+$/;

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0));
}

/** The signed part of a telegram (everything except the signature). */
export function telegramBody(t: Telegram): Result<Uint8Array, TelegramError> {
  if (!isPageNumber(t.page)) return err({ kind: 'invalid', reason: 'page number must be 100–899' });
  const minutes = (t.expires - t.issued) / 60;
  if (!Number.isInteger(t.issued) || t.issued < 0 || t.issued > 0xffffffff) return err({ kind: 'invalid', reason: 'issued must be uint32 seconds' });
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 0xffff) {
    return err({ kind: 'invalid', reason: 'expires must be 1–65535 whole minutes after issued' });
  }
  const kid = fromHex(t.kid);
  if (!kid || kid.length !== 4) return err({ kind: 'invalid', reason: 'kid must be 8 hex digits' });
  const event = EVENTS.indexOf(t.event);
  if (event < 0) return err({ kind: 'invalid', reason: `unknown event ${t.event}` });
  if (!AREA_RE.test(t.area)) return err({ kind: 'invalid', reason: 'area must match [A-Z0-9-]{2,16}' });
  if (!TEXT_RE.test(t.text)) return err({ kind: 'invalid', reason: 'text must be 1 or more printable ASCII characters' });
  const total = HEADER_BYTES + t.area.length + t.text.length + TELEGRAM_SIG_BYTES;
  if (total > TELEGRAM_MAX_BYTES) return err({ kind: 'too-long', bytes: total, excess: total - TELEGRAM_MAX_BYTES });
  const head = new Uint8Array(HEADER_BYTES);
  const view = new DataView(head.buffer);
  head[0] = (TELEGRAM_VERSION << 4) | (t.demo ? 1 : 0);
  view.setUint16(1, t.page);
  view.setUint32(3, t.issued);
  view.setUint16(7, minutes);
  head.set(kid, 9);
  head[13] = event;
  head[14] = 0;
  head[15] = t.area.length;
  return ok(concat([head, ascii(t.area), ascii(t.text)]));
}

export async function packTelegram(t: Telegram, privateKey: CryptoKey): Promise<Result<Uint8Array, TelegramError>> {
  const body = telegramBody(t);
  if (!body.ok) return body;
  return ok(concat([body.value, await signBytes(body.value, privateKey)]));
}

export interface ParsedTelegram {
  readonly telegram: Telegram;
  readonly body: Uint8Array;
  readonly sig: Uint8Array;
}

/** Parse telegram bytes. Never throws. Does not check the signature. */
export function parseTelegram(bytes: Uint8Array): Result<ParsedTelegram, string> {
  if (bytes.length > TELEGRAM_MAX_BYTES) return err('longer than 140 bytes');
  if (bytes.length < HEADER_BYTES + 2 + 1 + TELEGRAM_SIG_BYTES) return err('too short to be a telegram');
  if (bytes[0]! >> 4 !== TELEGRAM_VERSION || (bytes[0]! & 0x0e) !== 0) return err('not a version 1 telegram');
  if (bytes[14] !== 0) return err('reserved byte must be zero');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const page = view.getUint16(1);
  const issued = view.getUint32(3);
  const minutes = view.getUint16(7);
  const event = EVENTS[bytes[13]!];
  const areaLength = bytes[15]!;
  const sigStart = bytes.length - TELEGRAM_SIG_BYTES;
  if (!event) return err('unknown event code');
  if (HEADER_BYTES + areaLength >= sigStart) return err('area runs into the signature');
  const area = String.fromCharCode(...bytes.subarray(HEADER_BYTES, HEADER_BYTES + areaLength));
  const text = String.fromCharCode(...bytes.subarray(HEADER_BYTES + areaLength, sigStart));
  const telegram: Telegram = {
    page,
    issued,
    expires: issued + minutes * 60,
    kid: toHex(bytes.subarray(9, 13)),
    event,
    area,
    text,
    demo: (bytes[0]! & 1) === 1,
  };
  const body = telegramBody(telegram);
  if (!body.ok) return err(body.error.kind === 'invalid' ? body.error.reason : 'too long');
  const sig = bytes.slice(sigStart);
  if (body.value.length !== sigStart || body.value.some((byte, i) => byte !== bytes[i])) return err('not in canonical form');
  return ok({ telegram, body: body.value, sig });
}

export type TelegramVerdict =
  | { readonly status: 'genuine'; readonly telegram: Telegram; readonly key: TrustedKey }
  /** `key` is the trusted key the telegram claimed to be signed with. */
  | { readonly status: 'forged'; readonly telegram: Telegram; readonly key: TrustedKey }
  | { readonly status: 'unknown-issuer'; readonly telegram: Telegram }
  | { readonly status: 'invalid'; readonly reason: string };

/** The seal check for a received telegram. */
export async function checkTelegram(bytes: Uint8Array, store: TrustStore): Promise<TelegramVerdict> {
  const parsed = parseTelegram(bytes);
  if (!parsed.ok) return { status: 'invalid', reason: parsed.error };
  const { telegram, body, sig } = parsed.value;
  const key = findKey(store, telegram.kid);
  if (!key) return { status: 'unknown-issuer', telegram };
  return (await verifyBytes(body, sig, key.key)) ? { status: 'genuine', telegram, key } : { status: 'forged', telegram, key };
}

/** True if a telegram with this area and text would fit in one 140-byte frame. */
export function fits(area: string, text: string): boolean {
  return area.length + text.length <= TELEGRAM_FREE_BYTES;
}
