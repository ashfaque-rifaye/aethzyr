// Fit check in real headless Chrome (DevTools protocol, no extra packages). For each screen and
// window size it reports: page scrolling, text cut off by a clipping parent or the window edge,
// the smallest on-screen text size, and console errors; it also saves a screenshot.
// Run after `npm run build`:
//   node scripts/dev/fit-check.mjs [Screen ...] [--sizes 1366x768,1440x900] [--out docs/screenshots/fit]
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4177;
const DEBUG = 9337;
const ORIGIN = `http://localhost:${PORT}`;
const PROFILE = join(ROOT, '.cache', 'chrome-fit');
const MIN_TEXT_PX = 14;

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : fallback;
};
const sizes = flag('--sizes', '1366x768,1440x900,1920x1080,390x844')
  .split(',')
  .map((s) => s.split('x').map(Number));
const outDir = join(ROOT, flag('--out', 'docs/screenshots/fit'));
const wait = Number(flag('--wait', '2500'));
const screens = args.length > 0 ? args : ['OSBoot', 'OS98', 'OSPhantom'];
mkdirSync(outDir, { recursive: true });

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

// Runs in the page: what is cut off, what is too small, and whether the page scrolls.
const PROBE = `(() => {
  const view = { w: innerWidth, h: innerHeight };
  const stage = document.querySelector('.stage');
  const scale = stage ? new DOMMatrix(getComputedStyle(stage).transform).a : 1;
  const scrolls = document.documentElement.scrollWidth > view.w + 1 || document.documentElement.scrollHeight > view.h + 1;
  const texts = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[aria-hidden="true"], svg, script, style, .visually-hidden, option')) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!own) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    texts.push({ el, r, size: parseFloat(cs.fontSize) * (el.closest('.stage') ? scale : 1) });
  }
  const label = (el) => (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : el.tagName.toLowerCase()) + ' "' + el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
  const cut = [];
  for (const t of texts) {
    const r = t.r;
    let reachable = false;
    let clipped = '';
    for (let a = t.el.parentElement; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      const ar = a.getBoundingClientRect();
      const outside = r.left < ar.left - 1 || r.right > ar.right + 1 || r.top < ar.top - 1 || r.bottom > ar.bottom + 1;
      // Inside a box that scrolls (a window body, the GhostPilot LCD): reachable, not cut off.
      if (/auto|scroll/.test(cs.overflowX + cs.overflowY) && a.scrollHeight > a.clientHeight + 1 && outside) { reachable = true; break; }
      const clipX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
      const clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
      if ((clipX && (r.left < ar.left - 1 || r.right > ar.right + 1)) || (clipY && (r.top < ar.top - 1 || r.bottom > ar.bottom + 1))) { clipped = 'cut by ' + label(a).split(' "')[0] + ': ' + label(t.el); break; }
    }
    if (reachable) continue;
    if (clipped) cut.push(clipped);
    else if (r.left < -1 || r.top < -1 || r.right > view.w + 1 || r.bottom > view.h + 1) cut.push('off-window ' + label(t.el));
  }
  const small = texts.filter((t) => t.size < ${MIN_TEXT_PX} - 0.05).map((t) => t.size.toFixed(1) + 'px ' + label(t.el));
  const min = texts.length ? Math.min(...texts.map((t) => t.size)) : 0;
  return JSON.stringify({ scale: Math.round(scale * 1000) / 1000, scrolls, min: Math.round(min * 10) / 10, cut: [...new Set(cut)], small: [...new Set(small)] });
})()`;

rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(PROFILE, { recursive: true });
const server = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let socket;
let problems = 0;
const report = [];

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
  const errors = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails?.exception?.description?.split('\n')[0] ?? message.params.exceptionDetails?.text);
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      errors.push(`${message.params.entry.text} ${message.params.entry.url ?? ''}`.slice(0, 200));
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
  await send('Log.enable');

  for (const [w, h] of sizes) {
    const mobile = w < 768;
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    for (const screen of screens) {
      errors.length = 0;
      const url = screen.startsWith('/') ? `${ORIGIN}${screen}` : `${ORIGIN}/?screen=${screen}`;
      await send('Page.navigate', { url });
      await sleep(wait);
      const result = JSON.parse((await evaluate(PROBE)) ?? '{}');
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const name = `${screen.replace(/[^A-Za-z0-9]+/g, '_')}-${w}x${h}.png`;
      writeFileSync(join(outDir, name), Buffer.from(shot.result.data, 'base64'));
      const bad = result.scrolls || result.cut.length > 0 || result.small.length > 0 || errors.length > 0;
      if (bad) problems++;
      report.push(`${bad ? 'FAIL' : 'ok  '} ${screen} ${w}x${h} · scale ${result.scale} · min text ${result.min}px${result.scrolls ? ' · PAGE SCROLLS' : ''}`);
      for (const c of result.cut.slice(0, 12)) report.push(`       cut: ${c}`);
      if (result.cut.length > 12) report.push(`       … ${result.cut.length - 12} more cut`);
      for (const s of result.small.slice(0, 12)) report.push(`       small: ${s}`);
      if (result.small.length > 12) report.push(`       … ${result.small.length - 12} more small`);
      for (const e of [...new Set(errors)].slice(0, 6)) report.push(`       console: ${e}`);
    }
  }
} catch (error) {
  problems++;
  report.push(`FAIL error: ${error?.message ?? error}`);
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

console.log(report.join('\n'));
console.log(problems === 0 ? `fit check: every screen fits, nothing cut off, text ≥ ${MIN_TEXT_PX}px.` : `fit check: ${problems} screen(s) with problems.`);
process.exitCode = problems === 0 ? 0 : 1;
