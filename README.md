# Ghost Signal

> **DEMO / FICTION · NOT A REAL ALERT.** Every alert, page and town in this project is fiction, made for the Kiroween 2026 hackathon.

Ghost Signal is a serverless emergency-information network built from revived broadcast technology. Every bulletin is a signed Teletext-style page (40×24 characters, at most 2 KB) that can travel by sound between phones, by printed QR code, by Morse beacon or read aloud over radio, so it still reaches people when the internet and cell towers fail. Receivers check each page's ECDSA P-256 seal and reject forgeries.

## Status
Work in progress. See `docs/kiro-log.md` for the build log.

## Quick start
```bash
npm install
npm run dev        # local dev server
npm test           # unit and property-based tests (Vitest + fast-check)
npm run build      # static site in dist/
```

## Features
- Signed Teletext pages: 40×24 characters, at most 2 KB, ECDSA P-256 seal, canonical encoding, freshness.
- Store-and-forward Mailbag: up to 6 hops, newest edition wins, merge in any order, forged pages never stored or relayed.
- Family-sealed pages (PBKDF2-SHA256 → AES-GCM-256).
- Carriers: 140-byte signed telegram by sound (ggwave), whole pages by QR (`#p=` fragment), Morse beacon capped below 3 flashes per second, ICAO read-on-air scripts.
- **Two-phone demo:** SEND plays the P300 flood warning by sound; LISTEN decodes it from the microphone and shows **SEAL OK** or **FORGED – REJECTED**.
- **GhostOS 98 desktop** (original skin): VHS frame, draggable windows, taskbar and Haunt menu. My Receiver (Teletext pages, Fastext, seal line, family-key unsealing), The Operator (answers offline only from signed pages and cites them), Telegram Office, Dial-Up "NO CARRIER".
- **Haunted City:** a seeded blackout simulator with 2,000 residents passing the signed P300 by sound and QR posters. Forged pages are rejected by the same seal check the app uses. Includes the 90-second challenge with stars and a debrief.
- **VHS dual boot:** choose tape A (GhostOS 98) or tape B (Phantom System 8, the second original skin with a menu bar and Mailbag). Swapping tapes plays a rewind; the Plain mood and reduce-motion turn the effects off.
- **GhostPilot** (phones): launcher, Listen/Send, Receiver and the Operator with cited answers.

## Deep links
Every reference design in `designs/retro-os/` has a matching screen: `/?screen=OSBoot`, `OSRewind`, `OS98`, `OS98Start`, `OS98Challenge`, `OSPhantom`, `OSPhantomMore`, `PDAHome`, `PDAListen`, `PDATelegram`, `PDAOperator`. Add `&loopback=forged` to `PDAListen` to see a forged telegram rejected.

## Try the two-phone sound demo
1. Open the app on two phones, over https (a deployed copy) or `npm run dev -- --host` on your network.
2. Phone 2: `/?screen=PDAListen`, tap **LISTEN NOW** and allow the microphone.
3. Phone 1: `/?screen=PDATelegram`, tap **▶ SEND P300 BY SOUND**. Hold the phones about 30 cm apart.
4. Phone 2 shows the telegram and **SEAL OK**. Tap **⚠ SEND A FORGED COPY** on phone 1: phone 2 shows **FORGED – REJECTED**.

One device only? Tap **One-phone test (loopback)**, or open `/?screen=PDAListen&loopback=forged`.

## Screenshots
- `docs/screenshots/built/PDAListen.png`: SEAL OK after receiving P300
- `docs/screenshots/built/PDAListen-forged.png`: a forged P300 rejected
- `docs/screenshots/built/PDATelegram.png`: sending P300 by sound
- `docs/screenshots/built/OS98.png`: GhostOS 98 with the Haunted City, the Operator and a rejected forged page
- `docs/screenshots/built/OS98Start.png`: the Haunt menu, Receiver and Telegram Office
- `docs/screenshots/built/OS98Challenge.png`: 90-second Blackout Challenge results
- `docs/screenshots/built/OSBoot.png`: the VCR dual boot
- `docs/screenshots/built/OSRewind.png`: swapping tapes
- `docs/screenshots/built/OSPhantom.png`: Phantom System 8 with the Receiver, Telegram Office and Mailbag
- `docs/screenshots/built/PDAHome.png`, `PDAOperator.png`: GhostPilot launcher and the Operator

## Built with Kiro
- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`
- Agent hooks: `.kiro/hooks/`

## Licence
MIT, see `LICENSE`.

## Credits
- Map data (when the Haunted City uses a real town extract): © OpenStreetMap contributors, ODbL.
