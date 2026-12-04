// Newsflash by sound: SEND plays the signed P300 telegram with ggwave; LISTEN decodes it from the
// microphone and runs the seal check. Spec: .kiro/specs/02-carriers (Requirement 2).
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkTelegram, parseTelegram, TELEGRAM_MAX_BYTES } from '../../../core/carriers/telegram.ts';
import type { Telegram, TelegramVerdict } from '../../../core/carriers/telegram.ts';
import { loopback, listen, playFrame } from '../../audio/sound.ts';
import { recordPass } from '../relay/passes.ts';
import type { Listener, SendPhase } from '../../audio/sound.ts';
import { tapeNow } from '../../clock.ts';
import { loadEdition } from '../../data/edition.ts';
import type { Edition } from '../../data/edition.ts';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import { bannerFor, freshLine } from './model.ts';
import type { SealBanner, Tab } from './model.ts';
import './sound.css';

import { myArea } from '../../data/settings.ts';
const BARS = 24;

export function SealBannerView({ banner }: { banner: SealBanner | null }) {
  return (
    <div className={`seal-banner${banner ? ` seal-banner--${banner.tone}` : ''}`} role="status" aria-live="polite">
      {banner ? (
        <>
          <strong className="seal-banner-title">{banner.title}</strong>
          <span className="seal-banner-detail">{banner.detail}</span>
        </>
      ) : null}
    </div>
  );
}

export function DemoLabel() {
  return <p className="demo-label">DEMO / FICTION · NOT A REAL ALERT</p>;
}

interface Heard {
  readonly verdict: TelegramVerdict;
  readonly bytes: number;
  readonly via: 'sound' | 'loopback';
}

export interface SoundAppProps {
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  /** Deep links can run a loopback on load, for screenshots and one-device tests. */
  readonly autoLoopback?: 'genuine' | 'forged' | null;
  readonly viewer: number | null;
  readonly onViewer: (page: number | null) => void;
  readonly onListening?: (on: boolean) => void;
}

function telegramOf(verdict: TelegramVerdict): Telegram | null {
  return verdict.status === 'invalid' ? null : verdict.telegram;
}

export function SoundApp({ tab, onTab, autoLoopback = null, viewer, onViewer, onListening }: SoundAppProps) {
  const [edition, setEdition] = useState<Edition | null>(null);
  const [heard, setHeard] = useState<Heard | null>(null);
  const [listening, setListening] = useState<'off' | 'starting' | 'on'>('off');
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: BARS }, () => 0));
  const [sending, setSending] = useState<'idle' | SendPhase | 'loopback'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const listener = useRef<Listener | null>(null);
  const mounted = useRef(true);
  const level = useRef(0);
  const autoRan = useRef(false);

  useEffect(() => {
    let alive = true;
    mounted.current = true;
    void loadEdition().then((loaded) => alive && setEdition(loaded));
    return () => {
      alive = false;
      mounted.current = false;
      listener.current?.stop();
      listener.current = null;
    };
  }, []);

  useEffect(() => {
    if (!edition) return;
    const tick = () => setNow(tapeNow(edition.issued));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [edition]);

  useEffect(() => {
    if (listening !== 'on') return;
    const id = window.setInterval(() => setLevels((old) => [...old.slice(1), level.current]), 100);
    return () => window.clearInterval(id);
  }, [listening]);

  const hear = useCallback(
    async (bytes: Uint8Array, via: Heard['via']) => {
      if (!edition) return;
      setHeard({ verdict: await checkTelegram(bytes, edition.store), bytes: bytes.length, via });
    },
    [edition],
  );

  const runLoopback = useCallback(
    async (kind: 'genuine' | 'forged') => {
      const bytes = kind === 'genuine' ? edition?.telegram : edition?.forgedTelegram;
      if (!bytes) return;
      setSending('loopback');
      setError(null);
      try {
        const decoded = await loopback(bytes);
        if (!decoded) throw new Error('The modem could not decode its own signal.');
        await hear(decoded, 'loopback');
        onTab('listen');
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setSending('idle');
      }
    },
    [edition, hear, onTab],
  );

  useEffect(() => {
    if (!edition || !autoLoopback || autoRan.current) return;
    autoRan.current = true;
    void runLoopback(autoLoopback);
  }, [edition, autoLoopback, runLoopback]);

  async function send(kind: 'genuine' | 'forged') {
    const bytes = kind === 'genuine' ? edition?.telegram : edition?.forgedTelegram;
    if (!bytes || sending !== 'idle') return;
    setError(null);
    setSending('chime');
    try {
      await playFrame(bytes, setSending);
      if (kind === 'genuine') recordPass(300, 'sound');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending('idle');
    }
  }

  async function toggleListening() {
    if (listener.current) {
      listener.current.stop();
      listener.current = null;
      setListening('off');
      onListening?.(false);
      return;
    }
    setError(null);
    setListening('starting');
    try {
      const started = await listen(
        (bytes) => void hear(bytes, 'sound'),
        (value) => {
          level.current = value;
        },
      );
      // The window closed while the browser asked for the microphone: release it at once.
      if (!mounted.current) {
        started.stop();
        return;
      }
      listener.current = started;
      setListening('on');
      onListening?.(true);
    } catch (e) {
      setListening('off');
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const outgoing = edition?.telegram ? parseTelegram(edition.telegram) : null;
  const outgoingTelegram = outgoing?.ok ? outgoing.value.telegram : null;
  const heardTelegram = heard ? telegramOf(heard.verdict) : null;
  const banner = heard ? bannerFor(heard.verdict, edition?.keyWords) : null;
  const viewerEntry = viewer !== null ? edition?.pages.get(viewer) : undefined;

  if (viewerEntry) {
    const received = viewerEntry.received;
    return (
      <div className="sound-app">
        <div className="lcd-head">
          <span>P{viewerEntry.number}</span>
          <button type="button" className="lcd-link" onClick={() => onViewer(null)}>
            Back
          </button>
        </div>
        {received.kind === 'genuine' ? (
          <TeletextPage page={received.signed.page} size={15} />
        ) : (
          <SealBannerView banner={{ tone: 'forged', title: 'FORGED – REJECTED', detail: 'This page failed the seal check.' }} />
        )}
        <p className="lcd-note">
          {received.kind === 'genuine' ? `SEAL: ${received.key.issuer} ✓ · ${viewerEntry.bytes} B` : 'Not shown as genuine.'}
        </p>
        <DemoLabel />
      </div>
    );
  }

  return (
    <div className="sound-app">
      <div className="lcd-head">
        <span>{tab === 'listen' ? 'Listen' : 'Send'}</span>
        <span>AUDIBLE · FAST</span>
      </div>

      <div className="lcd-tabs" role="tablist" aria-label="Sound mode">
        <button type="button" role="tab" aria-selected={tab === 'send'} onClick={() => onTab('send')}>
          SEND
        </button>
        <button type="button" role="tab" aria-selected={tab === 'listen'} onClick={() => onTab('listen')}>
          LISTEN
        </button>
      </div>

      {tab === 'listen' ? (
        <section className="lcd-panel" aria-label="Listen for a newsflash">
          <div className="wave" aria-hidden="true">
            {levels.map((value, i) => (
              <span key={i} style={{ height: `${Math.max(4, Math.round(value * 100))}%` }} />
            ))}
          </div>
          <div className="lcd-progress">
            <span>
              {heard ? heard.bytes : 0}/{TELEGRAM_MAX_BYTES} B
            </span>
            <span className="bar">
              <span style={{ width: `${heard ? Math.round((heard.bytes / TELEGRAM_MAX_BYTES) * 100) : 0}%` }} />
            </span>
          </div>
          <p className="lcd-telegram">
            {heard && heard.verdict.status === 'genuine' && heardTelegram
              ? heardTelegram.text
              : heard && heard.verdict.status === 'forged'
                ? 'Content withheld: forged messages are never shown as genuine.'
                : listening === 'on'
                  ? 'Listening… hold the phones about 30 cm apart.'
                  : 'Press LISTEN NOW, then play a newsflash on the other phone.'}
          </p>
          {heardTelegram ? (
            <div className="seal-box">
              <div>
                SEAL:{' '}
                {heard?.verdict.status === 'genuine'
                  ? `${heard.verdict.key.issuer} ✓`
                  : heard?.verdict.status === 'forged'
                    ? `✗ NOT ${heard.verdict.key.issuer}`
                    : '? UNKNOWN KEY'}
              </div>
              <div>
                AREA: {heardTelegram.area} {heardTelegram.area === myArea() ? '✓' : '(not your area)'}
              </div>
              <div>{freshLine(heardTelegram, now)}</div>
            </div>
          ) : null}
          <SealBannerView banner={banner} />
          {error ? (
            <p className="lcd-error" role="status">
              {error}
            </p>
          ) : null}
          <div className="lcd-actions">
            <button type="button" className="lcd-btn lcd-btn--solid" onClick={() => void toggleListening()} disabled={listening === 'starting'}>
              {listening === 'on' ? 'STOP' : listening === 'starting' ? 'STARTING…' : 'LISTEN NOW'}
            </button>
            <button
              type="button"
              className="lcd-btn"
              onClick={() => onViewer(heard?.verdict.status === 'genuine' && heardTelegram ? heardTelegram.page : 300)}
              disabled={!edition}
            >
              Open P{heard?.verdict.status === 'genuine' && heardTelegram ? heardTelegram.page : 300}
            </button>
          </div>
        </section>
      ) : (
        <section className="lcd-panel" aria-label="Send a newsflash">
          <p className="lcd-telegram">{outgoingTelegram ? outgoingTelegram.text : 'Loading the signed edition…'}</p>
          <div className="seal-box">
            <div>
              P{outgoingTelegram?.page ?? 300} · {edition?.telegram?.length ?? 0}/{TELEGRAM_MAX_BYTES} B with seal
            </div>
            <div>SIGNED: CIVPROT · {edition?.keyWords.slice(0, 2).join(' ')}</div>
            <div>{outgoingTelegram ? freshLine(outgoingTelegram, now) : ''}</div>
          </div>
          <p className="lcd-note" aria-live="polite">
            {sending === 'chime'
              ? 'Playing the sign-on chime…'
              : sending === 'data'
                ? 'Sending data… keep the phones close.'
                : sending === 'loopback'
                  ? 'Testing the modem on this device…'
                  : 'Phone 1 sends, phone 2 listens. Works in airplane mode.'}
          </p>
          <div className="lcd-actions lcd-actions--stack">
            <button type="button" className="lcd-btn lcd-btn--solid" onClick={() => void send('genuine')} disabled={!edition?.telegram || sending !== 'idle'}>
              ▶ SEND P300 BY SOUND
            </button>
            <button type="button" className="lcd-btn lcd-btn--warn" onClick={() => void send('forged')} disabled={!edition?.forgedTelegram || sending !== 'idle'}>
              ⚠ SEND A FORGED COPY
            </button>
            <button type="button" className="lcd-btn" onClick={() => void runLoopback('genuine')} disabled={!edition?.telegram || sending !== 'idle'}>
              One-phone test (loopback)
            </button>
            <button type="button" className="lcd-btn" onClick={() => void runLoopback('forged')} disabled={!edition?.forgedTelegram || sending !== 'idle'}>
              One-phone test (forged copy)
            </button>
          </div>
          {error ? (
            <p className="lcd-error" role="status">
              {error}
            </p>
          ) : null}
        </section>
      )}
      <DemoLabel />
    </div>
  );
}
