// Mailbag (designs/retro-os/PDAMailbag): the pages on this device as For you, Fresh and Stale rows.
// The grouping is the core rule in src/core/relay/mailbag.ts.
import { encodeSignedPage } from '../../../core/page/codec.ts';
import type { SignedPage } from '../../../core/page/model.ts';
import { EMPTY_MAILBAG, envelope, groups, mergeAll } from '../../../core/relay/mailbag.ts';
import type { Envelope, Mailbag } from '../../../core/relay/mailbag.ts';
import { hhmm } from '../../clock.ts';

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
