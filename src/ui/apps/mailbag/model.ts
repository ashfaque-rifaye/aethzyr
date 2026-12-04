// Mailbag (designs/retro-os/PDAMailbag): the pages on this device as For you, Fresh and Stale rows.
// The grouping is the core rule in src/core/relay/mailbag.ts.
import { encodeSignedPage } from '../../../core/page/codec.ts';
import type { SignedPage } from '../../../core/page/model.ts';
import { wanted } from '../../../core/relay/inventory.ts';
import type { InventoryItem } from '../../../core/relay/inventory.ts';
import { EMPTY_MAILBAG, envelope, forward, groups, mergeAll } from '../../../core/relay/mailbag.ts';
import type { Envelope, Mailbag } from '../../../core/relay/mailbag.ts';
import { hhmm } from '../../clock.ts';
import type { Edition } from '../../data/edition.ts';

export interface MailbagRow {
  readonly page: number;
  /** Page number and title, as on the design: "300 FLOOD WARNING". */
  readonly label: string;
  /** Right-hand note: the expiry time, SEALED or EXPIRED, plus the area when it isn't ours. */
  readonly note: string;
  readonly sealed: boolean;
  readonly stale: boolean;
}

export interface MailbagView {
  readonly forYou: readonly MailbagRow[];
  readonly fresh: readonly MailbagRow[];
  readonly stale: readonly MailbagRow[];
  readonly count: number;
  readonly bytes: number;
  /** The newest edition number among the stored pages (0 when empty). */
  readonly edition: number;
}

export function mailbagOf(pages: readonly SignedPage[]): Mailbag {
  return mergeAll(
    EMPTY_MAILBAG,
    pages.map((page) => envelope(page)),
  );
}

/** The device's Mailbag: every genuine page it holds, with the hops and relay chain it came with. */
export function mailbagOfEdition(edition: Edition | null): Mailbag {
  const envs = [...(edition?.pages.values() ?? [])].flatMap((entry): Envelope[] =>
    entry.received.kind === 'genuine' ? [{ ...envelope(entry.received.signed), hops: entry.hops ?? 0, via: entry.via ?? [] }] : [],
  );
  return mergeAll(EMPTY_MAILBAG, envs);
}

/**
 * What to pass to a device that sent `theirs`: the pages it is missing (or holds older copies of),
 * each forwarded one hop with this device's callsign added. Stale pages and pages out of hops are
 * never sent.
 */
export function toSend(mine: Mailbag, theirs: readonly InventoryItem[], now: number, me: string): Envelope[] {
  return wanted(mine, theirs, now).flatMap((env) => forward(env, me, 'genuine', now) ?? []);
}

function row(env: Envelope, area: string, stale: boolean): MailbagRow {
  const h = env.signed.page.header;
  const sealed = 'sealed' in env.signed.page.body;
  const away = h.area === area ? '' : `${h.area} · `;
  return {
    page: h.page,
    label: `${h.page} ${h.title.toUpperCase()}`,
    note: away + (stale ? 'EXPIRED' : sealed ? 'SEALED' : hhmm(h.expires)),
    sealed,
    stale,
  };
}

export function mailbagView(mailbag: Mailbag, area: string, now: number): MailbagView {
  const g = groups(mailbag, area, now);
  const all = [...mailbag.values()];
  return {
    forYou: g.forYou.map((env) => row(env, area, false)),
    fresh: g.fresh.map((env) => row(env, area, false)),
    stale: g.stale.map((env) => row(env, area, true)),
    count: mailbag.size,
    bytes: all.reduce((sum, env) => sum + encodeSignedPage(env.signed).length, 0),
    edition: all.reduce((max, env) => Math.max(max, env.signed.page.header.edition), 0),
  };
}
