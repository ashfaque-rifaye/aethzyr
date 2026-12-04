// Ghost Broadcast check in real headless Chrome: the app is in all three menus and at
// ?screen=Broadcast; channel 1 changes page every 8 s with the seal line; channel 2 shows the title
// card, the newsreader and the ticker; channel 3 shows the test card with the tone off; screenshots
// of each channel. Run after `npm run build`: node scripts/dev/broadcast-check.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reporter, ROOT, sleep, withChrome } from './lib/chrome.mjs';

const { check, failed } = reporter();
const out = join(ROOT, 'docs', 'screenshots', 'built');
mkdirSync(out, { recursive: true });

await withChrome({ port: 4180, debug: 9340, name: 'broadcast' }, async (b) => {
  await b.size(1440, 900);
  await b.navigate('/?screen=Broadcast', 2500);
  const app = `document.querySelector('.broadcast')`;
  check(!!(await b.evaluate(`!!${app}`)), '?screen=Broadcast opens Ghost Broadcast on GhostOS 98');
  check((await b.text()).includes('Seal checked'), 'channel 1 shows the seal line');
  const pageNo = () => b.evaluate(`(document.querySelector('.broadcast-info')?.innerText.match(/Page (\\d+)/) || [])[1] || ''`);
  const first = await pageNo();
  writeFileSync(join(out, 'Broadcast-ch1.png'), await b.screenshot());
  await sleep(8600);
  const second = await pageNo();
  check(first !== '' && second !== '' && first !== second, `after 8 s the carousel moved on (P${first} → P${second})`);

  await b.click('2 · News', app);
  await sleep(300);
  check((await b.text()).includes('GHOST SIGNAL NEWS'), 'channel 2 opens on the original title card');
  await sleep(2600);
  check((await b.evaluate(`!!document.querySelector('.broadcast-news')`)) && (await b.evaluate(`!!document.querySelector('.broadcast-ticker')`)), 'then the newsreader line and the ticker');
  check((await b.text()).includes('THIS IS GHOST SIGNAL'), 'the newsreader shows the on-air script (ICAO spelling)');
  writeFileSync(join(out, 'Broadcast-ch2.png'), await b.screenshot());

  await b.click('3 · Test card', app);
  await sleep(700);
  check((await b.evaluate(`!!document.querySelector('.broadcast-testcard [role="img"]')`)) && (await b.text()).includes('Tone off'), 'channel 3: the test card, with the tone off');
  writeFileSync(join(out, 'Broadcast-ch3.png'), await b.screenshot());

  await b.navigate('/?screen=OS98Start', 1500);
  check((await b.text()).includes('Ghost Broadcast'), 'it is in the Haunt menu');
  await b.navigate('/?screen=OSPhantom', 1500);
  await b.evaluate(`document.querySelector('.p8-ghost')?.click(), true`);
  await sleep(300);
  check((await b.evaluate(`[...document.querySelectorAll('.p8-menu button')].some((x) => x.textContent.includes('Ghost Broadcast'))`)) === true, 'it is in the Phantom ghost menu');
  await b.size(390, 844);
  await b.navigate('/?screen=PDAHome', 1500);
  check((await b.text()).toUpperCase().includes('GHOST BROADCAST'), 'it is on the GhostPilot launcher');
  await b.navigate('/?screen=PDABroadcast', 2000);
  writeFileSync(join(out, 'PDABroadcast.png'), await b.screenshot());
  check(!!(await b.evaluate(`!!document.querySelector('.broadcast--pilot')`)), '?screen=PDABroadcast opens it on GhostPilot');
  check(b.errors.length === 0, `no console errors${b.errors.length ? ': ' + b.errors.join(' | ') : ''}`);
});

console.log(failed() === 0 ? 'broadcast check: all three channels work, and the app is in every menu.' : `broadcast check: ${failed()} problem(s).`);
process.exitCode = failed() === 0 ? 0 : 1;
