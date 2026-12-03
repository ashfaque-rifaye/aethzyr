// The Ghost Editor pipeline (spec 05, Requirement 1): split → extract → validate → compose →
// telegram → checks. Pure and deterministic: the same bulletin always gives the same draft.
// A draft is never signed here. scripts/sign-pages.ts signs it only after a person approves it.
import { fits, TELEGRAM_FREE_BYTES, TELEGRAM_MAX_BYTES } from '../carriers/telegram.ts';
import { encodeSignedPage } from '../page/codec.ts';
import { MAX_PAGE_BYTES, validatePage } from '../page/model.ts';
import type { EventCode, Page } from '../page/model.ts';
import type { SuggestedFact } from './bulletin.ts';
import { composePage, compressTelegram, hhmmUtc } from './compose.ts';
import type { DraftMeta } from './compose.ts';
import { extract } from './extract.ts';
import { splitSentences } from './split.ts';
import type { Sentence } from './split.ts';
import { validateFacts } from './validate.ts';
import type { Fact, Field, Rejection } from './validate.ts';

export interface Check {
  readonly id: 'traced' | 'essentials' | 'fits' | 'budget' | 'telegram' | 'valid-to' | 'plain' | 'translations';
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
  /** A failed blocking check stops the draft from being approved or signed. */
  readonly blocking: boolean;
}

export interface Draft {
  readonly sentences: readonly Sentence[];
  /** Facts that passed the traceability gate. */
  readonly facts: readonly Fact[];
  readonly rejected: readonly Rejection[];
  /** Accepted facts left off the page for lack of room. */
  readonly dropped: readonly Fact[];
  readonly event: EventCode;
  readonly headline: string;
  readonly page: Page;
  readonly telegram: { readonly text: string; readonly bytes: number; readonly facts: readonly string[] };
  readonly checks: readonly Check[];
  readonly signable: boolean;
}

/** Bytes of a signed telegram: the 16-byte header and 64-byte signature, plus area and text. */
export function telegramBytes(area: string, text: string): number {
  return TELEGRAM_MAX_BYTES - TELEGRAM_FREE_BYTES + area.length + text.length;
}

function words(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

export function draftFromBulletin(body: string, meta: DraftMeta, suggestions: readonly SuggestedFact[] = [], headline?: string): Draft {
  const sentences = splitSentences(body);
  const extraction = extract(sentences);
  const suggested: Fact[] = suggestions.map((s, i) => ({ id: `F${extraction.facts.length + i + 1}`, field: s.field as Field, text: s.text, sourceIds: s.sourceIds }));
  const { accepted, rejected } = validateFacts([...extraction.facts, ...suggested], sentences);
  const title = headline?.trim() || extraction.headline;
  const composed = composePage(accepted, title, extraction.event, meta);
  const telegram = compressTelegram(accepted, title, meta.area, meta.page);
  const bytes = telegramBytes(meta.area, telegram.text);
  const pageErrors = validatePage(composed.page);
  const lostFacts = composed.dropped.filter((f) => f.field !== 'NOTE');
  const lostNotes = composed.dropped.length - lostFacts.length;
  const size = encodeSignedPage({ page: composed.page, sig: new Uint8Array(64) }).length;
  const validTo = accepted.find((f) => f.field === 'VALID TO');
  const expiry = hhmmUtc(meta.expires);
  const has = (field: Field) => accepted.some((f) => f.field === field);
  const wordy = accepted.filter((f) => words(f.text).length > 20 || words(f.text).some((w) => w.replace(/[^A-Za-z]/g, '').length > 14));

  const checks: Check[] = [
    {
      id: 'traced',
      label: 'Facts traced',
      ok: rejected.length === 0,
      detail: rejected.length === 0 ? `${accepted.length} of ${accepted.length} facts cite the sentences they came from` : `${rejected.length} of ${accepted.length + rejected.length} facts rejected: signing is blocked`,
      blocking: true,
    },
    {
      id: 'essentials',
      label: 'What and do-this',
      ok: has('WHAT') && has('DO THIS'),
      detail: has('WHAT') && has('DO THIS') ? 'Says what is happening and what to do' : `No ${has('WHAT') ? 'DO THIS' : 'WHAT'} sentence in the bulletin`,
      blocking: true,
    },
    {
      id: 'fits',
      label: 'Fits 40 × 24',
      ok: pageErrors.length === 0 && lostFacts.length === 0,
      detail: pageErrors[0] ?? (lostFacts.length > 0 ? `${lostFacts.length} fact(s) do not fit on the page` : lostNotes > 0 ? `Fits, with ${lostNotes} note(s) left off for space` : 'Every fact fits on the page'),
      blocking: true,
    },
    { id: 'budget', label: 'Page ≤ 2 KB', ok: size <= MAX_PAGE_BYTES, detail: `${size} B of ${MAX_PAGE_BYTES} B when signed`, blocking: true },
    { id: 'telegram', label: 'Telegram ≤ 140 B', ok: fits(meta.area, telegram.text), detail: `${bytes} B of ${TELEGRAM_MAX_BYTES} B with its signature`, blocking: true },
    {
      id: 'valid-to',
      label: 'Valid-to matches',
      ok: !!validTo && validTo.text.includes(expiry),
      detail: !validTo ? 'No sentence says how long this is valid' : validTo.text.includes(expiry) ? `The bulletin and the page header both say ${expiry}` : `The bulletin says "${validTo.text}", the header says ${expiry}`,
      blocking: true,
    },
    { id: 'plain', label: 'Plain language', ok: wordy.length === 0, detail: wordy.length === 0 ? 'Every fact is 20 words or fewer' : `${wordy.length} fact(s) are long or use long words`, blocking: false },
    { id: 'translations', label: 'Translations reviewed', ok: false, detail: 'None drafted: the offline editor writes English only', blocking: false },
  ];
  return {
    sentences,
    facts: accepted,
    rejected,
    dropped: composed.dropped,
    event: extraction.event,
    headline: title,
    page: composed.page,
    telegram: { text: telegram.text, bytes, facts: telegram.used },
    checks,
    signable: checks.every((c) => c.ok || !c.blocking),
  };
}
