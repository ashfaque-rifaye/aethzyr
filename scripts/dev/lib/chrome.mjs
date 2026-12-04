// Shared helper for the headless-Chrome checks in scripts/dev/: starts `vite preview` on the built
// app and a fresh Chrome profile, and gives a small DevTools-protocol client. No extra packages.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function waitFor(probe, ms, step = 200) {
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

/**
 * Run `fn(browser)` against the built app; `origin` may point at a live site instead of a preview.
 * The Chrome profile starts empty and is deleted afterwards, unless `fresh: false` (reuse the last
 * one, with its service worker and caches) or `keep: true` (leave it for the next run).
 */
export async function withChrome({ port, debug, name, origin: liveOrigin, chromeArgs = [], fresh = true, keep = false }, fn) {
  const origin = liveOrigin ?? `http://localhost:${port}`;
  const profile = join(ROOT, '.cache', `chrome-${name}`);
  if (fresh) rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const server = liveOrigin
    ? null
    : spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(port), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', ...chromeArgs, 'about:blank'], { stdio: 'ignore' });
  let socket;
  try {
    if (!(await waitFor(() => fetch(`${origin}/`).then((r) => r.ok), 20000))) throw new Error(`${origin} did not answer`);
    const pages = await waitFor(
      () => fetch(`http://127.0.0.1:${debug}/json/list`).then((r) => r.json()).then((list) => list.filter((t) => t.type === 'page')).then((list) => (list.length ? list : null)),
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
        errors.push(message.params.exceptionDetails?.exception?.description?.split('\n')[0] ?? message.params.exceptionDetails?.text ?? 'exception');
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        errors.push(message.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 240));
      } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        errors.push(`${message.params.entry.text} ${message.params.entry.url ?? ''}`.slice(0, 240));
      }
    };
    const send = (method, params = {}) =>
      new Promise((done) => {
        const id = ++nextId;
        pending.set(id, done);
        socket.send(JSON.stringify({ id, method, params }));
      });
    const evaluate = async (expression) => {
      const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description?.split('\n')[0] ?? 'evaluate failed');
      return reply.result?.result?.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    const browser = {
      origin,
      errors,
      send,
      evaluate,
      text: () => evaluate('document.body ? document.body.innerText : ""'),
      shows: (needle, ms = 15000) => waitFor(async () => (await browser.text()).includes(needle), ms),
      navigate: async (path, settle = 600) => {
        errors.length = 0;
        await send('Page.navigate', { url: path.startsWith('http') ? path : `${origin}${path}` });
        await sleep(settle);
      },
      size: (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 }),
      key: async (key) => {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key.length === 1 ? key : undefined });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key });
      },
      clickAt: async (x, y) => {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      },
      /** Click the first visible button whose text (or aria-label) contains `label`, inside `scope`. */
      click: (label, scope = 'document') =>
        evaluate(`(() => {
          const wanted = ${JSON.stringify(label)};
          const all = [...(${scope}).querySelectorAll('button, [role="button"], a, summary')];
          const name = (b) => (b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '');
          const el = all.find((b) => name(b).includes(wanted) && b.offsetParent !== null && !b.disabled);
          if (!el) return false;
          el.click();
          return true;
        })()`),
      screenshot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'),
      stopServer: () => server?.kill(),
    };
    return await fn(browser);
  } finally {
    try {
      const version = await fetch(`http://127.0.0.1:${debug}/json/version`).then((r) => r.json());
      const control = new WebSocket(version.webSocketDebuggerUrl);
      await new Promise((ready) => (control.onopen = ready));
      control.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
      await sleep(800);
    } catch {
      // already closed
    }
    socket?.close();
    server?.kill();
    chrome.kill();
    await sleep(keep ? 1500 : 500);
    try {
      if (!keep) rmSync(profile, { recursive: true, force: true });
    } catch {
      // Chrome may still hold a file for a moment; .cache/ is git-ignored.
    }
  }
}

/** A tiny pass/fail reporter. */
export function reporter() {
  const results = [];
  return {
    check(good, message) {
      results.push(Boolean(good));
      console.log(`${good ? 'ok  ' : 'FAIL'} ${message}`);
      return Boolean(good);
    },
    failed: () => results.filter((good) => !good).length,
  };
}
