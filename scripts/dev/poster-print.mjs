// Print check for the Poster Maker in real headless Chrome (Chrome DevTools Protocol, no extra
// packages): opens /?screen=OS98Poster, switches on the poster's print mode, and writes an A4 PDF
// plus a print-media screenshot to docs/screenshots/built/. Run after `npm run build`:
//   node scripts/dev/poster-print.mjs [page]      (default page 300)
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4175;
const DEBUG = 9334;
const ORIGIN = `http://localhost:${PORT}`;
const PROFILE = join(ROOT, '.cache', 'chrome-print');
const OUT = join(ROOT, 'docs', 'screenshots', 'built');
const PAGE = process.argv[2] ?? '300';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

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
let failed = false;

try {
  if (!(await waitFor(() => fetch(`${ORIGIN}/`).then((r) => r.ok), 15000))) throw new Error('preview server did not start');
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

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${ORIGIN}/?screen=OS98Poster` });
  const drawn = await waitFor(() => evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'P${PAGE}');
    if (!b) return false;
    if (b.getAttribute('aria-pressed') !== 'true') { b.click(); return false; }
    return !!document.querySelector('svg.poster-qr');
  })()`), 20000);
  if (!drawn) throw new Error(`the poster for P${PAGE} did not draw its QR code`);
  await evaluate("document.documentElement.classList.add('printing-poster'); true");

  const pdf = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  if (!pdf.result?.data) throw new Error(`printToPDF failed: ${JSON.stringify(pdf.error ?? {})}`);
  writeFileSync(join(OUT, `OS98Poster-P${PAGE}.pdf`), Buffer.from(pdf.result.data, 'base64'));

  // The same layout as an image: print media, at 96 dpi (A4 at 10 mm margins is 718 × 1047 px).
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await send('Emulation.setDeviceMetricsOverride', { width: 760, height: 1090, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  const box = await evaluate(`(() => { const r = document.querySelector('.poster-sheet').getBoundingClientRect(); const q = document.querySelector('.poster-qr').getBoundingClientRect(); const h = getComputedStyle(document.querySelector('.poster-headline')).fontSize; return { w: r.width, h: r.height, qr: q.width, headline: h }; })()`);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, `OS98Poster-P${PAGE}-print.png`), Buffer.from(shot.result.data, 'base64'));
  const mm = (px) => ((px * 25.4) / 96).toFixed(1);
  console.log(`ok   P${PAGE} poster: sheet ${mm(box.w)} × ${mm(box.h)} mm, QR ${mm(box.qr)} mm, headline ${box.headline}`);
  console.log(`ok   wrote docs/screenshots/built/OS98Poster-P${PAGE}.pdf (${Math.round((pdf.result.data.length * 3) / 4 / 1024)} KB) and OS98Poster-P${PAGE}-print.png`);
} catch (error) {
  failed = true;
  console.log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  try {
    const browser = await fetch(`http://127.0.0.1:${DEBUG}/json/version`).then((r) => r.json());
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
process.exit(failed ? 1 : 0);
