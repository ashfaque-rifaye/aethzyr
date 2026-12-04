// Ghost Broadcast: an old CRT television (original design: wooden cabinet, rounded glass, channel
// knob, scanlines) showing Ghost Signal's own signed pages as a 1950s–80s broadcast.
//   Channel 1: the signed pages P100–P320 as a Teletext carousel, a new page every 8 s, with the seal line.
//   Channel 2: the newsreader: an original title card, a news ticker, and the warning read aloud in
//              radio style (the Read On Air script, ICAO spelling).
//   Channel 3: the original test card, tone off until turned on (440 Hz, through the tone guard).
// Only the project's own pages and drawings: no real news, broadcasters, logos or footage.
// Calm (Plain mood or reduced motion): no scanlines, no rolling picture, and the ticker stands still.
// An emergency page never rolls or glitches: the picture only rolls on a channel change, and every
// channel starts on something that is not safety content (P100 or the title card).
import { useEffect, useMemo, useRef, useState } from 'react';
import { toScript } from '../../../core/carriers/onair.ts';
import { assertSafeTones, TEST_CARD_TONE_HZ } from '../../../core/carriers/sound/tones.ts';
import { isEmergency } from '../../../core/page/model.ts';
import { audioContext, closeAudio } from '../../audio/sound.ts';
import { canSpeak, speakLines, stopSpeaking } from '../../audio/speech.ts';
import { genuinePages } from '../../data/useEdition.ts';
import { prefersReducedMotion, useCalm } from '../../shell/VhsFrame.tsx';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import { sealLine } from '../receiver/model.ts';
import { TestCard } from '../setup/App.tsx';
import type { AppCtx } from '../types.ts';
import { CAROUSEL_MS, CHANNELS, carouselPages, newsPage, nextChannel, nextInCarousel, tickerItems } from './model.ts';
import type { ChannelNo } from './model.ts';
import './broadcast.css';

const ROLL_MS = 600;
/** The newsreader's title card shows first, so a channel change never rolls over the warning. */
const TITLE_CARD_MS = 2500;

function startTone(): () => void {
  let ctx: AudioContext;
  try {
    ctx = audioContext();
  } catch {
    return () => undefined;
  }
  const [tone] = assertSafeTones([{ hz: TEST_CARD_TONE_HZ, ms: 1000 }]);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 0.2);
  gain.connect(ctx.destination);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = tone!.hz;
  osc.connect(gain);
  osc.start();
  void ctx.resume();
  let stopped = false;
  return () => {
    // Runs once: a second call (leaving the channel, then closing the set) would stop the
    // oscillator twice and close the context twice.
    if (stopped) return;
    stopped = true;
    try {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      osc.stop(ctx.currentTime + 0.3);
      window.setTimeout(() => closeAudio(ctx), 500);
    } catch {
      closeAudio(ctx);
    }
  };
}

export function BroadcastApp({ ctx, initialChannel = 1 }: { ctx: AppCtx; initialChannel?: ChannelNo }) {
  const frameCalm = useCalm();
  const calm = ctx.variant === 'pilot' ? prefersReducedMotion() : frameCalm;
  const pages = useMemo(() => carouselPages(genuinePages(ctx.edition)), [ctx.edition]);
  const order = useMemo(() => pages.map((p) => p.page.header.page), [pages]);
  const [channel, setChannel] = useState<ChannelNo>(initialChannel);
  const [shown, setShown] = useState<number | null>(null);
  const [hold, setHold] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [titleCard, setTitleCard] = useState(initialChannel === 2);
  const [reading, setReading] = useState(false);
  const [line, setLine] = useState(0);
  const [tone, setTone] = useState(false);
  const stopTone = useRef<(() => void) | null>(null);

  const current = shown !== null && order.includes(shown) ? shown : (order[0] ?? null);
  const page = pages.find((p) => p.page.header.page === current) ?? null;
  const entry = current !== null ? ctx.edition?.pages.get(current) : undefined;
  const news = newsPage(pages);
  const script = useMemo(() => (news ? toScript(news.page) : []), [news]);
  const ticker = useMemo(() => tickerItems(pages), [pages]);

  // Channel 1: a new page every 8 seconds, unless held.
  useEffect(() => {
    if (channel !== 1 || hold || order.length < 2) return;
    const id = window.setInterval(() => setShown((s) => nextInCarousel(order, s ?? order[0] ?? null)), CAROUSEL_MS);
    return () => window.clearInterval(id);
  }, [channel, hold, order]);

  // Channel 2 opens on its title card.
  useEffect(() => {
    if (!titleCard) return;
    const id = window.setTimeout(() => setTitleCard(false), TITLE_CARD_MS);
    return () => window.clearTimeout(id);
  }, [titleCard]);

  useEffect(() => {
    if (!rolling) return;
    const id = window.setTimeout(() => setRolling(false), ROLL_MS);
    return () => window.clearTimeout(id);
  }, [rolling]);

  // Leaving a channel stops its sound.
  useEffect(() => {
    if (channel !== 2) {
      stopSpeaking();
      setReading(false);
    }
    if (channel !== 3) {
      stopTone.current?.();
      stopTone.current = null;
      setTone(false);
    }
  }, [channel]);
  useEffect(
    () => () => {
      stopSpeaking();
      stopTone.current?.();
    },
    [],
  );

  function tune(n: ChannelNo) {
    if (n === channel) return;
    setChannel(n);
    setShown(null);
    setLine(0);
    setTitleCard(n === 2);
    if (!calm) setRolling(true);
  }

  function readNews() {
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    setTitleCard(false);
    const ok = speakLines(script, { onLine: setLine, onDone: () => setReading(false) });
    setReading(ok);
  }

  function toggleTone() {
    if (tone) {
      stopTone.current?.();
      stopTone.current = null;
      setTone(false);
    } else {
      stopTone.current = startTone();
      setTone(true);
    }
  }

  const info = CHANNELS.find((c) => c.n === channel)!;
  // Safety content never rolls: no roll while an emergency page is on screen.
  const showingEmergency = channel === 1 && current !== null && isEmergency(current);
  const roll = rolling && !calm && !showingEmergency;

  return (
    <div className={`broadcast broadcast--${ctx.variant}`}>
      <div className="broadcast-tv">
        <div className="broadcast-glass" role="region" aria-label={`Channel ${channel}: ${info.name}`}>
          <div className={`broadcast-picture${roll ? ' broadcast-roll' : ''}`}>
            {channel === 1 ? (
              page ? (
                <div className="broadcast-teletext">
                  <TeletextPage page={page.page} size={ctx.variant === 'pilot' ? 15 : 17} />
                </div>
              ) : (
                <p className="broadcast-nosignal">NO SIGNAL · no signed pages yet</p>
              )
            ) : channel === 2 ? (
              titleCard || !news ? (
                <div className="broadcast-titlecard">
                  <svg viewBox="0 0 120 80" className="broadcast-mast" aria-hidden="true">
                    <path d="M60 8 L44 72 M60 8 L76 72 M50 48 H70 M47 60 H73" stroke="#f4f1e6" strokeWidth="3" fill="none" />
                    <circle cx="60" cy="8" r="5" fill="#f4f1e6" />
                    <path d="M40 14 a26 26 0 0 0 0 -10 M80 4 a26 26 0 0 0 0 10 M32 20 a38 38 0 0 0 0 -22 M88 -2 a38 38 0 0 0 0 22" stroke="#f4f1e6" strokeWidth="2.5" fill="none" />
                  </svg>
                  <span className="broadcast-titlecard-name">GHOST SIGNAL NEWS</span>
                  <span className="broadcast-titlecard-sub">from the signed pages · DEMO / FICTION</span>
                </div>
              ) : (
                <div className="broadcast-news">
                  <span className="broadcast-news-kicker">
                    P{news.page.header.page} · {news.page.header.title.toUpperCase()}
                  </span>
                  <p className="broadcast-news-line" aria-live="polite">
                    {script[line] ?? script[0]}
                  </p>
                </div>
              )
            ) : (
              <div className="broadcast-testcard">
                <TestCard />
              </div>
            )}
            {channel === 2 && ticker.length > 0 ? (
              <div className="broadcast-ticker" aria-hidden="true">
                <span className={`broadcast-ticker-text${calm ? '' : ' broadcast-ticker--scroll'}`}>{ticker.join('   ◆   ')}</span>
              </div>
            ) : null}
          </div>
          {!calm ? <div className="broadcast-scan" aria-hidden="true" /> : null}
          <span className="broadcast-osd" aria-hidden="true">
            CH {channel}
          </span>
        </div>
        <div className="broadcast-panel">
          <span className="broadcast-brand">GHOSTVISION</span>
          <button
            type="button"
            className="broadcast-knob"
            style={{ ['--turn' as string]: `${(channel - 1) * 120}deg` }}
            aria-label={`Channel knob: channel ${channel} of 3. Turn to channel ${nextChannel(channel)}.`}
            onClick={() => tune(nextChannel(channel))}
          >
            <span className="broadcast-knob-mark" aria-hidden="true" />
          </button>
          <span className="broadcast-panel-label">CHANNEL</span>
          <div className="broadcast-channels" role="group" aria-label="Channels">
            {CHANNELS.map((c) => (
              <button key={c.n} type="button" className="gs-btn" aria-pressed={channel === c.n} onClick={() => tune(c.n)}>
                {c.n} · {c.name}
              </button>
            ))}
          </div>
          <span className="broadcast-grille" aria-hidden="true" />
        </div>
      </div>
      <div className="broadcast-info">
        <p className="gs-note">
          Channel {channel} · {info.name}: {info.note}.
        </p>
        {channel === 1 ? (
          <>
            {entry ? <p className="broadcast-seal">{sealLine(entry.received, ctx.edition?.keyWords ?? [])}</p> : null}
            <div className="gs-row">
              <button type="button" className="gs-btn" aria-pressed={hold} onClick={() => setHold(!hold)}>
                {hold ? '▶ Carry on' : '❚❚ Hold this page'}
              </button>
              {current !== null ? (
                <button type="button" className="gs-btn" onClick={() => ctx.openPage(current)}>
                  Open P{current} in the Receiver
                </button>
              ) : null}
              <span className="gs-note">
                Page {current ?? '—'} · {order.length} pages on the carousel
              </span>
            </div>
          </>
        ) : channel === 2 ? (
          <div className="gs-row">
            <button type="button" className="gs-btn gs-btn--primary" onClick={readNews} disabled={!canSpeak() || !news}>
              {reading ? '■ Stop the news' : '▶ Read the news aloud'}
            </button>
            <span className="gs-note">{canSpeak() ? 'Offline voice where available, ICAO spelling for codes.' : 'No voice on this device: read the lines yourself.'}</span>
          </div>
        ) : (
          <div className="gs-row">
            <button type="button" className="gs-btn" aria-pressed={tone} onClick={toggleTone}>
              {tone ? '♪ Tone on (440 Hz)' : '♪ Tone off'}
            </button>
            <span className="gs-note">Our own test card. The tone is a soft 440 Hz, never an alert tone.</span>
          </div>
        )}
        <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p>
      </div>
    </div>
  );
}
