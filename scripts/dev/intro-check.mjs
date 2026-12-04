// Intro check in real headless Chrome: the full intro on the first visit, the 2-second version
// after, skipping by key and by click, the still card with reduced motion, and the boot screen
// straight after. Run after `npm run build`: node scripts/dev/intro-check.mjs
import { reporter, sleep, withChrome } from './lib/chrome.mjs';

const { check, failed } = reporter();
const kind = (b) => b.evaluate(`(document.querySelector('.intro')?.className.match(/intro--(full|short|still)/) || [])[1] || 'none'`);

await withChrome({ port: 4179, debug: 9339, name: 'intro' }, async (b) => {
  await b.size(1440, 900);
  await b.navigate('/', 400);
  check((await kind(b)) === 'full', 'first visit: the full intro plays');
  const label = await b.text();
  check(label.includes('DEMO / FICTION') && label.includes('press any key to skip'), 'the DEMO / FICTION label and "press any key to skip" are on screen');
  check(!!(await b.shows('Searching for a signal...', 4000)), 'it types "Searching for a signal..."');
  check(!!(await b.shows('SIGNAL FOUND', 9000)), 'then "SIGNAL FOUND"');
  check(!!(await b.shows('PRESS START', 4000)), 'after about 10 seconds the boot screen opens');
  const warm = await b.evaluate(`performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /pages\\/p300\\.json|ggwave|qrdraw/.test(n)).length`);
  check(warm >= 3, `the app preloaded during the intro (edition, sound modem, QR chunks: ${warm} files)`);

  await b.navigate('/', 400);
  check((await kind(b)) === 'short', 'second visit: the 2-second version');
  check(!!(await b.shows('PRESS START', 3500)), 'which ends in the boot screen');

  await b.navigate('/', 400);
  await b.key('a');
  await sleep(300);
  check((await kind(b)) === 'none' && (await b.text()).includes('PRESS START'), 'any key skips it');
  await b.navigate('/', 400);
  await b.clickAt(700, 400);
  await sleep(300);
  check((await kind(b)) === 'none' && (await b.text()).includes('PRESS START'), 'a click skips it');

  await b.navigate('/', 400);
  await b.evaluate(`[...document.querySelectorAll('.intro-sound')][0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
  await sleep(300);
  check((await kind(b)) !== 'none' && (await b.evaluate(`document.querySelector('.intro-sound').getAttribute('aria-pressed')`)) === 'true', 'the sound button turns the hum on without skipping');

  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await b.evaluate(`localStorage.removeItem('ghost-signal:intro-seen'), true`);
  await b.navigate('/', 300);
  check((await kind(b)) === 'still', 'reduced motion, even on a first visit: a still title card');
  check((await b.evaluate(`!document.querySelector('.intro-static, .intro-bands, .intro-flicker, .intro-reveal')`)) === true, 'with no static, bands or flicker');
  check(!!(await b.shows('PRESS START', 3500)), 'for 2 seconds, then the boot screen');
  await b.send('Emulation.setEmulatedMedia', { features: [] });

  await b.navigate('/?screen=OS98', 1500);
  check((await kind(b)) === 'none', 'deep links skip the intro');
  await b.size(390, 844);
  await b.evaluate(`localStorage.removeItem('ghost-signal:intro-seen'), true`);
  await b.navigate('/', 400);
  check((await kind(b)) === 'full' && (await b.evaluate(`!!document.querySelector('.intro--phone')`)), 'on a phone the intro plays full screen');
  await b.key('Escape');
  await sleep(300);
  check((await b.text()).includes('GHOSTPILOT') || (await b.evaluate(`!!document.querySelector('.pilot')`)), 'and leads to GhostPilot');
  check(b.errors.length === 0, `no console errors${b.errors.length ? ': ' + b.errors.join(' | ') : ''}`);
});

console.log(failed() === 0 ? 'intro check: plays, skips, shortens, and stays still with reduced motion.' : `intro check: ${failed()} problem(s).`);
process.exitCode = failed() === 0 ? 0 : 1;
