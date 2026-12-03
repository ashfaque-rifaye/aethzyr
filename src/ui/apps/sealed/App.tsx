// Numbers Station (designs/retro-os/P8Sealed): sealed family pages are relayed by everyone, but
// only a phone holding the family key can read them. The key never leaves this device.
import { useState } from 'react';
import { spell } from '../../../core/carriers/onair.ts';
import type { Page } from '../../../core/page/model.ts';
import { numberGroups, unsealRows } from '../../../core/seal/family.ts';
import { speakLines } from '../../audio/speech.ts';
import { hhmm } from '../../clock.ts';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import type { AppCtx } from '../types.ts';

export function SealedApp({ ctx }: { ctx: AppCtx }) {
  const [key, setKey] = useState('');
  const [opened, setOpened] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const sealedPages = [...(ctx.edition?.pages.values() ?? [])].flatMap((e) =>
    e.received.kind === 'genuine' && 'sealed' in e.received.signed.page.body ? [e.received.signed.page] : [],
  );
  const page = sealedPages[0];
  if (!page || !('sealed' in page.body)) return <p className="gs">No sealed pages received yet.</p>;
  const body = page.body.sealed;
  const groups = numberGroups(body);

  async function unseal() {
    const rows = await unsealRows(body, key, page!.header.page);
    if (rows) {
      setOpened({ header: page!.header, body: { rows } });
      setError('');
    } else setError('That key does not open this page.');
  }

  return (
    <div className="gs sealed">
      <div className="gs-label">
        Numbers Station · sealed page {page.header.page} · band 700 · {sealedPages.length} sealed page{sealedPages.length === 1 ? '' : 's'}
      </div>
      <p className="gs-mono gs-panel" aria-label="Number groups">
        {groups.slice(0, 16).join(' ')} …
      </p>
      <p className="gs-note">Everyone receives this page and relays it. Only phones holding the matching family key can read it.</p>
      <div className="gs-row">
        <label htmlFor="sealed-key">Family key</label>
        <input id="sealed-key" className="gs-field" value={key} autoComplete="off" onChange={(e) => setKey(e.target.value)} placeholder="RAVEN-0417" />
        <button type="button" className="gs-btn gs-btn--primary" onClick={() => void unseal()} disabled={!key.trim()}>
          Unseal
        </button>
        <button type="button" className="gs-btn" onClick={() => speakLines(groups.slice(0, 8).map((g) => spell(g)))}>
          Read the numbers aloud
        </button>
      </div>
      {error ? <p className="gs-bad" role="status">{error}</p> : null}
      {opened ? (
        <section aria-label="Unsealed page">
          <div className="gs-label gs-good">Unsealed · signed {hhmm(page.header.issued)} · seal checked ✓</div>
          <TeletextPage page={opened} size={ctx.variant === 'pilot' ? 13 : 16} />
        </section>
      ) : null}
      <section className="gs-panel sealed-card" aria-label="Family key card">
        <div className="gs-label">Family key card · print and keep</div>
        <div className="gs-big">GHOST SIGNAL · FAMILY KEY</div>
        <div className="gs-big">RAVEN-0417</div>
        <p className="gs-note">DEMO KEY · NOT A SECRET. Give one copy to each family member. Anyone with this card can open your family pages.</p>
        <button type="button" className="gs-btn" onClick={() => window.print()}>
          Print key card
        </button>
      </section>
    </div>
  );
}
