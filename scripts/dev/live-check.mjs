// Live-site check in real headless Chrome: the deployed copy serves the service worker with
// no-cache, the four key deep links load (OSBoot, OS98 and Broadcast on the desktop, PDAListen on a
// phone) with no console errors, the sound modem decodes a signed P300 on the live site, and the
// service worker installs. Then Chrome restarts with the same profile and every hostname made
// unresolvable (airplane mode for the whole browser, the service worker included), and the demo
// must still work from the cache.
// Usage: node scripts/dev/live-check.mjs [https://aethzyr.vercel.app]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reporter, ROOT, sleep, waitFor, withChrome } from './lib/chrome.mjs';

const LIVE = (process.argv[2] ?? 'https://aethzyr.vercel.app').replace(/\/$/, '');
const { check, failed } = reporter();
const out = join(ROOT, 'docs', 'screenshots', 'live');
mkdirSync(out, { recursive: true });
const MEDIA = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];

// Headers, straight from the host.
const sw = await fetch(`${LIVE}/sw.js`);
check(sw.ok && /no-cache/.test(sw.headers.get('cache-control') ?? ''), `/sw.js is served with Cache-Control: ${sw.headers.get('cache-control')}`);
const html = await fetch(`${LIVE}/?screen=OS98`).then((r) => r.text());
check(html.includes('<title>Aethzyr · Ghost Signal</title>'), 'a /?screen= deep link is answered with the app page');

const SCREENS = [
  { screen: 'OSBoot', size: [1440, 900], ready: `document.body.innerText.includes('PRESS START') && document.body.innerText.includes('AETHZYR')`, what: 'the VCR boot screen' },
  { screen: 'OS98', size: [1440, 900], ready: `!!document.querySelector('.os98-taskbar') && [...document.querySelectorAll('.os98-title-text')].some((t) => t.textContent.includes('Haunted City'))`, what: 'GhostOS 98 with the Haunted City' },
  { screen: 'Broadcast', size: [1440, 900], ready: `!!document.querySelector('.broadcast') && document.body.innerText.includes('Seal checked')`, what: 'Ghost Broadcast with a seal-checked page' },
  { screen: 'PDAListen', size: [390, 844], ready: `!!document.querySelector('.pilot') && document.body.innerText.includes('LISTEN NOW')`, what: 'GhostPilot, ready to listen' },
];

await withChrome({ debug: 9342, name: 'live', origin: LIVE, chromeArgs: MEDIA, keep: true }, async (b) => {
  // The intro plays only on a plain visit to /; deep links skip it.
  for (const { screen, size, ready, what } of SCREENS) {
    await b.size(size[0], size[1]);
    await b.navigate(`/?screen=${screen}`, 500);
    const loaded = !!(await waitFor(() => b.evaluate(ready), 20000));
    await sleep(1200);
    writeFileSync(join(out, `${screen}.png`), await b.screenshot());
    check(loaded && b.errors.length === 0, `${screen}: ${what}${b.errors.length ? ' · console: ' + b.errors.slice(0, 3).join(' | ') : ''}`);
  }
  check(!!(await waitFor(() => b.evaluate('!!navigator.serviceWorker.controller'), 20000)), 'the service worker installed and controls the page');
  const cached = await b.evaluate('caches.keys().then(async (keys) => { let n = 0; for (const k of keys) n += (await (await caches.open(k)).keys()).length; return n; })');
  check(cached >= 20, `the offline cache holds ${cached} files`);
  await b.navigate('/?screen=PDAListen&loopback=genuine', 500);
  check(!!(await b.shows('SEAL OK', 25000)), 'live: the sound modem (WASM) decodes the signed P300 and the seal check passes');
});

await withChrome(
  { debug: 9342, name: 'live', origin: LIVE, fresh: false, chromeArgs: [...MEDIA, '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] },
  async (b) => {
    await b.size(390, 844);
    // Proof the browser has no network: a host the service worker does not serve fails to load.
    await b.navigate('https://example.com/', 2500);
    const blocked = await b.evaluate(`location.href.startsWith('chrome-error') || !document.body || !document.body.innerText.includes('Example Domain')`);
    check(blocked, 'airplane mode: no hostname resolves any more');
    await b.navigate('/?screen=PDATelegram', 500);
    check(!!(await b.shows('FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P310', 20000)), 'offline: the app and the signed P300 telegram load from the cache');
    await b.click('One-phone test (loopback)');
    check(!!(await b.shows('SEAL OK', 25000)), 'offline: the modem decodes P300 and the seal check passes');
    await b.navigate('/?screen=PDAListen&loopback=forged', 500);
    check(!!(await b.shows('FORGED – REJECTED', 25000)), 'offline: a forged telegram is rejected');
    await b.size(1440, 900);
    await b.navigate('/?screen=OSAlert', 500);
    check(!!(await b.shows('CLEAR CHANNEL', 20000)), 'offline deep link: Clear Channel opens from the cached page');
  },
);

console.log(failed() === 0 ? `live check: ${LIVE} works, online and offline.` : `live check: ${failed()} problem(s).`);
process.exitCode = failed() === 0 ? 0 : 1;
