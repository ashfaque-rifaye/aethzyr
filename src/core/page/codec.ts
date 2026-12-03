// Canonical JSON codec for signed pages. One accepted encoding per page; decode never throws.
import { equalBytes, fromBase64Url, fromUtf8, toBase64Url, utf8 } from '../bytes.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import { MAX_PAGE_BYTES } from './model.ts';
import type { EventCode, Lang, Page, PageBody, PageHeader, SealedBody, SignedPage } from './model.ts';

export const FORMAT_VERSION = 1;

function headerJson(h: PageHeader): Record<string, unknown> {
  const out: Record<string, unknown> = {
    page: h.page,
    title: h.title,
    area: h.area,
    event: h.event,
    issued: h.issued,
    expires: h.expires,
    issuer: h.issuer,
    kid: h.kid,
    lang: h.lang,
    edition: h.edition,
    demo: h.demo,
  };
  if (h.fastext !== undefined) out.fastext = [...h.fastext];
  return out;
}

function bodyJson(body: PageBody): Record<string, unknown> {
  if ('rows' in body) return { rows: [...body.rows] };
  const s = body.sealed;
  return { sealed: { alg: s.alg, iter: s.iter, salt: s.salt, iv: s.iv, ct: s.ct } };
}

/** The exact bytes the issuer signs: canonical JSON of the version, header and body. */
export function signingBytes(page: Page): Uint8Array {
  return utf8(JSON.stringify({ v: FORMAT_VERSION, header: headerJson(page.header), body: bodyJson(page.body) }));
}

/** Wire and file encoding: canonical JSON with the base64url signature last. */
export function encodeSignedPage(signed: SignedPage): Uint8Array {
  return utf8(
    JSON.stringify({
      v: FORMAT_VERSION,
      header: headerJson(signed.page.header),
      body: bodyJson(signed.page.body),
      sig: toBase64Url(signed.sig),
    }),
  );
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);

function parseHeader(raw: unknown): Result<PageHeader, string> {
  if (!isObject(raw)) return err('header must be an object');
  const { page, title, area, event, issued, expires, issuer, kid, lang, edition, demo, fastext } = raw;
  if (!isInt(page) || !isString(title) || !isString(area) || !isString(event)) return err('header fields have the wrong types');
  if (!isInt(issued) || !isInt(expires) || !isString(issuer) || !isString(kid) || !isString(lang)) {
    return err('header fields have the wrong types');
  }
  if (!isInt(edition) || typeof demo !== 'boolean') return err('header fields have the wrong types');
  const header: PageHeader = {
    page,
    title,
    area,
    event: event as EventCode,
    issued,
    expires,
    issuer,
    kid,
    lang: lang as Lang,
    edition,
    demo,
  };
  if (fastext === undefined) return ok(header);
  if (!Array.isArray(fastext) || fastext.length !== 4 || !fastext.every(isInt)) return err('fastext must be four integers');
  const [red, green, yellow, cyan] = fastext as [number, number, number, number];
  return ok({ ...header, fastext: [red, green, yellow, cyan] as const });
}

function parseBody(raw: unknown): Result<PageBody, string> {
  if (!isObject(raw)) return err('body must be an object');
  if (Array.isArray(raw.rows)) {
    if (!raw.rows.every(isString)) return err('rows must be strings');
    return ok({ rows: raw.rows as string[] });
  }
  const sealed = raw.sealed;
  if (!isObject(sealed)) return err('body must have rows or sealed');
  const { alg, iter, salt, iv, ct } = sealed;
  if (alg !== 'PBKDF2-SHA256/AES-GCM-256' || !isInt(iter) || !isString(salt) || !isString(iv) || !isString(ct)) {
    return err('sealed body fields have the wrong types');
  }
  const body: SealedBody = { alg, iter, salt, iv, ct };
  return ok({ sealed: body });
}

/**
 * Parse a signed page from its bytes. Never throws. Rejects anything over the 2 KB budget,
 * invalid UTF-8 or JSON, wrong field types, a signature that isn't 64 bytes of strict base64url,
 * and any input that is not byte-for-byte canonical.
 * It does not check page rules or the signature: use validatePage and verifyPage for that.
 */
export function decodeSignedPage(bytes: Uint8Array): Result<SignedPage, string> {
  if (bytes.length > MAX_PAGE_BYTES) return err(`page is ${bytes.length} bytes, over the ${MAX_PAGE_BYTES}-byte budget`);
  const text = fromUtf8(bytes);
  if (text === null) return err('not valid UTF-8');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return err('not valid JSON');
  }
  if (!isObject(raw)) return err('page must be a JSON object');
  if (raw.v !== FORMAT_VERSION) return err(`unsupported format version ${String(raw.v)}`);
  const header = parseHeader(raw.header);
  if (!header.ok) return header;
  const body = parseBody(raw.body);
  if (!body.ok) return body;
  if (!isString(raw.sig)) return err('signature missing');
  const sig = fromBase64Url(raw.sig);
  if (!sig || sig.length !== 64) return err('signature must be 64 bytes of base64url');
  const signed: SignedPage = { page: { header: header.value, body: body.value }, sig };
  if (!equalBytes(encodeSignedPage(signed), bytes)) return err('page is not in canonical form');
  return ok(signed);
}
