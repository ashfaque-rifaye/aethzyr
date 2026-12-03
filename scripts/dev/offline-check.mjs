// End-to-end offline check in real headless Chrome (Chrome DevTools Protocol, no extra packages):
// load the built app once, let the service worker precache it, stop the server, then prove the
// two-phone demo still works with no network: the signed telegram, the ggwave modem, the seal check,
// forged rejection and a deep link. Run after `npm run build`: node scripts/dev/offline-check.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4174;
const DEBUG = 9333;
const ORIGIN = `http://localhost:${PORT}`;
const PROFILE = join(ROOT, '.cache', 'chrome-offline');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const results = [];
const check = (good, message) => {
  results.push(good);
  console.log(`${good ? 'ok  ' : 'FAIL'} ${message}`);
};

async function waitFor(probe, ms, step = 250) {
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

rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(PROFILE, { recursive: true });
const server = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let socket;

try {
  check(!!(await waitFor(() => fetch(`${ORIGIN}/`).then((r) => r.ok), 15000)), `preview server on ${ORIGIN}`);
  const pages = await waitFor(
    () => fetch(`http://127.0.0.1:${DEBUG}/json/list`).then((r) => r.json()).then((list) => list.filter((t) => t.type === 'page')).then((list) => (list.length ? list : null)),
    15000,
  );
  socket = new WebSocket(pages[0].webSocketDebuggerUrl);
  await new Promise((ready, fail) => {
    socket.onopen = ready;
    socket.onerror = fail;
  });
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = ++nextId;
      pending.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const bodyText = () => evaluate('document.body ? document.body.innerText : ""');
  const shows = (text, ms = 15000) => waitFor(async () => (await bodyText()).includes(text), ms);
  await send('Page.enable');
  await send('Runtime.enable');

  await send('Page.navigate', { url: `${ORIGIN}/?screen=PDATelegram` });
  check(!!(await waitFor(() => evaluate('!!navigator.serviceWorker.controller'), 20000)), 'service worker installed and controls the page');
  const cached = await evaluate('caches.keys().then(async (keys) => { let n = 0; for (const k of keys) n += (await (await caches.open(k)).keys()).length; return n; })');
  check(cached >= 20, `the offline cache holds ${cached} files`);

  server.kill();
  await sleep(800);
  check(await fetch(`${ORIGIN}/`).then(() => false, () => true), 'server stopped: there is no network any more');

  await send('Page.navigate', { url: `${ORIGIN}/?screen=PDATelegram` });
  const reloaded = !!(await shows('FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P310'));
  check(reloaded, 'offline reload: the app and the signed P300 telegram load from the cache');
  if (!reloaded) {
    const diag = await evaluate(`(async () => {
      const out = { title: document.title, text: (document.body?.innerText ?? '').slice(0, 120), controller: !!navigator.serviceWorker.controller, requests: [] };
      const urls = [...document.querySelectorAll('script[src], link[href]')].map((el) => el.src || el.href).concat([location.origin + '/pages/index.json']);
      for (const url of urls) out.requests.push(url.replace(location.origin, '') + ' -> ' + await fetch(url).then((r) => r.status + ' vary=' + r.headers.get('vary'), (e) => 'ERR ' + e.message));
      return JSON.stringify(out);
    })()`);
    console.log(`     diagnostics: ${diag}`);
  }
  await evaluate("[...document.querySelectorAll('button')].find((b) => b.textContent.includes('One-phone test'))?.click(), true");
  check(!!(await shows('SEAL OK', 20000)), 'offline: the ggwave modem loads from the cache, decodes P300 and the seal check passes');

  await send('Page.navigate', { url: `${ORIGIN}/?screen=PDAListen&loopback=forged` });
  check(!!(await shows('FORGED – REJECTED', 20000)), 'offline: a forged telegram is rejected');

  await send('Page.navigate', { url: `${ORIGIN}/?screen=OSAlert` });
  check(!!(await shows('CLEAR CHANNEL')), 'offline deep link: Clear Channel opens from the cached page');
} catch (error) {
  check(false, `error: ${error?.message ?? error}`);
} finally {
  try {
    const browser = await fetch(`http://127.0.0.1:${DEBUG}/json/version`).then((r) => r.json());
    const control = new WebSocket(browser.webSocketDebuggerUrl);
    await new Promise((ready) => (control.onopen = ready));
    control.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    await sleep(800);
  } catch {
    // already closed
  }
  socket?.close();
  server.kill();
  chrome.kill();
  await sleep(500);
  try {
    rmSync(PROFILE, { recursive: true, force: true });
  } catch {
    // Chrome may still hold a file for a moment; .cache/ is git-ignored.
  }
}

const failed = results.filter((good) => !good).length;
console.log(failed === 0 ? 'offline check: the two-phone demo works with no network.' : `offline check: ${failed} problem(s).`);
process.exitCode = failed === 0 ? 0 : 1;
