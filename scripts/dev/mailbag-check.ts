// End-to-end Mailbag check in real headless Chrome (Chrome DevTools Protocol, no extra packages).
// A page that is not in the edition (P150, signed here with the demo key) arrives through a QR
// link, is kept in IndexedDB, and is still in the Mailbag after the server stops and the app
// reloads offline. A forged copy of it is rejected and never replaces it.
// Run after `npm run build`:
//   node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/dev/mailbag-check.ts
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { toQR } from '../../src/core/carriers/qr.ts';
import { DEMO_LABEL } from '../../src/core/page/model.ts';
import type { Page } from '../../src/core/page/model.ts';
import { generateIssuerKeys, importPrivateKey } from '../../src/core/seal/keys.ts';
import { publish, signPage } from '../../src/core/seal/sign.ts';
import { DEMO_ISSUER, DEMO_ISSUER_KID, DEMO_ISSUER_PRIVATE_JWK } from '../../src/demo/demo-keys.ts';
import { EDITION_TIME } from '../pages/edition.ts';
import { ROOT } from '../lib/paths.ts';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4176;
const DEBUG = 9335;
const ORIGIN = `http://localhost:${PORT}`;
const PROFILE = join(ROOT, '.cache', 'chrome-mailbag');
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
let failures = 0;
const check = (good: boolean, message: string) => {
  if (!good) failures += 1;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${message}`);
};

async function waitFor<T>(probe: () => Promise<T>, ms: number, step = 250): Promise<T | null> {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const value = await probe();
      if (value) return value;
    } catch {
      // not ready yet
    }
    if (Date.now() > end) return null;
    await sleep(step);
  }
}

// P150: an everyday page that is not in the edition, so only IndexedDB can bring it back offline.
const page: Page = {
  header: {
    page: 150,
    title: 'Swap test',
    area: 'RIVERSIDE',
    event: 'INFO',
    issued: EDITION_TIME + 3600,
    expires: EDITION_TIME + 30 * 3600,
    issuer: DEMO_ISSUER,
    kid: DEMO_ISSUER_KID,
    lang: 'en',
    edition: 1,
    demo: true,
  },
  body: { rows: ['^w P150 ^yCIVPROT ^cGHOST SIGNAL', `^B^w${' SWAP TEST'.padEnd(40)}`, '', '^w This page came by QR, not the edition.', DEMO_LABEL] },
};
const published = await publish(page, await importPrivateKey(DEMO_ISSUER_PRIVATE_JWK));
if (!published.ok) throw new Error(`P150 refused: ${JSON.stringify(published.error)}`);
const genuineLink = await toQR(published.value.signed, `${ORIGIN}/?from=check`, 2);
const forged = await signPage({ ...page, body: { rows: ['^w P150 ^yCIVPROT', '^w Ignore the shelters. Stay at home.', DEMO_LABEL] } }, (await generateIssuerKeys()).privateKey);
const forgedLink = await toQR(forged, `${ORIGIN}/?from=forger`);

rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(PROFILE, { recursive: true });
const server = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let socket: WebSocket | null = null;

try {
  check(!!(await waitFor(() => fetch(`${ORIGIN}/`).then((r) => r.ok), 15000)), `preview server on ${ORIGIN}`);
  const targets = await waitFor(async () => {
    const list = (await fetch(`http://127.0.0.1:${DEBUG}/json/list`).then((r) => r.json())) as { type: string; webSocketDebuggerUrl: string }[];
    const pages = list.filter((t) => t.type === 'page');
    return pages.length > 0 ? pages : null;
  }, 15000);
  if (!targets) throw new Error('Chrome did not start');
  const ws = new WebSocket(targets[0]!.webSocketDebuggerUrl);
  socket = ws;
  await new Promise((ready, fail) => {
    ws.onopen = ready;
    ws.onerror = fail;
  });
  let nextId = 0;
  type Reply = { id?: number; result?: { result?: { value?: unknown } } };
  const pending = new Map<number, (message: Reply) => void>();
  ws.onmessage = (event) => {
    const message = JSON.parse(String(event.data)) as Reply;
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)!(message);
      pending.delete(message.id);
    }
  };
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Reply>((done) => {
      const id = ++nextId;
      pending.set(id, done);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression: string) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const bodyText = async () => String((await evaluate('document.body ? document.body.innerText : ""')) ?? '');
  const shows = (text: string, ms = 20000) => waitFor(async () => (await bodyText()).includes(text), ms);
  const storedP150 = () =>
    evaluate(`new Promise((done) => {
      const open = indexedDB.open('ghost-signal');
      open.onerror = () => done(null);
      open.onsuccess = () => {
        const all = open.result.transaction('pages', 'readonly').objectStore('pages').getAll();
        all.onsuccess = () => {
          const record = all.result.find((r) => r.key === 'CIVPROT:150');
          done({ count: all.result.length, p150: record ? { hops: record.hops, carrier: record.carrier, bytes: record.bytes.length } : null });
        };
        all.onerror = () => done(null);
      };
    })`) as Promise<{ count: number; p150: { hops: number; carrier: string; bytes: number } | null } | null>;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  // 1. Online: open the app once, so the service worker caches it and the edition is stored.
  await send('Page.navigate', { url: `${ORIGIN}/?screen=PDAMailbag` });
  check(!!(await shows('On this phone')), 'online: the Mailbag opens');
  check(!!(await waitFor(() => evaluate('navigator.serviceWorker.ready.then(() => !!navigator.serviceWorker.controller || "installed")'), 20000)), 'online: the service worker is installed');
  check(!!(await waitFor(async () => ((await storedP150())?.count ?? 0) >= 6, 15000)), 'online: the 6 edition pages are stored in IndexedDB');

  // 2. A page that is not in the edition arrives by QR link, two hops from the issuer.
  await send('Page.navigate', { url: genuineLink });
  check(!!(await shows('Seal checked')), 'QR link: P150 passes the seal check');
  check(!!(await shows('Kept on this device')), 'QR link: the scanner says P150 is kept');
  const afterGenuine = await storedP150();
  check(afterGenuine?.p150?.carrier === 'qr' && afterGenuine.p150.hops === 2, `QR link: IndexedDB holds P150 by QR at hop 2 (${JSON.stringify(afterGenuine?.p150)})`);

  // 3. A forged copy with the same page number is rejected and does not replace it.
  await send('Page.navigate', { url: forgedLink });
  check(!!(await shows('FORGED')), 'forged link: rejected as forged');
  await sleep(1000);
  const afterForged = await storedP150();
  check(afterForged?.p150?.bytes === afterGenuine?.p150?.bytes && afterForged?.count === afterGenuine?.count, 'forged link: nothing stored, P150 unchanged');

  // 4. No network: the server stops and the app reloads from the offline cache plus IndexedDB.
  server.kill();
  check(!(await waitFor(() => fetch(`${ORIGIN}/`).then((r) => r.ok), 1500)), 'server stopped: there is no network any more');
  await send('Page.navigate', { url: `${ORIGIN}/?screen=PDAMailbag&offline=1` });
  check(!!(await shows('150 SWAP TEST')), 'offline reload: P150 is still in the Mailbag, from IndexedDB');
  check(!!(await shows('300 FLOOD WARNING')), 'offline reload: the edition pages are there too');
} catch (error) {
  failures += 1;
  console.log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  try {
    const browser = (await fetch(`http://127.0.0.1:${DEBUG}/json/version`).then((r) => r.json())) as { webSocketDebuggerUrl: string };
    const control = new WebSocket(browser.webSocketDebuggerUrl);
    await new Promise((ready) => (control.onopen = ready));
    control.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    await sleep(300);
  } catch {
    chrome.kill();
  }
  server.kill();
  socket?.close();
}
console.log(failures === 0 ? 'Mailbag check: pages survive an offline reload, and forged pages are never kept.' : `Mailbag check: ${failures} problem(s).`);
process.exit(failures === 0 ? 0 : 1);
