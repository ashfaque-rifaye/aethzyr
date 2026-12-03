// Ghost Editor drafts and approvals, shared by scripts/ghost-editor.ts and scripts/sign-pages.ts.
// An approval names an anonymous callsign and the SHA-256 of the draft page and telegram, so any
// change to a draft after approval means a person must approve it again before it is signed.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Draft } from '../../src/core/editor/draft.ts';
import { BULLETINS_DIR, EDITOR_DIR } from './paths.ts';

export const DRAFTS_FILE = join(EDITOR_DIR, 'drafts.json');
export const APPROVALS_FILE = join(BULLETINS_DIR, 'approvals.json');

export interface Approval {
  /** An anonymous callsign such as LANTERN-3, never a real name. */
  readonly by: string;
  /** ISO time of the approval. */
  readonly at: string;
  readonly hash: string;
}

export interface DraftRecord extends Draft {
  /** The bulletin file, relative to the repo root. */
  readonly source: string;
  readonly hash: string;
  readonly approval: Approval | null;
}

export const CALLSIGN = /^[A-Z]{2,12}-\d{1,3}$/;

export function draftHash(draft: Pick<Draft, 'page' | 'telegram'>): string {
  return createHash('sha256').update(JSON.stringify({ page: draft.page, telegram: draft.telegram.text })).digest('hex');
}

export function readApprovals(): Record<string, Approval> {
  if (!existsSync(APPROVALS_FILE)) return {};
  return JSON.parse(readFileSync(APPROVALS_FILE, 'utf8')) as Record<string, Approval>;
}

export function readDrafts(): DraftRecord[] {
  if (!existsSync(DRAFTS_FILE)) return [];
  return (JSON.parse(readFileSync(DRAFTS_FILE, 'utf8')) as { drafts: DraftRecord[] }).drafts;
}
