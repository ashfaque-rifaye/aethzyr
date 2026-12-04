// Drill check in real headless Chrome: the "Light Up the Town" drill's how-to, brief and every
// control (Place QR poster, Run, Pause, Inject forged page, Reset, speed), then a full run to the
// results. Run after `npm run build`: node scripts/dev/drill-check.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4178;
const DEBUG = 9338;
const ORIGIN = `http://localhost:${PORT}`;
const PROFILE = join(ROOT, '.cache', 'chrome-drill');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const results = [];
const check = (good, message) => {
  results.push(good);
  console.log(`${good ? 'ok  ' : 'FAIL'} ${message}`);
};
async function waitFor(probe, ms, step = 200) {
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
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
let socket;
const errors = [];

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
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails?.exception?.description?.split('\n')[0] ?? 'exception');
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    }
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = ++nextId;
      pending.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const text = () => evaluate('document.body.innerText');
  const city = `document.querySelector('.city')`;
  const button = (label) => `[...${city}.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(label)}))`;
  const click = (label) => evaluate(`(() => { const b = ${button(label)}; if (!b || b.disabled) return false; b.click(); return true; })()`);
  const clickMap = (fx, fy) =>
    evaluate(`(() => { const c = ${city}.querySelector('canvas'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * ${fx}, clientY: r.top + r.height * ${fy} })); return true; })()`);
  const clock = () => evaluate(`(${city}.innerText.match(/T\\+(\\d\\d):(\\d\\d)/) || []).slice(1).join(':')`);
  await send('Page.enable');
  await send('Runtime.enable');

  await send('Page.navigate', { url: `${ORIGIN}/?screen=OS98Drill` });
  check(!!(await waitFor(() => evaluate(`!!${city}`), 15000)), 'the Haunted City opens on a fresh drill');
  check(!!(await waitFor(async () => (await text()).includes('Got it'), 5000)), 'first visit: the 3-step how-to shows');
  const steps = await evaluate(`[...document.querySelectorAll('.city-howto li strong')].map((s) => s.textContent).join(' | ')`);
  check(steps === 'Place posters. | Press Run. | Watch the reach.', `how-to steps: ${steps}`);
  await evaluate(`[...document.querySelectorAll('.city-howto button')][0].click()`);
  await sleep(300);
  check(!(await text()).includes('Got it') && (await text()).includes('The town is dark.'), '"Got it" closes it, and the plain brief shows at the start');

  await send('Page.navigate', { url: `${ORIGIN}/?screen=OS98Drill` });
  await waitFor(() => evaluate(`!!${city}`), 15000);
  await sleep(500);
  check(!(await text()).includes('Got it'), 'second visit: no how-to');

  check(await click('Place QR poster'), 'Place QR poster arms poster mode');
  check((await evaluate(`${button('Place QR poster')}.getAttribute('aria-pressed')`)) === 'true', 'poster mode is shown as pressed');
  await clickMap(0.3, 0.4);
  await clickMap(0.55, 0.5);
  await clickMap(0.7, 0.3);
  await sleep(200);
  const posterButton = await evaluate(`${button('Place QR poster')}.textContent + (${button('Place QR poster')}.disabled ? ' (disabled)' : '')`);
  check(/\(0\).*disabled/.test(posterButton), `three clicks place all three posters: "${posterButton}"`);

  check(await click('Run'), 'Run starts the clock');
  await sleep(1500);
  const t1 = await clock();
  check(t1 !== '' && t1 !== '00:00', `the clock moves: T+${t1}`);
  check(!(await text()).includes('The town is dark.'), 'the brief goes away once the drill runs');
  check(await click('Pause'), 'Pause');
  const t2 = await clock();
  await sleep(1000);
  check((await clock()) === t2, `Pause holds the clock at T+${t2}`);

  check(await click('Inject forged page'), 'Inject forged page arms it');
  check((await text()).includes('Click the map to inject'), 'the button asks for a map click');
  await clickMap(0.5, 0.6);
  check(!!(await waitFor(async () => (await text()).includes('A forged P300 arrived'), 3000)), 'a map click injects it, and Signal Integrity reports it rejected');

  check(await click('Reset'), 'Reset');
  await sleep(300);
  check((await clock()) === '00:00' && (await evaluate(`${button('Place QR poster')}.textContent`)).includes('(3)'), 'Reset puts the clock at T+00:00 and gives the three posters back');

  await evaluate(`(() => { const s = ${city}.querySelector('select'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, '60'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await click('Place QR poster');
  await clickMap(0.3, 0.4);
  await clickMap(0.55, 0.5);
  await clickMap(0.7, 0.3);
  await click('Run');
  check(!!(await waitFor(async () => (await text()).includes('How the score works'), 15000)), 'at 60× the drill ends and the results open');
  const explain = await evaluate(`document.querySelector('.challenge-explain')?.innerText ?? ''`);
  check(/residents/.test(explain) && /★★★/.test(explain), `the results explain the score: "${explain.slice(0, 90)}…"`);
  check(!!(await evaluate(`[...document.querySelectorAll('.os98-title-text')].some((t) => t.textContent.includes('Light Up the Town: 90-second drill'))`)), 'the results window is titled "Light Up the Town: 90-second drill"');
  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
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
console.log(failed === 0 ? 'drill check: every control works and the results explain the score.' : `drill check: ${failed} problem(s).`);
process.exitCode = failed === 0 ? 0 : 1;
