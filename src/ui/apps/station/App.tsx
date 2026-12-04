// The Station (spec 05, task 6): the Ghost Editor's copy desk. The bulletin comes in on the
// teletype with sentence IDs, the draft page shows on the CRT, the patch bay wires each fact to
// the sentences it came from, and check lamps show what blocks signing. The drafts are made at
// build time (scripts/ghost-editor.ts); this screen only reads public/editor/drafts.json, and
// Sign & Broadcast stays off here because signing needs a person's approval and the issuer key.
import { useEffect, useState } from 'react';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import type { AppCtx } from '../types.ts';
import { parseDrafts, signingNote } from './model.ts';
import type { StationCheck, StationDraft, StationFact } from './model.ts';
import './station.css';

function lamp(check: StationCheck): { tone: string; word: string } {
  if (check.ok) return { tone: 'ok', word: 'OK' };
  return check.blocking ? { tone: 'bad', word: 'FAIL' } : { tone: 'note', word: 'NOTE' };
}

function Patch({ fact, reason, active, onPick }: { fact: StationFact; reason?: string; active: boolean; onPick: () => void }) {
  return (
    <li className={`station-patch${reason ? ' station-patch--bad' : ''}${active ? ' is-active' : ''}`}>
      <button type="button" className="station-plug" aria-pressed={active} onClick={onPick}>
        <span className="station-field">{reason ? '✗' : fact.id}</span>{' '}
        <span className="station-field">{fact.field}</span>{' '}
        <span className="station-cable" aria-hidden="true">
          ──
        </span>{' '}
        <span className="station-ids">{fact.sourceIds.length > 0 ? fact.sourceIds.join(' ') : 'no source'}</span>{' '}
        <span className="station-text">
          {fact.text}
          {reason ? <strong> · REJECTED: {reason}</strong> : null}
        </span>
      </button>
    </li>
  );
}

export function StationApp({ ctx }: { ctx: AppCtx }) {
  const [drafts, setDrafts] = useState<StationDraft[] | null>(null);
  const [pick, setPick] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}editor/drafts.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: unknown) => alive && setDrafts(parseDrafts(json)))
      .catch(() => alive && setDrafts([]));
    return () => {
      alive = false;
    };
  }, []);

  if (drafts === null) return <p className="gs">Warming up the teletype…</p>;
  if (drafts.length === 0) return <p className="gs">No drafts yet. Run npm run editor to draft the bulletins in scripts/bulletins/.</p>;
  const d = drafts[Math.min(pick, drafts.length - 1)]!;
  const facts: { fact: StationFact; reason?: string }[] = [...d.facts.map((fact) => ({ fact })), ...d.rejected.map((r) => ({ fact: r.fact, reason: r.reason }))];
  const chosen = facts.find((f) => f.fact.id === focus && focus !== null);
  const lit = new Set(chosen?.fact.sourceIds ?? []);
  const n = d.page.header.page;

  return (
    <div className={`gs station station--${ctx.variant}`}>
      <div className="gs-row" role="group" aria-label="Drafts">
        {drafts.map((draft, i) => (
          <button
            key={draft.source}
            type="button"
            className="gs-btn"
            aria-pressed={i === pick}
            onClick={() => {
              setPick(i);
              setFocus(null);
            }}
          >
            P{draft.page.header.page} {draft.page.header.title} · {draft.approval ? 'approved' : draft.signable ? 'ready' : 'blocked'}
          </button>
        ))}
      </div>
      <div className="station-desk">
        <section className="gs-panel station-teletype" aria-label="Teletype: the bulletin">
          <div className="gs-label">Teletype · {d.source}</div>
          <ol>
            {d.sentences.map((s) => (
              <li key={s.id} className={lit.has(s.id) ? 'is-lit' : undefined}>
                <span className="station-sid">{s.id}</span> {s.text}
              </li>
            ))}
          </ol>
        </section>
        <section className="station-crt" aria-label="CRT: the draft page">
          <p className="station-unsigned">UNSIGNED DRAFT · receivers reject it until it is signed</p>
          <TeletextPage page={d.page} size={ctx.variant === 'pilot' ? 14 : 15} />
        </section>
        <section className="gs-panel station-lamps" aria-label="Check lamps">
          <div className="gs-label">Check lamps</div>
          <ul>
            {d.checks.map((c) => {
              const l = lamp(c);
              return (
                <li key={c.id}>
                  <span className={`station-lamp station-lamp--${l.tone}`} aria-hidden="true" />
                  <strong>
                    {l.word} · {c.label}
                  </strong>
                  <span className="gs-note">{c.detail}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <div className="station-lower">
      <section className="gs-panel" aria-label="Patch bay: each fact wired to its sentences">
        <div className="gs-label">Patch bay · pick a fact to light its sentences</div>
        <ul className="station-bay">
          {facts.map(({ fact, reason }) => (
            <Patch key={`${fact.id}${reason ?? ''}`} fact={fact} reason={reason} active={chosen?.fact === fact} onPick={() => setFocus(focus === fact.id ? null : fact.id)} />
          ))}
        </ul>
        {d.dropped.length > 0 ? <p className="gs-note">Left off the page for space: {d.dropped.map((f) => f.id).join(', ')}.</p> : null}
      </section>
      <section className="gs-panel station-wire" aria-label="Telegram">
        <div className="gs-label">Newsflash telegram · {d.telegram.bytes} of 140 bytes with its signature</div>
        <p className="gs-mono">{d.telegram.text}</p>
        <div className="gs-row">
          <button type="button" className="gs-btn gs-btn--primary" disabled aria-describedby="station-sign-note">
            Sign &amp; Broadcast
          </button>
          <span id="station-sign-note" className="gs-note">
            {signingNote(d)}
          </span>
        </div>
        {d.approval ? null : (
          <p className="gs-note">
            P{n} is a draft. It is not in the edition, so the Receiver, the Operator and the sound and QR carriers never see it.
          </p>
        )}
      </section>
      </div>
      <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p>
    </div>
  );
}
