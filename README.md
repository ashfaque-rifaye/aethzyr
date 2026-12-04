# Aethzyr · Ghost Signal

> **DEMO / FICTION · NOT A REAL ALERT.** Every alert, page and town in this project is fiction, made for the Kiroween 2026 hackathon.

Ghost Signal is a serverless emergency-information network built from revived broadcast technology. Every bulletin is a signed Teletext-style page (40×24 characters, at most 2 KB) that can travel by sound between phones, by printed QR code, by Morse beacon or read aloud over radio, so it still reaches people when the internet and cell towers fail. Receivers check each page's ECDSA P-256 seal and reject forgeries.

## Status
Everything in the hackathon build order is built and tested: the page format, relay protocol and carriers, the two-phone sound demo with the seal check, the Haunted City with forged-page rejection, GhostOS 98, Phantom System 8 and GhostPilot. All 23 reference designs in `designs/retro-os/` have a matching screen. There are 127 Vitest tests in 38 files, and 56 of them are fast-check property tests. A few spec tasks are still open (see "Not built yet"). The build log is `docs/kiro-log.md`.

## Quick start
```bash
npm install
npm run dev            # local dev server
npm test               # unit and property-based tests (Vitest + fast-check)
npm run build          # static site in dist/ (typecheck first)
npm run check:pages    # every page is 40×24, ≤2 KB, labelled; the telegram is ≤140 B
npm run verify:pages   # seal check: the edition is genuine, forged samples are rejected
npm run check:dist     # after a build: offline precache complete, first-load budget
npm run editor         # Ghost Editor: drafts scripts/bulletins/ into public/editor/drafts.json; signs nothing
```

Signing needs a person's approval:
```bash
npm run editor -- --approve LANTERN-3 301   # a person approves the exact draft, under their callsign
npm run sign:pages                          # signs the edition, plus drafts that are approved and unchanged
npm run verify:pages
```
`sign:pages` writes new signature bytes on every run, because ECDSA signatures are randomised, so run it only when the edition changes. The demo bulletin P301 passes every check and is waiting for approval. P302 is blocked because two of its facts have no source.

Browser checks, after a build (they expect Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`):
```bash
node scripts/dev/offline-check.mjs                            # the demo works with the server stopped
node --experimental-strip-types scripts/dev/mailbag-check.ts  # IndexedDB, #p= links, forged page refused, offline reload
node scripts/dev/poster-print.mjs 300                         # prints the P300 poster to an A4 PDF
```

## Features
- **Signed Teletext pages:** 40×24 characters, at most 2 KB, ECDSA P-256 seal, canonical encoding, freshness.
- **Clear Channel:** emergency pages (P300–P399) open as a plain, high-contrast takeover with WHAT / WHERE / DO THIS / FROM / VALID TO fields and no effects. It also takes over by itself when a genuine, fresh emergency page for your area arrives by QR, sound or swap, and stays until you close it, whatever the windows are doing. Demo alerts keep the DEMO label. Only a page signed by a real (non-demo) key would be announced as an alert.
- **Mailbag (store and forward):** up to 6 hops, newest edition wins, merges give the same result in any order, and forged pages are never stored or relayed. Pages are kept in IndexedDB and seal-checked again on every load, so they survive an offline reload.
- **Mailbag swap:** two devices trade page lists by QR code or sound, and each sends only the fresh pages the other lacks, one hop on, with the hop count and relay chain kept.
- **Carriers:**
  - a 140-byte signed telegram by sound (ggwave);
  - whole pages by QR: Poster Maker prints an A4 poster with one level-M code per page, and QR Scanner reads a camera, a photo or a pasted link and runs the seal check;
  - a Morse beacon by beep, a small screen-flash panel (never more than 3 flashes a second) or the torch where the phone allows it;
  - ICAO read-on-air scripts with offline speech (Read On Air).
- **Two-phone demo:** SEND plays the P300 flood warning by sound. LISTEN decodes it from the microphone and shows **SEAL OK** or **FORGED – REJECTED**.
- **Family-sealed pages** (PBKDF2-SHA256 → AES-GCM-256): the Numbers Station shows P712 as number groups and opens it with the demo family key `RAVEN-0417`.
- **Ghost Editor** (build time, offline): turns a bulletin into a page and a 140-byte telegram, traces every fact to a source sentence, and rejects facts with no source or with numbers their sentence lacks. A draft is signed only after a person approves that exact draft. **The Station** shows the drafts, their checks and which sentence each fact came from. Signing never happens in the browser.
- **Offline first:** a build-time service worker caches the whole app (about 860 KB), so it keeps working in airplane mode, even after a reload. The first load is about 119 KB gzipped.
- **GhostOS 98 desktop** (original skin): VHS frame, draggable windows, taskbar and Haunt menu, with My Receiver, the Operator (answers offline, only from signed pages, and cites them), Telegram Office, I'm Safe (welfare radiogram), Pass It On (relay chain and expiry candle), Morse Beacon, Poster Maker, QR Scanner, Mailbag, The Station, Setup (area, language, test card, practice drill), the Haunted City and Dial-Up "NO CARRIER".
- **Phantom System 8** (the second original skin): menu bar and ghost menu, with Numbers Station, Read On Air, Shelters, the Newsflash seal inspector and every other app except the Haunted City, which stays on GhostOS 98. Signal Lost fills the screen when the connection drops and lists what still works offline.
- **Haunted City:** a seeded blackout simulator on the real street layout of Bakewell, Derbyshire (OpenStreetMap), with fictional places and events. 2,000 residents pass the signed P300 by sound and QR posters, and forged pages are rejected by the same seal check the app uses. The 90-second challenge has stars and a debrief. The shipped poster spots reach 90.4% of residents, passing 90% at 1:23.
- **VHS dual boot:** choose tape A (GhostOS 98) or tape B (Phantom System 8). Swapping tapes plays a rewind, and the page you had open comes with you. The Plain mood and reduced motion turn the effects off: no scanlines, no static, and a still card instead of the rewind.
- **GhostPilot** (phones): a launcher for every app except the Haunted City, with Listen/Send, the Receiver, the Operator, the Mailbag swap and the QR tools laid out for a small screen.

The demo issuer key is in `src/demo/demo-keys.ts` on purpose, so anyone can rebuild the edition. Pages it signs are always treated as demo pages, never as real alerts. A real issuer would keep its private key out of the repo.

## Deep links
Every reference design in `designs/retro-os/` opens at `/?screen=<name>` with demo data:
- Shell: `OSBoot`, `OSRewind`, `OSAlert`
- GhostOS 98: `OS98`, `OS98Start`, `OS98Challenge`, `OS98Safe`, `OS98Relay`, `OS98Morse`, `OS98Setup`
- Phantom System 8: `OSPhantom`, `OSPhantomMore`, `P8Sealed`, `P8OnAir`, `P8Shelters`, `P8Newsflash`, `P8SignalLost`
- GhostPilot: `PDAHome`, `PDAListen`, `PDATelegram`, `PDAOperator`, `PDASafe`, `PDAMailbag`

Screens with no reference design: `OS98Mailbag`, `OS98Poster`, `OS98Scanner`, `OS98Station`, `PDAPoster`, `PDAScanner`, `PDAStation`. Add `&loopback=forged` to `PDAListen` to see a forged telegram rejected.

Carrier links: `/#p=…` (what a phone camera opens from a poster) goes to the QR Scanner and checks the page, and `/#inv=…` (a page list) goes to the Mailbag's Give pages panel.

## Try the two-phone sound demo
1. Open https://aethzyr.vercel.app on both phones once while online, and wait a few seconds so the offline cache fills. (Testing on your own network? `npm run dev -- --host` serves plain http, which blocks the microphone on most phones.)
2. Switch both phones to airplane mode.
3. Phone 2: `/?screen=PDAListen`, tap **LISTEN NOW** and allow the microphone.
4. Phone 1: `/?screen=PDATelegram`, tap **▶ SEND P300 BY SOUND**. Hold the phones about 30 cm apart. One frame takes about 9 seconds.
5. Phone 2 shows the telegram and **SEAL OK**. Tap **⚠ SEND A FORGED COPY** on phone 1: phone 2 shows **FORGED – REJECTED**.

One device only? Tap **One-phone test (loopback)**, or open `/?screen=PDAListen&loopback=forged`.

## Try a Mailbag swap
1. Phone 2: open the Mailbag, tap **Forget pages on this device**, then **Forget them**, so it starts empty. Don't reload, or the edition comes back from the offline copy.
2. Phone 2: tap **Swap now**. It shows its page list as a QR code, or tap **Play my list by sound**.
3. Phone 1: open the Mailbag, tap **Give pages**, then **Scan their list** or **Listen for their list**. It lists the pages phone 2 lacks, each at hop 1 of 6.
4. Phone 1: tap **Show as QR codes** or **Send by sound**. Phone 2 scans the codes (**Scan their codes**) or taps **Listen for their pages**. Each page is seal-checked before it is kept.

## Deploy
**Live:** https://aethzyr.vercel.app (Vercel). Deep links work there too, for example https://aethzyr.vercel.app/?screen=PDAListen.

The build is a plain static site in `dist/`, with no server code. The microphone and camera need https, which the host provides.

**Vercel** (how the live copy is deployed):
```bash
npx vercel login              # once
npx vercel link --yes --project aethzyr
npx vercel --prod --yes       # uploads the source; Vercel runs npm run build and serves dist/
node scripts/dev/live-check.mjs https://aethzyr.vercel.app
```
- `vercel.json` sets the Vite preset, the build command `npm run build` and the output directory `dist`. It also serves `/sw.js` with `Cache-Control: no-cache`, so a new deployment's service worker is picked up on the next visit.
- Node 22 comes from `engines` in `package.json`, which overrides the project's Node setting.
- `.vercelignore` keeps `node_modules/`, `.cache/` (over 1 GB of npm cache) and the private notes out of the upload. The Vercel CLI does not read `.gitignore`.
- Deep links need no rewrites: `/?screen=…` is a query on `/`, and `#p=` and `#inv=` links are read in the browser.
- `live-check.mjs` checks the live site in headless Chrome:
  - the `sw.js` header;
  - OSBoot, OS98, Broadcast and PDAListen load with no console errors;
  - the sound modem decodes a signed P300.
  Then it restarts Chrome with no hostname resolving and checks that the demo still works from the cache. Screenshots go to `docs/screenshots/live/`.

**Netlify** works too: `netlify.toml` sets the same build (build command `npm run build`, publish directory `dist`, Node 22). Connect the Git repo in the Netlify UI, or run `npx netlify-cli deploy --prod --site-name <unique-name>`.

Before a demo, open the site once online on each phone, so the service worker can cache it.

## Not built yet
These spec tasks are still open in `.kiro/specs/*/tasks.md`:
- **01 task 7:** `keyWords()` exists, and the demo key's four words appear in every seal line, on posters and in the seal inspector, but it has no unit test.
- **01 task 9:** pages are real text in a 40-column grid with the 8 colours, but double-height rows are not supported.
- **02 task 6:** the Mailbag swap's sound sender plays the original chime and then the carousel frames, but for two rounds, not until stopped as requirement 2.3 asks.
- **02 task 10:** the Morse Beacon's torch output has feature detection and falls back to the screen flash, but has not been tried on a phone.
- **03 task 8:** Pass It On shows the callsign chain and the expiry candle, but no reach count.
- **04 task 8:** the city canvas has the glow, but no legend for reached, waiting and forged residents.
- **04 task 9:** the city has a seal-check toggle, a relay slider and a speed menu, but no Nixie counters or oscilloscope chart.
- **05 task 4:** translation drafts with a "needs review" state. The editor only warns that translations are missing.
- **05 task 9:** the Operator answers in all three skins, but the switchboard and the Phantom card stack from the designs are not built.
- **06 task 12:** every screen was compared with its design using headless Chrome, not the Chrome DevTools MCP, which is not configured.

## Screenshots
Built screens are in `docs/screenshots/built/` and their reference designs, under the same file names, in `docs/screenshots/design/`. All 23 designs have a pair, and `docs/kiro-log.md` lists the differences for each one. Extra built shots:
- `PDAListen-forged.png`: a forged P300 rejected · `OSAlert-narrow.png`: Clear Channel on a narrow screen · `P8SignalLost-plain.png`: Signal Lost with reduced motion
- `OS98MailbagGive.png`, `PDAMailbagGive.png`: what a swap would send
- `OS98Poster.png`, `PDAPoster.png`, `OS98Scanner.png`, `PDAScanner.png`, `OS98Station.png`, `PDAStation.png`, `OS98Mailbag.png`: screens with no design
- `OS98Poster-P300.pdf` and `OS98Poster-P300-print.png`: the printed A4 poster

## Built with Kiro
- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`, with the changes made during the build in `docs/spec-refinement.md`
- Agent hooks: `.kiro/hooks/`
- How Kiro was used, test results and hook firings: `docs/kiro-usage.md`

## Licence
MIT, see `LICENSE`.

## Credits
- Map data: street layout of Bakewell, Derbyshire, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence (ODbL 1.0). Only the layout is real. Every place name, resident and event in the Haunted City is fiction.
- Fonts: VT323, Silkscreen, Pixelify Sans, Big Shoulders Display, Mr Dafoe, IBM Plex Mono (SIL Open Font License 1.1), Permanent Marker and Special Elite (Apache 2.0). Self-hosted; see `public/fonts/README.md`.
- Data over sound: [ggwave](https://github.com/ggerganov/ggwave) (MIT).
- QR codes: [qrcode](https://github.com/soldair/node-qrcode) (MIT) draws them, and [jsQR](https://github.com/cozmo/jsQR) (Apache 2.0) reads them.
