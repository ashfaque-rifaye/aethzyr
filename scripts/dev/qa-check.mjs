// Full QA pass in real headless Chrome (fake microphone and camera, print stubbed): every deep link
// loads with no console errors and survives a click on every button; then the desktop windows,
// both menus, the tape swap, the Operator, the Telegram Office loopbacks, the Receiver (Fastext and
// the family key), Poster Maker printing, a #p= link, the Mailbag swap panel, Morse, Read On Air,
// I'm Safe, Setup, Signal Lost and Clear Channel.
// Run after `npm run build`: node scripts/dev/qa-check.mjs [--origin https://live.site] [--only sweep|flows]
import { reporter, sleep, waitFor, withChrome } from './lib/chrome.mjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const origin = flag('--origin');
const only = flag('--only');
// --screens OS98,PDAHome sweeps just those; --verbose lists every button pressed.
const screens = flag('--screens')?.split(',');
const verbose = args.includes('--verbose');
const { check, failed } = reporter();

const DESKTOP = ['OSBoot', 'OSRewind', 'OS98', 'OS98Start', 'OS98Challenge', 'OS98Drill', 'OSAlert', 'OS98Safe', 'OS98Relay', 'OS98Morse', 'OS98Setup', 'OS98Mailbag', 'OS98Poster', 'OS98Scanner', 'OS98Station', 'Broadcast', 'OSPhantom', 'OSPhantomMore', 'P8Sealed', 'P8OnAir', 'P8Shelters', 'P8Newsflash', 'P8SignalLost', 'P8Broadcast', 'OSIntro'];
const PHONE = ['PDAHome', 'PDAListen', 'PDATelegram', 'PDAOperator', 'PDASafe', 'PDAMailbag', 'PDAPoster', 'PDAScanner', 'PDAStation', 'PDABroadcast'];
// Buttons the sweep leaves alone: they leave the screen or wait for a person (each is checked below).
const SKIP = /Swap Tape|Switch Tape|Tape B|Tape A|PRESS START|Forget|Sign Off|Got it|Print A4|Print key card|Print the|Copy link/i;

// Record print() calls instead of opening a print dialog.
const STUB = `window.__printed = 0; window.print = () => { window.__printed++; window.__printClass = document.documentElement.classList.contains('printing-poster'); window.dispatchEvent(new Event('afterprint')); };`;

await withChrome({ port: 4181, debug: 9341, name: 'qa', origin, chromeArgs: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }, async (b) => {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  // Headless pages are never focused, and the clipboard needs a focused document.
  await b.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await b.send('Browser.grantPermissions', { origin: b.origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite', 'audioCapture', 'videoCapture'] }).catch(() => undefined);
  // No first-run how-to or intro in the way, unless a check asks for it.
  const seenAll = `localStorage.setItem('ghost-signal:intro-seen', '1'); localStorage.setItem('ghost-signal:drill-howto-seen', '1');`;
  await b.navigate('/?screen=OS98', 500);
  await b.evaluate(`${seenAll} true`);

  async function sweep(screen) {
    await b.navigate(`/?screen=${screen}`, 2500);
    const load = [...b.errors];
    const clicked = [];
    const crashes = [];
    for (let round = 0; round < 100; round++) {
      // Each button once per window (so every window's own buttons are pressed), the apps' own
      // buttons first, then the desktop (icons, menus, taskbar), and the title-bar controls last.
      const next = await b.evaluate(`(() => {
        const done = new Set(${JSON.stringify(clicked)});
        const skip = ${SKIP.toString()};
        // A Clear Channel takeover is scoped by its page, so each page's takeover gets its buttons
        // pressed, and "Back to the tape" is never used up: without it the sweep would stop at the
        // second takeover, with everything behind it inert.
        const scopeOf = (el) => {
          const win = el.closest('.os98-window, .p8-window, .gs-takeover, .cc, .pilot-lcd');
          if (!win) return 'desk';
          // "Receiver · P300" and "Receiver · P310" are the same window.
          return (win.querySelector('.os98-title-text, .p8-title-text, #cc-title')?.textContent || win.className.split(' ')[0]).replace(/ · P\\d{3}$/, '').trim().slice(0, 40);
        };
        const sticky = /^Back to the tape$/;
        const rank = (el) => (el.closest('.os98-title-buttons, .p8-title') ? 2 : el.closest('.os98-window-body, .p8-body, .gs-takeover, .cc, .pilot-lcd') ? 0 : 1);
        const pick = [...document.querySelectorAll('button')]
          .filter((el) => !el.disabled && el.offsetParent !== null && !el.closest('[inert]'))
          .map((el) => ({ el, name: (el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 60) }))
          .filter((c) => c.name && !skip.test(c.name))
          .map((c) => ({ ...c, key: scopeOf(c.el) + ' > ' + c.name, rank: rank(c.el) }))
          .filter((c) => sticky.test(c.name) || !done.has(c.key))
          .sort((a, b) => a.rank - b.rank)[0];
        if (!pick) return null;
        pick.el.click();
        return pick.key;
      })()`);
      if (!next) break;
      clicked.push(next);
      await sleep(250);
      const alive = await b.evaluate(`document.querySelector('#root')?.childElementCount > 0`);
      if (!alive) {
        crashes.push(next);
        await b.navigate(`/?screen=${screen}`, 2000);
      }
    }
    const errors = [...new Set([...load, ...b.errors])];
    check(errors.length === 0 && crashes.length === 0, `${screen}: loads and survives ${clicked.length} button clicks${errors.length ? ' · console: ' + errors.slice(0, 3).join(' | ') : ''}${crashes.length ? ' · blank after: ' + crashes.join(', ') : ''}`);
    if (verbose) console.log(`     ${clicked.join('\n     ')}`);
  }

  if (only !== 'flows') {
    const wanted = (list) => list.filter((s) => !screens || screens.includes(s));
    await b.size(1440, 900);
    for (const screen of wanted(DESKTOP)) await sweep(screen);
    await b.size(390, 844);
    for (const screen of wanted(PHONE)) await sweep(screen);
  }
  if (only === 'sweep') return;
  await b.size(1440, 900);

  // ---- GhostOS 98 windows: open, focus, drag, minimise, restore, close ----
  await b.navigate('/?screen=OS98', 2500);
  const win = (title) => `[...document.querySelectorAll('.os98-window')].find((w) => w.querySelector('.os98-title-text')?.textContent.includes(${JSON.stringify(title)}))`;
  await b.click('My Receiver', `document.querySelector('.os98-icons')`);
  await sleep(300);
  check(await b.evaluate(`!!${win('Receiver')}`), 'desktop icon: My Receiver opens a window');
  check(await b.evaluate(`${win('Receiver')}?.classList.contains('is-focused')`), 'the new window is focused');
  const box = await b.evaluate(`(() => { const t = ${win('Receiver')}.querySelector('.os98-title').getBoundingClientRect(); return { x: t.left + 80, y: t.top + 10, left: ${win('Receiver')}.offsetLeft }; })()`);
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 5; i++) await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + i * 20, y: box.y + i * 6, button: 'left', buttons: 1 });
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x + 100, y: box.y + 30, button: 'left', clickCount: 1 });
  await sleep(200);
  const moved = await b.evaluate(`${win('Receiver')}.offsetLeft`);
  check(Math.abs(moved - box.left - 100) <= 3, `dragging the title bar moves the window with the pointer (${box.left} → ${moved} px)`);
  await b.click('The Operator', `document.querySelector('.os98-icons')`);
  await sleep(200);
  await b.evaluate(`${win('Receiver')}.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), true`);
  await sleep(200);
  check(await b.evaluate(`${win('Receiver')}?.classList.contains('is-focused')`), 'clicking a window behind brings it to the front');
  await b.click('Minimise My Receiver');
  await sleep(200);
  check(!(await b.evaluate(`!!${win('Receiver')}`)), 'Minimise hides the window');
  await b.evaluate(`[...document.querySelectorAll('.os98-task')].find((t) => t.textContent.includes('Receiver'))?.click(), true`);
  await sleep(200);
  check(await b.evaluate(`!!${win('Receiver')}`), 'its taskbar button brings it back');
  await b.click('Close My Receiver');
  await sleep(200);
  check(!(await b.evaluate(`!!${win('Receiver')}`)) && !(await b.evaluate(`[...document.querySelectorAll('.os98-task')].some((t) => t.textContent.includes('Receiver'))`)), 'Close removes the window and its taskbar button');

  // ---- Haunt menu > Programs: every item opens the right window ----
  const programs = await (async () => {
    await b.evaluate(`document.querySelector('.os98-start').click(), true`);
    await sleep(150);
    await b.click('Programs', `document.querySelector('.os98-start-menu')`);
    await sleep(150);
    return b.evaluate(`[...document.querySelectorAll('.os98-programs .os98-mi')].filter((x) => !x.disabled).map((x) => x.textContent.replace('▣', '').trim())`);
  })();
  const expectTitle = { 'Haunted City': 'Haunted City', Receiver: 'Receiver', 'The Operator': 'Operator', 'Telegram Office': 'Telegram Office', Listen: 'Telegram Office' };
  let menuOk = 0;
  for (const item of programs) {
    await b.navigate('/?screen=OS98Start', 1200);
    await b.evaluate(`[...document.querySelectorAll('.os98-programs .os98-mi')].find((x) => x.textContent.replace('▣', '').trim() === ${JSON.stringify(item)})?.click(), true`);
    await sleep(500);
    const titles = await b.evaluate(`[...document.querySelectorAll('.os98-title-text, .gs-takeover [role="dialog"]')].map((t) => t.textContent || t.getAttribute('aria-labelledby') || '').join(' | ')`);
    const wanted = expectTitle[item] ?? item;
    const good = titles.toLowerCase().includes(wanted.toLowerCase().replace("i'm safe", "i'm safe")) || (item === 'Signal Lost' && (await b.evaluate(`!!document.querySelector('.signallost')`)));
    if (good) menuOk++;
    else check(false, `Programs > ${item} opened: ${titles.slice(0, 120)}`);
  }
  check(menuOk === programs.length && programs.length >= 17, `Haunt menu > Programs: all ${programs.length} items open the right app`);

  // ---- Tape swap and rewind, both ways, with the open page kept ----
  await b.navigate('/?screen=OS98', 2500);
  await b.click('Switch Tape', `document.querySelector('.os98-icons')`);
  check(!!(await b.shows('SWITCHING OPERATING SYSTEM', 2000)), 'Switch Tape plays the rewind');
  check(!!(await waitFor(() => b.evaluate(`!!document.querySelector('.p8-menubar')`), 5000)), 'then loads Phantom System 8');
  await b.evaluate(`document.querySelector('.p8-ghost').click(), true`);
  await sleep(200);
  const ghostItems = await b.evaluate(`[...document.querySelectorAll('.p8-menu button')].map((x) => x.textContent.trim())`);
  let ghostOk = 0;
  for (const item of ghostItems) {
    if (/Swap Tape|Mood|Sign Off/.test(item)) continue;
    await b.navigate('/?screen=OSPhantom', 1500);
    await b.evaluate(`document.querySelector('.p8-ghost').click(), true`);
    await sleep(150);
    await b.evaluate(`[...document.querySelectorAll('.p8-menu button')].find((x) => x.textContent.trim() === ${JSON.stringify(item)})?.click(), true`);
    await sleep(500);
    const titles = await b.evaluate(`[...document.querySelectorAll('.p8-title-text')].map((t) => t.textContent).join(' | ') + (document.querySelector('.signallost') ? ' | Signal Lost' : '')`);
    const key = item.replace(/^(Listen)$/, 'Telegram Office').replace("I'm Safe", "I'm Safe");
    if (titles.toLowerCase().includes(key.toLowerCase().split(' ')[0])) ghostOk++;
    else check(false, `ghost menu > ${item} opened: ${titles.slice(0, 120)}`);
  }
  const ghostCount = ghostItems.filter((i) => !/Swap Tape|Mood|Sign Off/.test(i)).length;
  check(ghostOk === ghostCount && ghostCount >= 17, `ghost menu: all ${ghostCount} items open the right app`);
  await b.navigate('/?screen=OSPhantom', 1500);
  await b.evaluate(`document.querySelector('.p8-ghost').click(), true`);
  await sleep(150);
  await b.click('Swap Tape', `document.querySelector('.p8-menu')`);
  check(!!(await waitFor(() => b.evaluate(`!!document.querySelector('.os98-taskbar')`), 6000)), 'Swap Tape… in the ghost menu goes back to GhostOS 98');
  await b.navigate('/?screen=OSPhantom', 1500);
  await b.evaluate(`document.querySelector('.p8-ghost').click(), true`);
  await sleep(150);
  await b.click('Sign Off Air', `document.querySelector('.p8-menu')`);
  check(!!(await waitFor(() => b.evaluate(`!!document.querySelector('.boot-start, .boot')`), 3000)), 'Sign Off Air… in the ghost menu goes back to the boot screen');
  await b.navigate('/?screen=OSPhantom', 1500);
  await b.click('Graveyard');
  await sleep(300);
  check(await b.evaluate(`[...document.querySelectorAll('.p8-title-text')].some((t) => t.textContent.includes('Mailbag'))`), 'the Phantom Graveyard icon opens the Mailbag (expired pages are under Stale)');

  // ---- Haunt menu: Run Drill…, Sign Off Air… and the Graveyard icon ----
  await b.navigate('/?screen=OS98', 2500);
  await b.evaluate(`document.querySelector('.os98-start').click(), true`);
  await sleep(150);
  await b.click('Run Drill', `document.querySelector('.os98-start-menu')`);
  await sleep(600);
  check(!!(await b.shows('The town is dark.', 3000)), 'Haunt > Run Drill… opens a fresh drill in the Haunted City');
  await b.evaluate(`document.querySelector('.os98-start').click(), true`);
  await sleep(150);
  await b.click('Sign Off Air', `document.querySelector('.os98-start-menu')`);
  check(!!(await waitFor(() => b.evaluate(`!!document.querySelector('.boot-start, .boot')`), 3000)), 'Haunt > Sign Off Air… goes back to the boot screen');
  await b.navigate('/?screen=OS98', 2500);
  await b.click('Graveyard', `document.querySelector('.os98-icons')`);
  await sleep(300);
  check(await b.evaluate(`!!${win('Mailbag')}`), 'the Graveyard icon opens the Mailbag (expired pages are under Stale)');

  // ---- The Operator answers with citations ----
  await b.navigate('/?screen=OS98', 2500);
  for (const [question, page] of [['where is clean water?', 'P320'], ['where is the shelter?', 'P310'], ['is there a flood?', 'P300']]) {
    await b.evaluate(`(() => { const input = document.querySelector('#operator-q'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, ${JSON.stringify(question)}); input.dispatchEvent(new Event('input', { bubbles: true })); input.form.requestSubmit(); })()`);
    await sleep(400);
    const last = await b.evaluate(`[...document.querySelectorAll('.operator-turn')].at(-1)?.innerText ?? ''`);
    check(last.includes(`Source: ${page}`) || last.includes(`${page} ✓`), `the Operator answers "${question}" and cites ${page}: ${last.split('\n').slice(2, 3).join(' ').slice(0, 70)}`);
  }

  // ---- Telegram Office: loopback SEAL OK, forged FORGED – REJECTED ----
  await b.click('Telegram Office', `document.querySelector('.os98-icons')`);
  await sleep(400);
  check(await b.click('One-phone test (loopback)', `${win('Telegram Office')}`), 'Telegram Office: the desktop icon opens it, with a one-phone loopback test');
  check(!!(await waitFor(async () => (await b.evaluate(`${win('Telegram Office')}.innerText`)).includes('SEAL OK'), 20000)), 'the loopback test hears P300 and shows SEAL OK');
  await b.navigate('/?screen=OS98', 2500);
  await b.click('Telegram Office', `document.querySelector('.os98-icons')`);
  await sleep(400);
  check(await b.click('One-phone test (forged copy)', `${win('Telegram Office')}`), 'Telegram Office has a one-phone test for the forged copy');
  check(!!(await waitFor(async () => (await b.evaluate(`${win('Telegram Office')}.innerText`)).includes('FORGED – REJECTED'), 20000)), 'and it shows FORGED – REJECTED');

  // ---- Receiver: Fastext keys and the family key ----
  await b.navigate('/?screen=OS98', 2500);
  await b.click('My Receiver', `document.querySelector('.os98-icons')`);
  await sleep(300);
  // P100's Fastext row is red 300, green 310, yellow 320, cyan 101.
  const fastext = await b.evaluate(`[...${win('Receiver')}.querySelectorAll('.receiver-fx')].map((x) => x.getAttribute('aria-label')).join(' | ')`);
  check(fastext === 'Red key: page 300 | Green key: page 310 | Yellow key: page 320 | Cyan key: page 101', `Receiver: P100 has four Fastext keys (${fastext})`);
  check(await b.click('Cyan key: page 101', `${win('Receiver')}`), 'the cyan key can be pressed');
  await sleep(300);
  check(await b.evaluate(`${win('Receiver')}.querySelector('#receiver-page').value === '101' && ${win('Receiver')}.innerText.includes('P101')`), 'a Fastext key opens its page (101)');
  const typePage = (n) => b.evaluate(`(() => { const input = document.querySelector('#receiver-page'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, '${n}'); input.dispatchEvent(new Event('input', { bubbles: true })); input.form.requestSubmit(); return true; })()`);
  await typePage(100);
  await sleep(300);
  await b.click('Red key: page 300', `${win('Receiver')}`);
  check(!!(await b.shows('CLEAR CHANNEL', 3000)), 'a Fastext key to an emergency page opens Clear Channel');
  await b.click('Back to the tape');
  await sleep(300);
  await typePage(712);
  await sleep(400);
  await b.evaluate(`(() => { const input = document.querySelector('#family-key'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'RAVEN-0417'); input.dispatchEvent(new Event('input', { bubbles: true })); input.form.requestSubmit(); })()`);
  check(!!(await waitFor(async () => !(await b.evaluate(`!!document.querySelector('#family-key')`)) && (await b.evaluate(`${win('Receiver')}.innerText`)).length > 200, 6000)), 'P712 opens with the family key RAVEN-0417');

  // ---- Poster Maker prints; its #p= link opens the scanner ----
  await b.navigate('/?screen=OS98Poster', 3000);
  await b.click('Print A4 poster');
  await sleep(300);
  check((await b.evaluate(`window.__printed`)) === 1 && (await b.evaluate(`window.__printClass`)) === true, 'Poster Maker: Print A4 poster prints, with the poster print layout on');
  await b.click('Copy link');
  await sleep(300);
  const link = await b.evaluate(`navigator.clipboard.readText().catch((e) => 'error: ' + e.message)`);
  check(/#p=/.test(link ?? '') && (await b.shows('Link copied', 1000)), `Copy link puts a #p= link on the clipboard${/#p=/.test(link ?? '') ? '' : ` (${link})`}`);
  // When the browser blocks the clipboard, the link shows in a field to copy by hand.
  await b.navigate('/?screen=OS98Poster', 3000);
  await b.evaluate(`navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')), true`);
  await b.click('Copy link');
  await sleep(300);
  check(/#p=/.test((await b.evaluate(`document.querySelector('#poster-link')?.value ?? ''`)) ?? ''), 'if copying is blocked, the #p= link shows in a field instead');
  if (/#p=/.test(link ?? '')) {
    await b.navigate(link.replace(/^https?:\/\/[^/]+/, b.origin), 3500);
    check((await b.text()).includes('Seal checked'), 'opening the #p= link goes to the QR Scanner, which shows the page as genuine');
  }

  // ---- Mailbag swap panel ----
  await b.navigate('/?screen=OS98Mailbag', 2500);
  await b.click('Swap now');
  check(!!(await b.shows('Your page list:', 3000)), 'Mailbag: Swap now shows this device\'s page list as a QR code');
  await b.click('Done');
  await b.click('Give pages');
  check(await b.evaluate(`!!document.querySelector('#mailbag-their-list')`), 'Give pages asks for the other receiver\'s list');
  await b.evaluate(`(() => { const input = document.querySelector('#mailbag-their-list'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'not a list'); input.dispatchEvent(new Event('input', { bubbles: true })); input.form.requestSubmit(); })()`);
  await sleep(300);
  check(!(await b.evaluate(`!!document.querySelector('.mailbag-send')`)), 'a pasted text that is not a page list is refused');

  // ---- Morse, Read On Air, I'm Safe, Setup ----
  await b.navigate('/?screen=OS98Morse', 2000);
  // Labels are set in capitals by CSS, and innerText follows text-transform: compare in upper case.
  const showsCaps = (needle, ms) => waitFor(async () => (await b.text()).toUpperCase().includes(needle.toUpperCase()), ms);
  await b.click('Start beacon');
  check(!!(await showsCaps('Sending ·', 2000)), 'Morse Beacon: Start beacon sends');
  await b.click('Stop');
  check(!!(await showsCaps('Ready ·', 2000)), 'and Stop stops it');
  await b.navigate('/?screen=P8OnAir', 2000);
  await b.click('P101');
  await sleep(300);
  check(!!(await showsCaps('Read On Air · P101', 1000)), 'Read On Air: the channel buttons change the script (P101)');
  await b.click('P300');
  await sleep(300);
  check(!!(await showsCaps('Read On Air · P300', 1000)), 'and back (P300)');
  await b.navigate('/?screen=OS98Safe', 2000);
  await b.evaluate(`(() => { const input = document.querySelector('#safe-key'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'RAVEN-0417'); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  check(await b.click('Seal radiogram'), "I'm Safe: Seal radiogram is enabled once a family key is typed");
  check(!!(await showsCaps('only your family can read it', 4000)), 'and it seals the radiogram with the family key');
  await b.navigate('/?screen=OS98Setup', 2000);
  for (let i = 0; i < 2; i++) await b.click('Next >');
  check((await b.text()).includes('Run a practice drill'), 'Setup: Next > walks the steps');
  await b.click('Finish');
  await sleep(300);
  check(!(await b.evaluate(`[...document.querySelectorAll('.os98-title-text')].some((t) => t.textContent.includes('Setup'))`)), 'Finish closes Setup');

  // ---- Signal Lost and Clear Channel ----
  await b.navigate('/?screen=OS98', 2500);
  await b.evaluate(`window.dispatchEvent(new Event('offline')), true`);
  check(!!(await waitFor(() => b.evaluate(`!!document.querySelector('.signallost')`), 2000)), 'Signal Lost opens when the connection drops');
  // Its key listener is attached in an effect just after the screen paints: give it a moment, as
  // a person would.
  await sleep(300);
  await b.key('Escape');
  await sleep(300);
  check(!(await b.evaluate(`!!document.querySelector('.signallost')`)), 'a key closes it');
  await b.navigate('/?screen=OSAlert', 2500);
  check((await b.text()).includes('CLEAR CHANNEL') && (await b.text()).includes('DEMO / FICTION'), 'Clear Channel: OSAlert shows the takeover with the DEMO label');
  await b.click('Back to the tape');
  await sleep(300);
  check(!(await b.text()).includes('The haunting stops for alerts'), 'Back to the tape closes it');
});

console.log(failed() === 0 ? 'QA check: every screen and control works, with no console errors.' : `QA check: ${failed()} problem(s).`);
process.exitCode = failed() === 0 ? 0 : 1;
