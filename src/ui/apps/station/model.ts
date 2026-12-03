// The Station (spec 05, task 6): reads the Ghost Editor's drafts from public/editor/drafts.json.
// The file comes over the network, so every record is checked before it is shown. The Station
// never imports src/core/editor: the editor runs at build time and stays out of the browser.
import type { Page } from '../../../core/page/model.ts';

export interface StationSentence {
  readonly id: string;
  readonly text: string;
}
export interface StationFact {
  readonly id: string;
  readonly field: string;
  readonly text: string;
  readonly sourceIds: readonly string[];
}
export interface StationCheck {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
  readonly blocking: boolean;
}
export interface StationDraft {
  readonly source: string;
  readonly headline: string;
  readonly sentences: readonly StationSentence[];
  readonly facts: readonly StationFact[];
  readonly rejected: readonly { readonly fact: StationFact; readonly reason: string }[];
  readonly dropped: readonly StationFact[];
  readonly page: Page;
  readonly telegram: { readonly text: string; readonly bytes: number };
  readonly checks: readonly StationCheck[];
  readonly signable: boolean;
  readonly approval: { readonly by: string; readonly at: string } | null;
}

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';

function fact(v: unknown): StationFact | null {
  if (!isObject(v) || !str(v.id) || !str(v.field) || !str(v.text) || !Array.isArray(v.sourceIds) || !v.sourceIds.every(str)) return null;
  return { id: v.id, field: v.field, text: v.text, sourceIds: v.sourceIds };
}

function list<T>(v: unknown, item: (x: unknown) => T | null): T[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map(item);
  return out.every((x): x is T => x !== null) ? out : null;
}

function draft(v: unknown): StationDraft | null {
  if (!isObject(v) || !str(v.source) || !str(v.headline) || typeof v.signable !== 'boolean') return null;
  const sentences = list(v.sentences, (s) => (isObject(s) && str(s.id) && str(s.text) ? { id: s.id, text: s.text } : null));
  const facts = list(v.facts, fact);
  const dropped = list(v.dropped, fact);
  const rejected = list(v.rejected, (r) => {
    const f = isObject(r) ? fact(r.fact) : null;
    return f && isObject(r) && str(r.reason) ? { fact: f, reason: r.reason } : null;
  });
  const checks = list(v.checks, (c) =>
    isObject(c) && str(c.id) && str(c.label) && str(c.detail) && typeof c.ok === 'boolean' && typeof c.blocking === 'boolean'
      ? { id: c.id, label: c.label, ok: c.ok, detail: c.detail, blocking: c.blocking }
      : null,
  );
  const page = v.page;
  const pageOk = isObject(page) && isObject(page.header) && typeof page.header.page === 'number' && isObject(page.body) && Array.isArray(page.body.rows) && page.body.rows.every(str);
  const telegram = isObject(v.telegram) && str(v.telegram.text) && typeof v.telegram.bytes === 'number' ? { text: v.telegram.text, bytes: v.telegram.bytes } : null;
  const approval = isObject(v.approval) && str(v.approval.by) && str(v.approval.at) ? { by: v.approval.by, at: v.approval.at } : null;
  if (!sentences || !facts || !dropped || !rejected || !checks || !pageOk || !telegram) return null;
  return { source: v.source, headline: v.headline, sentences, facts, rejected, dropped, page: page as unknown as Page, telegram, checks, signable: v.signable, approval };
}

/** The drafts in a drafts.json file. Malformed records are left out. */
export function parseDrafts(json: unknown): StationDraft[] {
  if (!isObject(json) || !Array.isArray(json.drafts)) return [];
  return json.drafts.map(draft).filter((d): d is StationDraft => d !== null);
}

/** What the Sign & Broadcast button explains: signing happens at build time, after a person approves. */
export function signingNote(d: StationDraft): string {
  const n = d.page.header.page;
  if (d.approval) return `Approved by ${d.approval.by}. It is signed at build time, the next time the edition is signed (npm run sign:pages).`;
  if (d.signable) return `Ready for a person to approve: npm run editor -- --approve <CALLSIGN> ${n}, then type "sign edition". No key ever reaches this screen.`;
  return 'Blocked: a blocking check failed, so nobody can approve or sign this draft until the bulletin is fixed.';
}
