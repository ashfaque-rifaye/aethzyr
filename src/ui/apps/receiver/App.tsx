// My Receiver: the Teletext page viewer with page entry, Fastext keys, the seal check and the
// family key for sealed pages. Spec: .kiro/specs/01-page-format (Requirements 2.3, 4, 5).
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Page } from '../../../core/page/model.ts';
import { unsealRows } from '../../../core/seal/family.ts';
import type { Edition } from '../../data/edition.ts';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import { freshLine, parsePageInput, sealLine, shouldDim, sizeLine } from './model.ts';
import './receiver.css';

import { useSettings } from '../../data/settings.ts';
const FASTEXT = [
  { color: '#ff3b3b', label: 'Red' },
  { color: '#00e000', label: 'Green' },
  { color: '#ffff00', label: 'Yellow' },
  { color: '#00ffff', label: 'Cyan' },
] as const;

export interface ReceiverProps {
  readonly edition: Edition | null;
  readonly page: number;
  readonly now: number;
  readonly onPage: (page: number) => void;
  readonly size?: number;
}

export function ReceiverApp({ edition, page, now, onPage, size = 17 }: ReceiverProps) {
  const { area } = useSettings();
  const [input, setInput] = useState(String(page));
  const [familyKey, setFamilyKey] = useState('');
  const [unsealed, setUnsealed] = useState<{ page: number; rows: string[] } | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  useEffect(() => setInput(String(page)), [page]);

  const entry = edition?.pages.get(page);
  const received = entry?.received;
  const signed = received && received.kind !== 'invalid' ? received.signed : null;
  const genuine = received?.kind === 'genuine';
  const header = signed?.page.header;
  const sealedBody = signed && !('rows' in signed.page.body) ? signed.page.body.sealed : null;
  const shown: Page | null =
    signed && genuine
      ? sealedBody && unsealed?.page === page
        ? { header: signed.page.header, body: { rows: unsealed.rows } }
        : signed.page
      : null;

  function go(event: FormEvent) {
    event.preventDefault();
    const n = parsePageInput(input);
    if (n !== null) onPage(n);
  }

  async function unseal(event: FormEvent) {
    event.preventDefault();
    if (!sealedBody) return;
    const rows = await unsealRows(sealedBody, familyKey, page);
    if (rows) {
      setUnsealed({ page, rows });
      setKeyError(null);
    } else {
      setKeyError('That family key does not open this page.');
    }
  }

  return (
    <div className="receiver">
      <form className="receiver-bar" onSubmit={go}>
        <label htmlFor="receiver-page">Page</label>
        <input
          id="receiver-page"
          className="os98-field sunken receiver-input"
          inputMode="numeric"
          maxLength={3}
          value={input}
          onChange={(e) => setInput(e.target.value.replace(/\D/g, ''))}
        />
        <button type="submit" className="raised">
          Go
        </button>
        <span className="receiver-fastext">
          {FASTEXT.map((key, i) => {
            const target = header?.fastext?.[i];
            return (
              <button
                key={key.label}
                type="button"
                className="raised receiver-fx"
                disabled={!target}
                onClick={() => target && onPage(target)}
                aria-label={target ? `${key.label} key: page ${target}` : `${key.label} key`}
              >
                <span className="receiver-fx-dot" style={{ background: key.color }} aria-hidden="true" />
                {target ?? '---'}
              </button>
            );
          })}
        </span>
      </form>

      <div className="receiver-screen sunken">
        {shown && header ? (
          <TeletextPage page={shown} size={size} dim={shouldDim(header, now, area)} />
        ) : (
          <div className="receiver-empty">
            {received?.kind === 'forged' ? (
              <p className="receiver-forged">FORGED – REJECTED: this page is not shown as genuine.</p>
            ) : edition ? (
              <p>P{page}: no signed page received yet. Try P100.</p>
            ) : (
              <p>Tuning in…</p>
            )}
          </div>
        )}
      </div>

      {received && edition ? (
        <div className="receiver-info">
          <span className={genuine ? 'receiver-ok' : 'receiver-bad'}>{sealLine(received, edition.keyWords)}</span>
          {header ? <span>{freshLine(header, now, area)}</span> : null}
          {entry ? <span>{sizeLine(entry.bytes)}</span> : null}
        </div>
      ) : null}

      {sealedBody && genuine && unsealed?.page !== page ? (
        <form className="receiver-key" onSubmit={(e) => void unseal(e)}>
          <label htmlFor="family-key">Family key</label>
          <input
            id="family-key"
            className="os98-field sunken"
            value={familyKey}
            onChange={(e) => setFamilyKey(e.target.value)}
            placeholder="RAVEN-0417 on the demo key card"
            autoComplete="off"
          />
          <button type="submit" className="raised">
            Unseal
          </button>
          {keyError ? <span className="receiver-bad">{keyError}</span> : <span>The key never leaves this device.</span>}
        </form>
      ) : null}
    </div>
  );
}
