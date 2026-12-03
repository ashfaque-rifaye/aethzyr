# Ghost Signal

> **DEMO / FICTION · NOT A REAL ALERT.** Every alert, page and town in this project is fiction, made for the Kiroween 2026 hackathon.

Ghost Signal is a serverless emergency-information network built from revived broadcast technology. Every bulletin is a signed Teletext-style page (40×24 characters, at most 2 KB) that can travel by sound between phones, by printed QR code, by Morse beacon or read aloud over radio, so it still reaches people when the internet and cell towers fail. Receivers check each page's ECDSA P-256 seal and reject forgeries.

## Status
The core (page format, relay protocol, carriers), the two-phone sound demo, the Haunted City, both desktop skins and GhostPilot are built and tested. See "Not built yet" below, and `docs/kiro-log.md` for the build log.

## Quick start
```bash
npm install
npm run dev            # local dev server
npm test               # unit and property-based tests (Vitest + fast-check)
npm run build          # static site in dist/ (typecheck first)
npm run check:pages    # every page is 40×24, ≤2 KB, labelled; the telegram is ≤140 B
npm run verify:pages   # seal check: the edition is genuine, forged samples are rejected
npm run check:dist     # after a build: offline precache complete, first-load budget
node scripts/dev/offline-check.mjs   # after a build: the demo works with the server stopped (needs Chrome)
```

## Features
- Signed Teletext pages: 40×24 characters, at most 2 KB, ECDSA P-256 seal, canonical encoding, freshness.
- **Clear Channel:** emergency pages (P300–P399) open as a plain, high-contrast takeover with WHAT / WHERE / DO THIS / FROM / VALID TO fields and no effects. Demo alerts keep the DEMO label; only a page signed by a real (non-demo) key would be announced as an alert.
- Store-and-forward Mailbag logic: up to 6 hops, newest edition wins, merge in any order, forged pages never stored or relayed.
- Family-sealed pages (PBKDF2-SHA256 → AES-GCM-256). P712 opens with the demo family key `RAVEN-0417`.
- Carriers: a 140-byte signed telegram by sound (ggwave), whole pages by QR (`#p=` fragment), Morse timing capped below 3 flashes per second, ICAO read-on-air scripts.
- **Two-phone demo:** SEND plays the P300 flood warning by sound; LISTEN decodes it from the microphone and shows **SEAL OK** or **FORGED – REJECTED**.
- **Offline first:** a build-time service worker caches the whole app (about 590 KB), so it keeps working in airplane mode, even after a reload.
- **GhostOS 98 desktop** (original skin): VHS frame, draggable windows, taskbar and Haunt menu. My Receiver (Teletext pages, Fastext, seal line, family-key unsealing), The Operator (answers offline only from signed pages and cites them), Telegram Office, Dial-Up "NO CARRIER".
- **Haunted City:** a seeded blackout simulator with 2,000 residents passing the signed P300 by sound and QR posters. Forged pages are rejected by the same seal check the app uses. Includes the 90-second challenge with stars and a debrief.
- **VHS dual boot:** choose tape A (GhostOS 98) or tape B (Phantom System 8, the second original skin with a menu bar and Mailbag). Swapping tapes plays a rewind; the Plain mood and reduce-motion turn the effects off.
- **GhostPilot** (phones): launcher, Listen/Send, Receiver and the Operator with cited answers.

## Deep links
These reference designs in `designs/retro-os/` have a matching screen: `/?screen=OSBoot`, `OSRewind`, `OS98`, `OS98Start`, `OS98Challenge`, `OSAlert`, `OSPhantom`, `OSPhantomMore`, `PDAHome`, `PDAListen`, `PDATelegram`, `PDAOperator`. Add `&loopback=forged` to `PDAListen` to see a forged telegram rejected.

## Try the two-phone sound demo
1. Open the app on both phones once while online (a deployed https copy, or `npm run dev -- --host` on your network) and wait a few seconds so the offline cache fills.
2. Switch both phones to airplane mode.
3. Phone 2: `/?screen=PDAListen`, tap **LISTEN NOW** and allow the microphone.
4. Phone 1: `/?screen=PDATelegram`, tap **▶ SEND P300 BY SOUND**. Hold the phones about 30 cm apart. One frame takes about 9 seconds.
5. Phone 2 shows the telegram and **SEAL OK**. Tap **⚠ SEND A FORGED COPY** on phone 1: phone 2 shows **FORGED – REJECTED**.

One device only? Tap **One-phone test (loopback)**, or open `/?screen=PDAListen&loopback=forged`.

## Deploy (static site, no server)
The build is a plain static site in `dist/`. The microphone needs https, which both hosts provide.

**Netlify:** `netlify.toml` is included. Either run `npx netlify deploy --prod` after `npm run build`, or connect the Git repo in the Netlify UI: build command `npm run build`, publish directory `dist`, Node 22.

**Vercel:** `vercel.json` is included. Import the Git repo in the Vercel dashboard (Framework preset: Vite, build command `npm run build`, output directory `dist`), or run `npx vercel --prod`. The Node version comes from `engines` in `package.json` (22).

After deploying, open the site once online on each phone before the demo, so the service worker can cache it.

## Not built yet
- Screens for these designs: `OS98Setup`, `OS98Safe`, `OS98Relay`, `OS98Morse`, `P8Sealed`, `P8OnAir`, `P8Shelters`, `P8Newsflash`, `P8SignalLost`, `PDASafe`, `PDAMailbag`. Their core logic exists (radiograms, sealing, Morse timing, on-air scripts, mailbag merge).
- The Ghost Editor (spec 05) and `scripts/ghost-editor.ts`, so the "sign edition" hook only runs the signer and verifier.
- QR poster and QR scanning screens. `qrcode` and `jsqr` are installed but not used yet.
- Pages are not yet stored in IndexedDB, and devices don't yet swap Mailbag pages with each other.
- The Haunted City uses a synthetic fictional town, not an OpenStreetMap extract.

## Screenshots
Built screens are in `docs/screenshots/built/` and their reference designs in `docs/screenshots/design/`:
- `PDAListen.png`: SEAL OK after receiving P300 · `PDAListen-forged.png`: a forged P300 rejected · `PDATelegram.png`: sending P300 by sound
- `OS98.png`: GhostOS 98 with the Haunted City, the Operator and a rejected forged page · `OS98Start.png`: the Haunt menu · `OS98Challenge.png`: challenge results
- `OSAlert.png`, `OSAlert-narrow.png`: Clear Channel
- `OSBoot.png`: the VCR dual boot · `OSRewind.png`: swapping tapes · `OSPhantom.png`: Phantom System 8 with the Mailbag
- `PDAHome.png`, `PDAOperator.png`: GhostPilot launcher and the Operator

## Built with Kiro
- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`
- Agent hooks: `.kiro/hooks/`
- How Kiro was used, test results and hook firings: `docs/kiro-usage.md`

## Licence
MIT, see `LICENSE`.

## Credits
- Fonts: VT323, Silkscreen, Pixelify Sans, Big Shoulders Display, Mr Dafoe, IBM Plex Mono (SIL Open Font License 1.1), Permanent Marker and Special Elite (Apache 2.0). Self-hosted; see `public/fonts/README.md`.
- Data over sound: [ggwave](https://github.com/ggerganov/ggwave) (MIT).
- The demo town is synthetic, so no map data is bundled. If an OpenStreetMap extract is added later, it must credit "© OpenStreetMap contributors" (ODbL).
