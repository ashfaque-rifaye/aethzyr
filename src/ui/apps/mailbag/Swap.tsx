// Mailbag swap (spec 03, task 7): two receivers trade only what the other lacks. The asker shows
// its page list (QR code or sound); the giver reads it and sends just the missing pages, one QR
// code per page or a carousel of sound frames. Every page is seal-checked again when it arrives,
// and forged pages are never kept or passed on.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { toQR } from '../../../core/carriers/qr.ts';
import { isCarouselFrame, Reassembler, toFrames } from '../../../core/carriers/sound/frames.ts';
import { encodeSignedPage } from '../../../core/page/codec.ts';
import { BUNDLE_MAGIC, packBundle, unpackBundle } from '../../../core/relay/bundle.ts';
import { encodeInventory, inventoryFrame, inventoryLink, inventoryOf, isInventory, readInventoryFrame, readInventoryLink } from '../../../core/relay/inventory.ts';
import type { Mailbag } from '../../../core/relay/mailbag.ts';
import { listen, playFrame, playFrames } from '../../audio/sound.ts';
import type { Listener } from '../../audio/sound.ts';
import { receivePages } from '../../data/edition.ts';
import type { Outcome } from '../../data/edition.ts';
import { setTheirList, useTheirList } from '../../data/swap.ts';
import { QrImage } from '../QrImage.tsx';
import type { AppCtx } from '../types.ts';
import { MY_CALLSIGN } from '../types.ts';
import { appOrigin } from '../origin.ts';
import { toSend } from './model.ts';

type Mode = 'idle' | 'ask' | 'give' | 'listen';
/** Rounds of the sound carousel, so a listener can fill frames it missed the first time. */
/** The carousel repeats until Stop; this cap only stops a forgotten phone looping all night (about 15 min). */
const MAX_ROUNDS = 60;

function outcomeLine(o: Outcome): string {
  const r = o.received;
  if (r.kind === 'genuine') return `P${r.signed.page.header.page} ${r.signed.page.header.title} · ✓ seal checked · ${o.added ? 'kept' : 'already held'}`;
  if (r.kind === 'forged') return `P${r.signed.page.header.page} · ✗ FORGED – rejected, not kept`;
  if (r.kind === 'unknown-issuer') return `P${r.signed.page.header.page} · ? unknown key – not kept`;
  return `✗ unreadable page – ${r.reason}`;
}

export function Swap({ ctx, mailbag }: { ctx: AppCtx; mailbag: Mailbag }) {
  const theirs = useTheirList();
  const [mode, setMode] = useState<Mode>(theirs ? 'give' : 'idle');
  const [note, setNote] = useState('');
  const [pasted, setPasted] = useState('');
  const [links, setLinks] = useState<string[]>([]);
  const [showing, setShowing] = useState<number | null>(null);
  const [sending, setSending] = useState<{ round: number; frame: number; total: number } | null>(null);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<{ received: number; count: number } | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const abort = useRef<AbortController | null>(null);
  const listener = useRef<Listener | null>(null);
  const mounted = useRef(true);

  const mine = useMemo(() => inventoryOf(mailbag), [mailbag]);
  const send = useMemo(() => (theirs ? toSend(mailbag, theirs.items, ctx.now, MY_CALLSIGN) : []), [mailbag, theirs, ctx.now]);
  const sendKey = send.map((e) => `${e.signed.page.header.page}:${e.hops}`).join(',');

  useEffect(() => {
    if (theirs) setMode('give');
  }, [theirs]);

  // One QR code per missing page, each a normal #p= link with its hop count.
  useEffect(() => {
    let alive = true;
    void Promise.all(send.map((env) => toQR(env.signed, appOrigin(), env.hops))).then((made) => alive && setLinks(made));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendKey]);

  // Stop the speaker and the microphone when the panel closes.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
      listener.current?.stop();
      listener.current = null;
    };
  }, []);

  function readPasted(event: FormEvent) {
    event.preventDefault();
    const list = readInventoryLink(pasted.trim());
    if (list.ok) {
      setTheirList({ items: list.value, from: 'link' });
      setNote('');
    } else {
      setNote(`That is not a page list: ${list.error}.`);
    }
  }

  async function playList() {
    setNote('Playing your page list…');
    try {
      const frame = inventoryFrame(mine);
      if (frame) await playFrame(frame);
      else await playFrames(toFrames(encodeInventory(mine), Math.floor(Math.random() * 0xffff)));
      setNote('Played. The other receiver now sends what you are missing.');
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Sound is not available here.');
    }
  }

  async function sendBySound() {
    if (send.length === 0) return;
    const controller = new AbortController();
    abort.current = controller;
    const bundle = await packBundle(send.map((env) => ({ page: encodeSignedPage(env.signed), hops: env.hops, via: env.via })));
    const payload = new Uint8Array(bundle.length + 1);
    payload[0] = BUNDLE_MAGIC;
    payload.set(bundle, 1);
    const frames = toFrames(payload, Math.floor(Math.random() * 0xffff));
    try {
      for (let round = 1; round <= MAX_ROUNDS && !controller.signal.aborted; round++) {
        setSending({ round, frame: 1, total: frames.length });
        await playFrames(frames, (i) => setSending({ round, frame: i + 1, total: frames.length }), controller.signal);
      }
      setNote(`${controller.signal.aborted ? 'Stopped' : 'Stopped after the safety limit'}: sent ${send.length} page(s) in ${frames.length} frames.`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Sound is not available here.');
    } finally {
      setSending(null);
      abort.current = null;
    }
  }

  async function startListening() {
    const reassembler = new Reassembler();
    setOutcomes([]);
    setHeard(null);
    setNote('Listening… hold the phones close together.');
    try {
      const started = await listen(
        (bytes) => {
          if (isInventory(bytes)) {
            const list = readInventoryFrame(bytes);
            if (list.ok) {
              stopListening();
              setTheirList({ items: list.value, from: 'sound' });
            }
            return;
          }
          if (!isCarouselFrame(bytes)) {
            setNote('Heard a frame that is not part of a swap. A newsflash goes in the Telegram Office.');
            return;
          }
          const { done, progress } = reassembler.add(bytes);
          if (progress) setHeard({ received: progress.received, count: progress.count });
          if (!done) return;
          if (isInventory(done)) {
            const list = readInventoryFrame(done);
            if (list.ok) {
              stopListening();
              setTheirList({ items: list.value, from: 'sound' });
            }
            return;
          }
          if (done[0] !== BUNDLE_MAGIC) return;
          void unpackBundle(done.subarray(1)).then(async (items) => {
            if (!items.ok) {
              setNote(`The pages could not be unpacked: ${items.error}.`);
              return;
            }
            const results = await receivePages(items.value.map((item) => ({ bytes: item.page, carrier: 'sound' as const, hops: item.hops, via: item.via })));
            setOutcomes((before) => [...before, ...results]);
            setNote(`Received ${results.length} page(s). Each one was seal-checked before it was kept.`);
          });
        },
        // The level meter lives in the Telegram Office; here only arrivals matter.
        () => undefined,
      );
      // The panel closed while the browser asked for the microphone: release it at once.
      if (!mounted.current) {
        started.stop();
        return;
      }
      listener.current = started;
      setListening(true);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'The microphone is not available.');
    }
  }

  function stopListening() {
    listener.current?.stop();
    listener.current = null;
    setListening(false);
  }

  const back = () => {
    abort.current?.abort();
    stopListening();
    setShowing(null);
    setNote('');
    setMode('idle');
  };

  return (
    <section className="gs-panel mailbag-swap" aria-label="Swap">
      <div className="gs-label">Swap · trade fresh pages with a receiver nearby</div>
      {mode === 'idle' ? (
        <>
          <p className="mailbag-note">SWAP: show your page list to the other receiver. It sends back only the pages you are missing, and every page is seal-checked when it arrives.</p>
          <div className="gs-row">
            <button type="button" className="gs-btn gs-btn--primary" onClick={() => setMode('ask')}>
              Swap now
            </button>
            <button type="button" className="gs-btn" onClick={() => setMode('give')}>
              Give pages
            </button>
            <button type="button" className="gs-btn" onClick={() => setMode('listen')}>
              Listen for pages
            </button>
          </div>
        </>
      ) : null}

      {mode === 'ask' ? (
        <div className="mailbag-swap-step">
          <QrImage text={inventoryLink(mine, appOrigin())} label={`Your page list: ${mine.length} pages`} size={ctx.variant === 'pilot' ? 200 : 180} />
          <div className="mailbag-swap-text">
            <p>
              Your page list: {mine.length} pages in {encodeInventory(mine).length} bytes. On the other receiver, open the Mailbag, tap Give pages and scan this code, or play it by sound.
            </p>
            <div className="gs-row">
              <button type="button" className="gs-btn" onClick={() => void playList()}>
                Play my list by sound
              </button>
              <button type="button" className="gs-btn" onClick={() => setMode('listen')}>
                Listen for their pages
              </button>
              <button type="button" className="gs-btn" onClick={() => ctx.openApp('scanner')}>
                Scan their codes
              </button>
              <button type="button" className="gs-btn" onClick={back}>
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {mode === 'give' ? (
        <div className="mailbag-swap-text">
          {!theirs ? (
            <>
              <p>First read the other receiver's page list.</p>
              <div className="gs-row">
                <button type="button" className="gs-btn gs-btn--primary" onClick={() => ctx.openApp('scanner')}>
                  Scan their list
                </button>
                <button type="button" className="gs-btn" onClick={() => setMode('listen')}>
                  Listen for their list
                </button>
              </div>
              <form className="gs-row" onSubmit={readPasted}>
                <label htmlFor="mailbag-their-list" className="visually-hidden">
                  Their page list link
                </label>
                <input id="mailbag-their-list" className="gs-field mailbag-paste" placeholder="…or paste their list link (#inv=…)" value={pasted} onChange={(e) => setPasted(e.target.value)} />
                <button type="submit" className="gs-btn">
                  Read
                </button>
              </form>
            </>
          ) : (
            <>
              <p>
                They hold {theirs.items.length} page{theirs.items.length === 1 ? '' : 's'} (read by {theirs.from === 'qr' ? 'QR code' : theirs.from === 'sound' ? 'sound' : 'link'}).{' '}
                {send.length === 0 ? 'Nothing to send: they already hold every fresh page you have.' : `They are missing ${send.length}:`}
              </p>
              {send.length > 0 ? (
                <ul className="mailbag-send">
                  {send.map((env) => (
                    <li key={env.signed.page.header.page}>
                      P{env.signed.page.header.page} {env.signed.page.header.title} · hop {env.hops} of {env.maxHops}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="gs-row">
                {send.length > 0 ? (
                  <>
                    <button type="button" className="gs-btn gs-btn--primary" onClick={() => setShowing(0)} disabled={links.length !== send.length}>
                      Show as QR codes
                    </button>
                    {sending ? (
                      <button type="button" className="gs-btn" onClick={() => abort.current?.abort()}>
                        Stop sound
                      </button>
                    ) : (
                      <button type="button" className="gs-btn" onClick={() => void sendBySound()}>
                        Send by sound
                      </button>
                    )}
                  </>
                ) : null}
                <button
                  type="button"
                  className="gs-btn"
                  onClick={() => {
                    setTheirList(null);
                    back();
                  }}
                >
                  Done
                </button>
              </div>
              {sending ? (
                <p className="gs-note" role="status">
                  Sending by sound · round {sending.round} (loops until you press Stop) · frame {sending.frame} of {sending.total}
                </p>
              ) : null}
              {showing !== null && links[showing] ? (
                <div className="mailbag-swap-step">
                  <QrImage text={links[showing]} label={`QR code ${showing + 1} of ${links.length}: P${send[showing]?.signed.page.header.page}`} size={ctx.variant === 'pilot' ? 220 : 200} />
                  <div className="mailbag-swap-text">
                    <p>
                      Code {showing + 1} of {links.length}: P{send[showing]?.signed.page.header.page} {send[showing]?.signed.page.header.title}. Scan it with the other receiver's QR Scanner, or its camera.
                    </p>
                    <div className="gs-row">
                      <button type="button" className="gs-btn" disabled={showing === 0} onClick={() => setShowing(showing - 1)}>
                        ◀ Previous
                      </button>
                      <button type="button" className="gs-btn" disabled={showing >= links.length - 1} onClick={() => setShowing(showing + 1)}>
                        Next ▶
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {mode === 'listen' ? (
        <div className="mailbag-swap-text">
          <p>Listen for the other receiver's page list, or for the pages it sends. Nothing is kept until its seal checks out.</p>
          <div className="gs-row">
            {listening ? (
              <button type="button" className="gs-btn" onClick={stopListening}>
                Stop listening
              </button>
            ) : (
              <button type="button" className="gs-btn gs-btn--primary" onClick={() => void startListening()}>
                Start listening
              </button>
            )}
            <button type="button" className="gs-btn" onClick={back}>
              Done
            </button>
          </div>
          {heard ? (
            <p className="gs-note" role="status">
              Heard {heard.received} of {heard.count} frames
            </p>
          ) : null}
          {outcomes.length > 0 ? (
            <ul className="mailbag-send">
              {outcomes.map((o, i) => (
                <li key={i} className={o.received.kind === 'genuine' ? 'gs-good' : 'gs-bad'}>
                  {outcomeLine(o)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {note ? (
        <p className="gs-note" role="status">
          {note}
        </p>
      ) : null}
    </section>
  );
}
