// QR Scanner (spec 02, Requirement 1.2): reads a Ghost Signal poster with the camera (jsQR), from a
// photo, or from a pasted #p= link. The page is unpacked, checked against the issuer's seal and
// shown, all on this device. Forged and unverified pages are never shown as genuine.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { qrBytes, qrHops, receiveQR } from '../../../core/carriers/qr.ts';
import { isEmergency } from '../../../core/page/model.ts';
import { readInventoryLink } from '../../../core/relay/inventory.ts';
import type { Received } from '../../../core/seal/sign.ts';
import { receivePages } from '../../data/edition.ts';
import { useSettings } from '../../data/settings.ts';
import { setTheirList } from '../../data/swap.ts';
import { TeletextPage } from '../../teletext/TeletextPage.tsx';
import { freshLine, sealLine } from '../receiver/model.ts';
import type { AppCtx } from '../types.ts';
import { fitWithin, hasPageLink, sameBytes } from './model.ts';
import './scanner.css';

type Scan = typeof import('../../../core/carriers/qrscan.ts').scanImage;
let scanner: Promise<Scan> | null = null;

/** jsQR loads on first use, so it stays out of the first download. */
function loadScanner(): Promise<Scan> {
  scanner ??= import('../../../core/carriers/qrscan.ts').then((m) => m.scanImage);
  return scanner;
}

function pixels(source: CanvasImageSource, width: number, height: number, max: number): ImageData | null {
  const size = fitWithin(width, height, max);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const draw = canvas.getContext('2d', { willReadFrequently: true });
  if (!draw) return null;
  draw.drawImage(source, 0, 0, size.width, size.height);
  return draw.getImageData(0, 0, size.width, size.height);
}

export function ScannerApp({ ctx }: { ctx: AppCtx }) {
  const { area } = useSettings();
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [result, setResult] = useState<Received | null>(null);
  const [kept, setKept] = useState<'added' | 'held' | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const latest = useRef(ctx);
  latest.current = ctx;

  function stop() {
    window.clearTimeout(timer.current);
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
    setCamera('off');
  }
  useEffect(() => stop, []);

  async function read(text: string) {
    const edition = latest.current.edition;
    if (!edition) return;
    // Another receiver's page list (a swap): hand it to the Mailbag, which works out what it lacks.
    if (/(^|[#&])inv=/.test(text)) {
      const list = readInventoryLink(text);
      setResult(null);
      setKept(null);
      if (!list.ok) {
        setNote(`Not a page list: ${list.error}.`);
        return;
      }
      setTheirList({ items: list.value, from: 'qr' });
      setNote(`Page list read: they hold ${list.value.length} pages. The Mailbag shows what they are missing.`);
      latest.current.openApp('mailbag');
      return;
    }
    const received = await receiveQR(text, edition.store);
    setResult(received);
    setKept(null);
    setNote(received.kind === 'invalid' ? `Not a Ghost Signal page: ${received.reason}.` : '');
    // Emergency pages open in Clear Channel straight away, as in the Receiver, when this device holds the same signed copy.
    if (received.kind === 'genuine' && isEmergency(received.signed.page.header.page)) {
      const held = edition.pages.get(received.signed.page.header.page)?.received;
      if (held?.kind === 'genuine' && sameBytes(held.signed.sig, received.signed.sig)) latest.current.openPage(received.signed.page.header.page);
    }
    // Then keep a genuine page on this device (IndexedDB). It is checked again against the device's keys.
    const bytes = received.kind === 'genuine' ? await qrBytes(text) : null;
    if (bytes?.ok) {
      const [outcome] = await receivePages([{ bytes: bytes.value, carrier: 'qr', hops: qrHops(text) }]);
      setKept(outcome?.added ? 'added' : outcome?.received.kind === 'genuine' ? 'held' : null);
    }
  }

  // A phone camera app opened Ghost Signal from a poster: the page is in the address after #p=.
  useEffect(() => {
    if (ctx.edition && hasPageLink(window.location.hash)) void read(window.location.href);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.edition]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setNote('No camera here. Open a photo of the poster or paste its link instead.');
      return;
    }
    setCamera('starting');
    setNote('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      stream.current = media;
      const el = video.current;
      if (!el) {
        stop();
        return;
      }
      el.srcObject = media;
      await el.play();
      setCamera('on');
      const scan = await loadScanner();
      const tick = () => {
        const v = video.current;
        if (!stream.current || !v) return;
        if (v.readyState >= 2 && v.videoWidth > 0) {
          const image = pixels(v, v.videoWidth, v.videoHeight, 720);
          const text = image ? scan(image.data, image.width, image.height, 'camera') : null;
          if (text) {
            stop();
            void read(text);
            return;
          }
        }
        timer.current = window.setTimeout(tick, 150);
      };
      tick();
    } catch {
      stop();
      setNote('No camera access. Open a photo of the poster or paste its link instead.');
    }
  }

  async function photo(file: File) {
    try {
      const bitmap = await createImageBitmap(file);
      const image = pixels(bitmap, bitmap.width, bitmap.height, 1600);
      bitmap.close();
      const scan = await loadScanner();
      const text = image ? scan(image.data, image.width, image.height, 'photo') : null;
      if (text) await read(text);
      else setNote('No QR code found in that photo. Try a closer, sharper one.');
    } catch {
      setNote('That file could not be opened as a picture.');
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (link.trim()) void read(link.trim());
  }

  const genuine = result?.kind === 'genuine' ? result : null;
  const n = genuine?.signed.page.header.page;
  return (
    <div className="gs scanner">
      <div className="scanner-cols">
        <section className="scanner-camera" aria-label="Camera">
          <video ref={video} className="scanner-video" muted playsInline aria-label="Camera view" hidden={camera === 'off'} />
          {camera === 'off' ? <div className="scanner-placeholder">Point the camera at a Ghost Signal poster. The code is read on this device.</div> : null}
          <div className="gs-row">
            {camera === 'off' ? (
              <button type="button" className="gs-btn gs-btn--primary" onClick={() => void start()}>
                Start camera
              </button>
            ) : (
              <button type="button" className="gs-btn" onClick={stop}>
                Stop camera
              </button>
            )}
            <label className="gs-btn scanner-file">
              Open a photo
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void photo(file);
                  event.target.value = '';
                }}
              />
            </label>
          </div>
          <form className="gs-row" onSubmit={submit}>
            <label htmlFor="scanner-link" className="visually-hidden">
              Poster link
            </label>
            <input id="scanner-link" className="gs-field scanner-link" placeholder="…or paste a poster link (#p=…)" value={link} onChange={(event) => setLink(event.target.value)} />
            <button type="submit" className="gs-btn">
              Check
            </button>
          </form>
          {note ? (
            <p className="gs-note" role="status">
              {note}
            </p>
          ) : null}
        </section>
        <section className="scanner-result" aria-label="Scanned page" aria-live="polite">
          {!result || result.kind === 'invalid' ? <p className="gs-note">Nothing read yet. Pages are checked on this device and never sent anywhere.</p> : null}
          {result && result.kind !== 'invalid' ? <p className={genuine ? 'gs-good' : 'gs-bad'}>{sealLine(result, ctx.edition?.keyWords ?? [])}</p> : null}
          {genuine && n !== undefined ? (
            <>
              <TeletextPage page={genuine.signed.page} size={ctx.variant === 'pilot' ? 13 : 15} />
              <p className="gs-note">{freshLine(genuine.signed.page.header, ctx.now, area)}</p>
              {kept ? <p className="gs-note">{kept === 'added' ? 'Kept on this device: it is in the Mailbag and survives a reload with no network.' : 'This device already holds this page (or a newer copy).'}</p> : null}
              {ctx.edition?.pages.has(n) ? (
                <div className="gs-row">
                  <button type="button" className="gs-btn" onClick={() => ctx.openPage(n)}>
                    Open P{n}
                  </button>
                </div>
              ) : null}
              {genuine.signed.page.header.demo && ctx.variant !== 'pilot' ? <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p> : null}
            </>
          ) : null}
          {result && (result.kind === 'forged' || result.kind === 'unknown-issuer') ? (
            <p className="gs-bad">
              Content withheld: this page {result.kind === 'forged' ? 'failed the seal check' : 'is signed by a key this device does not know'}. It is not stored or passed on.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
