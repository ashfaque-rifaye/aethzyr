// Mailbag (designs/retro-os/PDAMailbag): FidoNet-style store and forward. Sealed family pages are
// "For you", other current pages are "Fresh", and expired ones are "Stale" (kept, never passed on).
// Only pages that passed the seal check are ever stored; they live in IndexedDB, so they survive a
// reload with no network. The swap trades only what the other receiver is missing.
import { useEffect, useMemo, useState } from 'react';
import { readInventoryLink } from '../../../core/relay/inventory.ts';
import { forgetPages } from '../../data/edition.ts';
import { useSettings } from '../../data/settings.ts';
import { setTheirList } from '../../data/swap.ts';
import type { AppCtx } from '../types.ts';
import { mailbagOfEdition, mailbagView } from './model.ts';
import type { MailbagRow } from './model.ts';
import { Swap } from './Swap.tsx';
import './mailbag.css';

function Group({ title, rows, empty, outline, onOpen }: { title: string; rows: readonly MailbagRow[]; empty: string; outline?: boolean; onOpen: (row: MailbagRow) => void }) {
  return (
    <section className="mailbag-group" aria-label={title}>
      <h3 className={`mailbag-title${outline ? ' mailbag-title--outline' : ''}`}>{title}</h3>
      {rows.length === 0 ? <p className="mailbag-empty">{empty}</p> : null}
      {rows.map((row) => (
        <button key={`${row.page}:${row.label}`} type="button" className={`mailbag-row${row.stale ? ' mailbag-row--stale' : ''}`} onClick={() => onOpen(row)}>
          <span>
            {row.sealed ? '▣ ' : ''}
            {row.label}
          </span>
          <span>{row.note}</span>
        </button>
      ))}
    </section>
  );
}

export function MailbagApp({ ctx }: { ctx: AppCtx }) {
  const { area } = useSettings();
  const mailbag = useMemo(() => mailbagOfEdition(ctx.edition), [ctx.edition]);
  const view = mailbagView(mailbag, area, ctx.now);
  const [forgetting, setForgetting] = useState(false);
  const open = (row: MailbagRow) => (row.sealed ? ctx.openApp('sealed') : ctx.openPage(row.page));

  // A phone camera opened Ghost Signal from another receiver's list code: /#inv=…
  useEffect(() => {
    if (!/(^#|&)inv=/.test(window.location.hash)) return;
    const list = readInventoryLink(window.location.href);
    if (list.ok) setTheirList({ items: list.value, from: 'qr' });
  }, []);

  if (!ctx.edition) return <p className="gs">Opening the Mailbag…</p>;
  const demo = [...ctx.edition.pages.values()].some((entry) => entry.received.kind === 'genuine' && entry.received.signed.page.header.demo);
  return (
    <div className={`gs mailbag mailbag--${ctx.variant}`}>
      <div className="mailbag-head">
        <span>On this {ctx.variant === 'pilot' ? 'phone' : 'computer'}</span>
        <span>
          {view.count} PG · {(view.bytes / 1024).toFixed(1)} KB · ED.{view.edition}
        </span>
      </div>
      <Group title="For you" rows={view.forYou} empty="No sealed family pages yet." onOpen={open} />
      <Group title="Fresh" rows={view.fresh} empty="No fresh pages yet." onOpen={open} />
      <Group title="Stale" rows={view.stale} empty="Nothing has expired." outline onOpen={open} />
      <p className="gs-note">Only pages that pass the seal check are stored, and they stay on this device with no network. Stale pages are kept but never passed on.</p>
      <Swap ctx={ctx} mailbag={mailbag} />
      {forgetting ? (
        <div className="gs-panel mailbag-forget" role="group" aria-label="Forget pages">
          <p style={{ margin: 0 }}>
            Forget all {view.count} pages on this {ctx.variant === 'pilot' ? 'phone' : 'computer'}? The edition comes back from the offline copy on the next reload. Pages that came by QR, sound or swap do not.
          </p>
          <div className="gs-row">
            <button
              type="button"
              className="gs-btn gs-btn--primary"
              onClick={() => {
                setForgetting(false);
                void forgetPages();
              }}
            >
              Forget them
            </button>
            <button type="button" className="gs-btn" onClick={() => setForgetting(false)}>
              Keep them
            </button>
          </div>
        </div>
      ) : (
        <div className="gs-row">
          <button type="button" className="gs-btn" onClick={() => setForgetting(true)} disabled={view.count === 0}>
            Forget pages on this device
          </button>
          <span className="gs-note">For trying a swap: start one phone empty.</span>
        </div>
      )}
      {ctx.variant !== 'pilot' && demo ? <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p> : null}
    </div>
  );
}
