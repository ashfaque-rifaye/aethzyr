// Clear Channel takeover (designs/retro-os/OSAlert.dc.html): when an emergency page (P300–P399)
// that passed the seal check is opened, the tape pauses and the page is shown as plain,
// high-contrast labelled fields. No effects, no animation, and the app behind it is inert.
// Only a page signed by a non-demo key and not marked demo counts as a real alert; real alerts use
// role="alert" (assertive). Demo alerts keep the permanent DEMO label and are a polite dialog.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { toScript } from '../../core/carriers/onair.ts';
import { clearChannel } from '../../core/page/clearchannel.ts';
import type { ClearChannelView } from '../../core/page/clearchannel.ts';
import { dayMonth, hhmm, tapeNow } from '../clock.ts';
import { currentEdition, subscribeArrivals } from '../data/edition.ts';
import { getSettings } from '../data/settings.ts';
import { useEdition } from '../data/useEdition.ts';
import { alertsReducer, NO_ALERTS, shownAlert } from './alerts.ts';
import './clearchannel.css';

interface ClearChannelApi {
  /** Open the takeover if `page` is an emergency page. Call this whenever the user opens a page. */
  readonly show: (page: number) => void;
}

const Ctx = createContext<ClearChannelApi>({ show: () => undefined });

export function useClearChannel(): ClearChannelApi {
  return useContext(Ctx);
}

export function ClearChannelProvider({ initial = null, children }: { initial?: number | null; children: ReactNode }) {
  const [alerts, dispatch] = useReducer(alertsReducer, initial, (n) => (n === null ? NO_ALERTS : alertsReducer(NO_ALERTS, { type: 'open', page: n })));
  const app = useRef<HTMLDivElement>(null);
  const api = useMemo<ClearChannelApi>(() => ({ show: (n) => dispatch({ type: 'open', page: n }) }), []);
  // An emergency page for this area that arrives by QR, sound or swap takes over by itself.
  useEffect(
    () =>
      subscribeArrivals((headers) => {
        const edition = currentEdition();
        dispatch({ type: 'arrived', pages: headers.map((header) => ({ header, genuine: true })), area: getSettings().area, now: tapeNow(edition?.issued ?? 0) });
      }),
    [],
  );
  const close = useCallback(() => dispatch({ type: 'close' }), []);
  const page = shownAlert(alerts);
  return (
    <Ctx.Provider value={api}>
      <div className="cc-app" ref={app}>
        {children}
      </div>
      {page !== null ? <Takeover key={page} page={page} app={app} onClose={close} /> : null}
    </Ctx.Provider>
  );
}

export type Speech = 'idle' | 'reading' | 'unavailable';

function speak(lines: readonly string[]): boolean {
  const synth = globalThis.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(lines.join(' '));
  const voice = synth.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith('en'));
  if (voice) utterance.voice = voice;
  utterance.rate = 0.95;
  synth.speak(utterance);
  return true;
}

function Takeover({ page, app, onClose }: { page: number; app: RefObject<HTMLDivElement>; onClose: () => void }) {
  const edition = useEdition();
  const received = edition?.pages.get(page)?.received;
  const genuine = received?.kind === 'genuine' ? received : null;
  const view = useMemo(() => (genuine ? clearChannel(genuine.signed.page) : null), [genuine]);
  const [speech, setSpeech] = useState<Speech>('idle');

  // Forged, unknown and unreadable pages never take over the screen.
  useEffect(() => {
    if (edition && !view) onClose();
  }, [edition, view, onClose]);

  useEffect(() => {
    if (!view) return;
    const el = app.current;
    el?.setAttribute('inert', '');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      el?.removeAttribute('inert');
      window.removeEventListener('keydown', onKey);
      globalThis.speechSynthesis?.cancel();
    };
  }, [view, app, onClose]);

  if (!genuine || !view) return null;
  const header = genuine.signed.page.header;
  return (
    <ClearChannelCard
      view={view}
      issuer={genuine.key.issuer}
      demoKey={genuine.key.demo}
      area={header.area}
      issued={header.issued}
      speech={speech}
      onRead={() => setSpeech(speak(toScript(genuine.signed.page)) ? 'reading' : 'unavailable')}
      onClose={onClose}
    />
  );
}

/** A real alert is signed by a non-demo key and not marked demo. Only real alerts are assertive. */
export function isRealAlert(view: ClearChannelView, demoKey: boolean): boolean {
  return !demoKey && !view.demo;
}

export interface ClearChannelCardProps {
  readonly view: ClearChannelView;
  readonly issuer: string;
  readonly demoKey: boolean;
  readonly area: string;
  readonly issued: number;
  readonly speech: Speech;
  readonly onRead: () => void;
  readonly onClose: () => void;
}

export function ClearChannelCard({ view, issuer, demoKey, area, issued, speech, onRead, onClose }: ClearChannelCardProps) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  const real = isRealAlert(view, demoKey);
  return (
    <div className="cc-stage">
      <div className="cc-osd" aria-hidden="true">
        ▌▌ PAUSE · TAPE HELD
      </div>
      <main className="cc" role={real ? 'alert' : 'dialog'} aria-modal={real ? undefined : true} aria-labelledby="cc-title">
        <div className="cc-top">
          <span className="cc-brand">CLEAR CHANNEL</span>
          <span>The haunting stops for alerts. Effects off.</span>
        </div>
        {!real ? (
          <div role="note" className="cc-demo">
            DEMO / FICTION · NOT A REAL ALERT
          </div>
        ) : null}
        <div className="cc-head">
          <span className="cc-kicker">
            P{view.page} · EMERGENCY · {area}
          </span>
          <h1 id="cc-title">{view.headline}</h1>
        </div>
        <dl className="cc-fields">
          {view.fields.map((field) => (
            <div key={field.name} className={`cc-field${field.name === 'DO THIS' ? ' cc-field--do' : ''}`}>
              <dt>{field.name}</dt>
              <dd>{field.text || (view.notes.length > 0 ? 'See below.' : 'Not stated on this page.')}</dd>
            </div>
          ))}
          <div className="cc-field">
            <dt>VALID TO</dt>
            <dd>
              {dayMonth(view.expires)} {hhmm(view.expires)} UTC
            </dd>
          </div>
          <div className="cc-field">
            <dt>SEAL</dt>
            <dd className="cc-seal">
              Checked ✓ · {issuer}
              {demoKey ? ' (demo key)' : ''} · signed {hhmm(issued)}
            </dd>
          </div>
        </dl>
        {view.notes.length > 0 ? (
          <ul className="cc-notes">
            {view.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
        <div className="cc-actions">
          <button type="button" className="cc-btn" onClick={onRead}>
            {speech === 'reading' ? 'Reading aloud…' : speech === 'unavailable' ? 'No voice on this device' : 'Read aloud'}
          </button>
          <button type="button" className="cc-btn cc-btn--primary" ref={back} onClick={onClose}>
            Back to the tape
          </button>
        </div>
      </main>
    </div>
  );
}
