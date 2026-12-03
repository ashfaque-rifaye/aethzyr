// Ghost Editor input: a bulletin text file with a short header between "---" lines.
//   page, title, area, issued and expires (ISO 8601 UTC) are required; issuer, edition and
//   headline are optional. "suggest: FIELD | text | S1, S2" lines add facts from a person or a
//   model; they pass through the same traceability gate as the extracted ones.
import { isPageNumber } from '../page/model.ts';
import { err, ok } from '../result.ts';
import type { Result } from '../result.ts';
import type { DraftMeta } from './compose.ts';

export interface SuggestedFact {
  readonly field: string;
  readonly text: string;
  readonly sourceIds: readonly string[];
}

export interface BulletinFile {
  readonly meta: Readonly<Record<string, string>>;
  readonly suggestions: readonly SuggestedFact[];
  readonly body: string;
}

export function parseBulletin(text: string): BulletinFile {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const end = lines[0]?.trim() === '---' ? lines.findIndex((line, i) => i > 0 && line.trim() === '---') : -1;
  if (end < 0) return { meta: {}, suggestions: [], body: lines.join('\n') };
  const meta: Record<string, string> = {};
  const suggestions: SuggestedFact[] = [];
  for (const line of lines.slice(1, end)) {
    const match = /^\s*([A-Za-z]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    if (key === 'suggest') {
      const [field = '', fact = '', ids = ''] = value.split('|').map((part) => part.trim());
      suggestions.push({ field: field.toUpperCase(), text: fact, sourceIds: ids.split(/[\s,]+/).filter(Boolean) });
    } else {
      meta[key] = value;
    }
  }
  return { meta, suggestions, body: lines.slice(end + 1).join('\n') };
}

const CODE = /^[A-Z0-9-]{2,16}$/;

/** The page header settings from a bulletin's header, checked. Times must be whole minutes apart. */
export function draftMeta(meta: Readonly<Record<string, string>>, keys: { readonly kid: string; readonly issuer: string; readonly demo: boolean }): Result<DraftMeta, string[]> {
  const errors: string[] = [];
  const page = Number(meta.page);
  if (!isPageNumber(page)) errors.push('page must be a number from 100 to 899');
  const title = meta.title ?? '';
  if (title.length < 1 || title.length > 24) errors.push('title must be 1–24 characters');
  const area = (meta.area ?? '').toUpperCase();
  if (!CODE.test(area)) errors.push('area must be 2–16 of A–Z, 0–9 and -');
  const issuer = (meta.issuer ?? keys.issuer).toUpperCase();
  if (!CODE.test(issuer)) errors.push('issuer must be 2–16 of A–Z, 0–9 and -');
  const issuedMs = Date.parse(meta.issued ?? '');
  const expiresMs = Date.parse(meta.expires ?? '');
  if (Number.isNaN(issuedMs)) errors.push('issued must be an ISO time, for example 2026-10-31T17:45Z');
  if (Number.isNaN(expiresMs)) errors.push('expires must be an ISO time, for example 2026-11-01T06:00Z');
  const issued = Math.floor(issuedMs / 1000);
  const expires = Math.floor(expiresMs / 1000);
  const minutes = (expires - issued) / 60;
  if (!Number.isNaN(issuedMs) && !Number.isNaN(expiresMs) && (!Number.isInteger(minutes) || minutes < 1 || minutes > 0xffff)) {
    errors.push('expires must be 1 minute to 45 days after issued, in whole minutes');
  }
  const edition = meta.edition === undefined ? 1 : Number(meta.edition);
  if (!Number.isInteger(edition) || edition < 1 || edition > 65535) errors.push('edition must be 1–65535');
  if (errors.length > 0) return err(errors);
  return ok({ page, title, area, issuer, kid: keys.kid, issued, expires, edition, demo: keys.demo, fastext: [300, 310, 320, 100] });
}
