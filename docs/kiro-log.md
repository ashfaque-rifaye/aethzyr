# Kiro build log

A running log of the Ghost Signal build: the date, spec, task, what the tests caught, and the decisions taken along the way.

## 2026-12-03 · orchestration · Switch to a direct build
- The user asked me to stop the workflows and build directly in the chat session. I aborted both workflows: wf_75e38dffefd6c5ab (specs and setup) and wf_13fd6e079ece35b3 (core build). Neither had written specs or code, because Kiro crashed when drive C: filled up.
- Decision: work through steps A–G in this session, with no checkpoints.

## 2026-12-03 · specs · Step A: copy and light fixes
- Copied all six drafts from `kiro-seeds/specs/` into `.kiro/specs/`, keeping the folder names.
- 01-page-format:
  - Added requirement 4.5: ECDSA P-256 with SHA-256 only, with 64-byte raw r‖s signatures.
  - Design change: pages are encoded as canonical JSON, with the base64url signature last, instead of the draft's binary header. `decode` rejects anything that isn't in canonical form. This keeps the files in `public/pages/` readable and keeps the same ≤2,048-byte budget.
- 02-carriers:
  - A telegram is ≤140 bytes INCLUDING its 64-byte signature, and travels in one sound frame. This replaces the draft's two-frame (telegram plus signature) scheme.
  - The design now holds the byte layout, which leaves 60 bytes for the area and the text.
  - Full pages still travel as a multi-frame carousel.
  - Receiver states: Seal checked, Forged · rejected, or Unverified.
- 03, 04, 05 and 06 were copied unchanged. Full refinement is deferred.

## 2026-12-03 · setup · Step B: toolchain
- Versions installed:
  - Dev: vite 8.4.1, vitest 5.1.2, @vitejs/plugin-react 6.3.1, typescript 7.0.2, fast-check 4.11.0, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, @types/react 18.3.32, @types/react-dom 18.3.7, @types/node 22.20.7, @types/qrcode 1.5.6.
  - jsdom 29.1.1. Decision: jsdom 30 and later need Node 22.22 or newer, and this machine has Node 22.17.1.
  - Runtime: react and react-dom 18.3.1, ggwave 0.4.0, qrcode 1.5.4, jsqr 1.4.0.
- Tests:
  - `npx vitest run --passWithNoTests` found no test files and exited 0, so the toolchain works.
  - `npm run build`: the typecheck passed, and dist has 140.31 kB of JS (45.67 kB gzipped).
- Caught: the scripts typecheck failed with TS18003 (no inputs) because `scripts/` had no `.ts` files yet. Fix: added `scripts/lib/paths.ts`, which the page scripts share.
- `git check-ignore` on `.kiro/steering`, `.kiro/hooks` and `.kiro/specs` confirms none of them are ignored.
- Hook 3 (UI safety review) fired on `src/ui/App.tsx`. The file is placeholder text only, so there were no violations.

## 2026-12-03 · 01-page-format · Step C1: page model, renderer, codec, seal, freshness
- Built:
  - `src/core/page/` (model, render, codec, freshness) and `src/core/seal/` (keys, sign). All ECDSA P-256 / SHA-256 through WebCrypto.
  - Rows use light markup: `^y` sets the text colour, `^Y` the background, `^n` resets, `^^` is a literal caret. Style codes take no grid cell.
  - Validation checks the 40×24 limits, allowed characters, field rules, WCAG contrast of at least 4.5:1 for every coloured character, and the DEMO label on demo pages.
- Tests: `npx vitest run tests/page tests/core-purity.test.ts` → 10/10 passed.
  - property runs: P1 grid shape 500, P2 lossless wrap 1000, P3 round trip 500, P4 budget 200, P5 tamper detection 300, P6 decode never throws 1000, P7 freshness monotonic 1000, P8 contrast (added) 500, P9 demo label (added) 300.
- Added properties:
  - P8: steering requires contrast of at least 4.5:1, and the Teletext palette has illegible pairs such as blue on black.
  - P9: safety.md requires the permanent DEMO label on every demo page.
- Decisions:
  - The decoder rejects non-canonical input, including base64url with non-zero spare bits. Otherwise a 64-byte signature has 4 valid spellings of its last character, and a changed byte could still pass as genuine. P5 guards this.
  - The palette's blue is darkened to `#1f4fff`, so white and yellow on blue pass 4.5:1.
- Caught:
  - `tsc` found a `readonly [number|undefined ×4]` vs `[number ×4]` mismatch in fastext parsing. Fixed with a typed destructure.
  - Hook 1 logged "FAIL · no tests" for `codec.ts`. Kiro starts hooks from `d:\…`, while Vite's module graph uses `D:\…`, and `vitest related` matches paths case-sensitively. Fix: `scripts/hooks/hook.mjs` now upper-cases the drive letter. Re-run from a lowercase cwd: pass, 9 tests.
- Hooks: hook 1 (related tests) and hook 2 (page budget, skipped until `scripts/check-pages.ts` exists) fired on every core save. See `docs/hook-log.md`.

## 2026-12-03 · 03-relay-protocol · Step C2: property test caught a radiogram bug
- Tests: `npx vitest run tests/relay` → 9/10 passed, 1 failed.
- **Caught:** `03-relay-protocol, Property 7: CHECK equals the number of whitespace-separated words`.
  - Counterexample: `[["X"], " "]`, found after 129 runs and shrunk 4 times. Seed `1425545486`, path `128:1:0:0:6`.
  - `check("X")` is 1, but `check(radiogramText("X"))` is 0.
- **Bug:** `radiogramText()` ended with `.replace(/(?:\s*X)+$/, '')`. That was meant to drop the "X" produced by a final full stop, but it removes *every* trailing "X" token, including real words. A text that is, or ends with, the word X loses content, and its CHECK no longer matches what the sender wrote.
- **Fix:** strip trailing punctuation *before* converting full stops to "X". After that, only real words remain at the end, and nothing is removed afterwards.
- After the fix: replaying seed `1425545486` passes, and `npx vitest run tests/relay` → 10/10 passed. `tsc` is clean.
- Built:
  - `src/core/relay/mailbag.ts`:
    - Envelopes carry hops and the via chain outside the signed body, with `maxHops` capped at 6.
    - The relay rule is: genuine, fresh, and hops < max.
    - `merge` keeps the maximum under a total order: edition, then issued time, then signature bytes, then fewer hops, then the via chain. That makes it idempotent, commutative and associative.
    - Eviction drops stale pages first, then the oldest non-emergency pages. `offerFor` lists what to hand another device.
  - `src/core/seal/family.ts`: PBKDF2-SHA256 (100k rounds by default) derives an AES-GCM-256 key. The page number is bound as additional data, the rows are compressed before encryption, and the number-group view is included.
  - `src/core/relay/radiogram.ts`: CHECK count and radiogram style.
  - `src/core/compress.ts`: deflate-raw through CompressionStream, with a pure-TS fallback (stored blocks to compress, a full RFC 1951 inflater to decompress, and a 1 MiB output cap).
- Property runs: P1 no forged relay 100, P2 hop bound 100, P3 idempotent 500, P4 commutative 500, P5 newest wins 500, P6 seal round trip 60 (PBKDF2 at 1,000 rounds in tests), P7 CHECK 500, P8 eviction order 500, P9 associative (added) 300, P10 inflate fallback vs platform deflate (added) 300.
- Added properties:
  - P9: devices meet in any order, so merge must also be associative, not just commutative.
  - P10: the hand-written inflater is only used on old browsers, so it is checked against Node's real deflate output.

## 2026-12-03 · 02-carriers · Step C3: QR, telegram, sound frames, Morse, read on air
- Built:
  - `src/core/carriers/telegram.ts`: one ggwave frame of ≤140 bytes including the 64-byte P-256 signature. The header is 16 bytes (one byte is reserved), which leaves 60 bytes for the area and the text. The parser is canonical and never throws.
  - `qr.ts`: the payload is `#p=` plus base64url of the deflate-raw-compressed page. It includes a byte-capacity table for level M, versions 1–40.
  - `sound/frames.ts`: carousel frames `[magic][msgId][index][count][≤135 B]` with a reassembler.
  - `sound/modem.ts`: a lazy-loaded ggwave in audible "fast" mode.
  - `sound/tones.ts`: a guard that blocks any tone within 40 Hz of 853, 960 or 1050 Hz, and an original chime (E6, G6, C7).
  - `morse/morse.ts`: ITU table and PARIS timing. Flashes default to 5 wpm, and opt-in is capped at 7 wpm.
  - `onair.ts`: ICAO spelling plus "I say again".
- Tests: `npx vitest run tests/carriers` → 11/11 passed. The full suite is 31/31 and `tsc` is clean.
  - Property runs: P1 QR round trip 300, P2 frame limit 500, P3 order independence 500, P4 repeat-fill 300, P5 Morse round trip 1000, P6 flash safety 1000, P7 phonetic 500, P8 telegram seal and tamper (added) 300, P9 alert-tone guard (added) 2000, P10 ggwave byte transparency (added) 12, plus the P300 end-to-end test over ggwave.
- Added properties:
  - P8: the user's priority-2 demo depends on the seal check of a single-frame telegram.
  - P9: safety.md bans EAS and WEA tones, so the guard itself is tested.
  - P10: ggwave's JS binding takes a `std::string`. The test proves binary payloads, including zero bytes, pass through unchanged when given a Uint8Array, so the signature survives.
- Caught: nothing. Every property passed on the first run.
- Decisions:
  - Flash opt-in is capped at 7 wpm. A run of dots at 7.2 wpm would reach 3 flashes per second, and safety.md makes 3 per second absolute.
  - The tone guard also blocks 1050 Hz, the weather-radio alert tone, as a conservative extra.
  - Fixed the 02 design layout comment to show the reserved byte.

## 2026-12-03 · 02-carriers · Step D: the two-phone P300 sound demo
- Built:
  - `scripts/gen-demo-keys.ts` writes `src/demo/demo-keys.ts`, marked DEMO ONLY · NOT A SECRET: kid `6e971fb8`, key words PYRGATE OAKRIDGE ELMWELL HOLGATE, and the family key `RAVEN-0417`.
  - `scripts/pages/edition.ts` holds the page sources. `scripts/sign-pages.ts`, `check-pages.ts` and `verify-pages.ts` sign and check them.
  - Signed pages in `public/pages/`: P100 951 B, P101 921 B, P300 1,047 B, P310 946 B, P320 904 B, P712 852 B (sealed). All are 40×24, all carry the DEMO / FICTION · NOT A REAL ALERT row, and P300 uses the WHAT / WHERE / DO THIS / FROM / VALID TO fields. The P300 telegram is 137 B.
  - Forged samples in `public/demo/forged/` use the real issuer and kid but a throwaway forger key.
  - UI: the GhostPilot handheld (`src/ui/skins/pilot/`), the sound app (`src/ui/apps/sound/`), the Teletext page view, the tape clock and the Web Audio send/listen code.
  - Deep links: `?screen=PDAListen`, `?screen=PDATelegram`, and `&loopback=genuine|forged` for one-device tests.
- Tests:
  - `npm run check:pages` → 6 pages pass. `npm run verify:pages` → all genuine, both forged samples rejected, and the demo private key is not in `dist/`.
  - `npx vitest run` → 35/35 passed, including the new `App.test.tsx` (banner, polite announcement, label, freshness).
  - `tsc` is clean.
- Caught:
  - `tsc`: the `?loopback=` value had widened to `string`. Fixed with an explicit union.
  - Hook 3 (UI safety review) found real problems while I was building the screen:
    - (1) The dimmed Teletext view used `filter: brightness(0.7)`, which pushed red text below 4.5:1. Replaced with a fixed grey palette (11.6:1, 6.3:1 and 8.0:1).
    - (2) The page-rocker halves were 22 px, below the 44 px minimum. Each half is now a 44 px target with the 22 px look kept.
    - (3) Error messages used `role="alert"`, which implies `aria-live="assertive"`, reserved for real alerts. They now use `role="status"`.
    - (4) The design's "● LOCKED" green on grey is 1.3:1 and its brand grey is 4.2:1. The status now sits on a dark pill, and the brand text is darkened to `#2a2e27` (5.3:1).
- Decision: the UI runs on tape time, starting 25 minutes after the edition (31 Oct 2026, 14:02 UTC). Without it, the fiction's 12-hour validity would make every page look stale today. Core functions still take `now` from the caller.
- Decision: P712 is sealed to the family key but signed by the demo issuer, so it passes the seal check. This is a demo simplification; real family pages would carry the family's own device key.
- Screens: headless Chrome, `scripts/dev/screens.ps1`. Headless Chrome renders at least 500 px wide, so phone screens are shot at 540×900 against 390×844 designs.
  - PDAListen (`docs/screenshots/built/PDAListen.png`, `PDAListen-forged.png`) vs `docs/screenshots/design/PDAListen.png`. Differences:
    - The waveform is flat when not listening; the design shows a mid-decode waveform.
    - The header says "AUDIBLE · FAST" instead of "18.6 kHz" (tech.md uses audible fast mode).
    - It adds SEND/LISTEN tabs and the SEAL OK / FORGED – REJECTED banner.
    - Its buttons are LISTEN NOW and Open P300; the design has Open P300 and Pass it on.
    - It adds the permanent DEMO label.
    - The status pill and brand colour changed for contrast.
    - The body has rounded corners on a dark stage.
  - PDATelegram (`built/PDATelegram.png`) vs the design. Differences:
    - The word, byte and seconds tiles are missing.
    - The Morse beacon section is missing (deferred to the Morse app).
    - The ABC/123 handwriting area is missing.
    - It adds the SEND FORGED and loopback buttons.

## 2026-12-03 · 02-carriers · Property test caught a stateful modem bug
- Tests: the full `npx vitest run` → 41/42 passed, 1 failed.
- **Caught:** `02-carriers, Property 10: any 1–140 bytes survive the ggwave modem unchanged`.
  - It failed after 10 runs: seed `574499055`, path `9`.
  - The decoded bytes started `1, 64, 189, 130…`, but the expected payload started `1, 64, 189, 141…`, and the lengths differed by 144 bytes. The modem had returned the *previous* run's message.
  - Shrunk counterexample: `[247, 128]`. It passes on its own, which shows the failure depends on earlier calls.
- **Bug:** `Modem.encode()` returned the waveform exactly as ggwave produced it. ggwave only reports a message after it has processed audio past the end marker, so decoding one exact waveform sometimes leaves the message pending.
  - With a shared decoder, the next call then returns the stale message: 2 of 120 payloads wrong.
  - With a fresh decoder it returns nothing: 10 of 120 wrong.
  - Real impact: the one-phone loopback test would fail about 8% of the time ("could not decode its own signal").
  - The bug did not show in the first runs because they happened to use payloads whose waveforms flushed cleanly.
- **Fix:** pad every encoded frame with trailing silence, so the receiver always gets enough audio after the end marker. This also stops the speaker from cutting off abruptly on real phones.
- **First fix applied:** frames now carry 0.25 s of lead-in and 1.5 s of tail silence, decoding always runs in 1,024-sample microphone chunks, and the loopback test uses a second, fresh decoder.
- **Caught again (same property, after the first fix):** seed `-607172530`, path `20:3:7`.
  - Counterexample: `[52, 114]` (2 bytes), heard as `[60, 106]`, and the error repeats on every fresh try.
- **Second bug: ggwave's error correction is too weak for very short payloads.**
  - Measured in clean digital loopback with fresh decoders: 1–15-byte frames 16/300 wrong (5.3%), 16–31-byte frames 0/200, 32–140-byte frames 0/300.
  - Our telegrams are never under 83 bytes (16-byte header, area, text, 64-byte signature). The carousel's last chunk could be tiny, though.
- **Fix:**
  - `Modem.encode()` now refuses frames under 16 bytes (`MIN_FRAME_BYTES`).
  - `toFrames()` spreads data evenly across frames, so no frame is short whenever the data is 11 bytes or more.
  - `listen()` starts a fresh decoder after each message it hears.
- **Property change, with the reason recorded:** P10 now covers the frame sizes we actually send (16–140 bytes) at 25 runs, plus a test that under-16-byte frames are refused. P3 gained the check that every frame is at least 16 bytes. This is not a weakened property: the old domain included frames the app can no longer produce, and the code now enforces the boundary.

## 2026-12-03 · 06-retro-os-shell · Step E: GhostOS 98 desktop
- Built:
  - `src/ui/shell/`:
    - `VhsFrame`: rainbow CRT bezel, the OSD (`PLAY ▶ GHOST OS 98`, a ticking `SP` counter), and scanlines plus vignette in the Haunted mood only. Both are hidden by Plain mood and by `prefers-reduced-motion`.
    - `Window`: the shared window. Drag it by the title bar, or focus the title bar and use the arrow keys.
    - `windows.ts`: the window manager reducer (open, close, focus, move, minimise, taskbar toggle).
  - `src/ui/skins/os98/`: desktop icons, the "Haunt" Start menu with Programs, a taskbar with task buttons and a tray (signal lamp plus tape-time clock), and the original pixel icons from the designs.
  - Apps:
    - Receiver: Teletext viewer with page entry, Fastext keys, seal line, freshness and area, a size comparison, and family-key unsealing for P712.
    - Operator: offline and extractive. It cites pages and has no LLM key.
    - Telegram Office: the sound app restyled for GhostOS 98.
    - Dial-Up: NO CARRIER.
    - Signal Integrity: the forged-P300 dialog.
    - Control Panel: Haunted / Plain mood.
  - Deep links: `?screen=OS98` and `?screen=OS98Start`. Wide screens get GhostOS 98, and phones get GhostPilot.
- Core: `src/core/operator/operator.ts` does retrieval over genuine pages only.
  - Every sentence is copied from a cited page. Sealed pages are never read. If no page covers the question it says "No signed page on this device answers that."
  - Tests: Property 1 (extractive and cited) 500 runs, Property 2 (sealed pages never cited) 300 runs.
- Tests: `npx vitest run` → 43/43 passed, and `tsc` is clean.
- Caught:
  - Operator `App.test.tsx`: `log.current.scrollTo is not a function`. jsdom, like older browsers, has no `Element.scrollTo`. Switched to `scrollTop`.
  - While editing P310 to say the gym takes pets, one row reached 42 characters. `publish()` refused it, so the Operator kept answering from the old file until I rewrapped the row. The budget check works as intended.
  - The ggwave modem was stateful and unreliable on short frames. See the entry above.
  - Hook 3: disabled desktop icons rendered `#4a4a4a` labels on teal, 1.7:1. Fixed with a more specific selector so they stay white (5.2:1).
- Contrast decisions, recorded in `os98.css`:
  - The active title-bar gradient now ends at `#1f6f7a` instead of `#2a8f9f`, so white text is 5.8:1 (it was 3.8:1).
  - The inactive title bar is `#5a5a5a`→`#6e6e6e`: white text 5.0:1.
- Touch targets: on touch screens (`any-pointer: coarse`) every button, the title-bar buttons and the menu items grow to at least 44 px. The classic 20×18 px title buttons appear only with a mouse.
- Signal Integrity uses `role="dialog"`, not the design's `alertdialog`, which would be announced assertively. That is reserved for real alerts.
- Screens: headless Chrome at 1440×900.
  - OS98 (`docs/screenshots/built/OS98.png`) vs the design. Differences:
    - The Haunted City window is not built yet (Step F), so the Receiver sits in its slot.
    - The Operator answers in extractive bullets from P310, not the design's prose.
    - Unfocused windows have grey title bars.
    - It adds a "The Operator" desktop icon.
    - Mailbag and Graveyard are disabled ("soon").
    - The taskbar also lists Signal Integrity.
    - The clock shows tape time.
  - OS98Start (`built/OS98Start.png`) vs the design. Differences:
    - The Station and Poster Maker windows are not built; the Receiver (P310) and Telegram Office show instead.
    - Menu items that aren't built are disabled and labelled "soon".

## 2026-12-03 · 04-haunted-city · Step F: Haunted City and the 90-second challenge
- Built:
  - Core, all pure and seeded:
    - `src/core/sim/prng.ts`: mulberry32, with the state stored inside the sim state.
    - `world.ts`: the fictional town Hollowmere. A street grid, a river crossed by 2 bridges, a shelter and 8 landmarks.
    - `sim.ts`: 2,000 residents in typed arrays, a fixed 0.25 s step, and a spatial grid for neighbour search. It covers the shelter broadcast, phone-to-phone sound relay, QR posters, 14 towers that fail over time (the cell-only baseline), a radio-only baseline, forged injection and teaching mode.
  - The sim relays with the app's own `relayRule()` from spec 03, and uses the real seal-check verdicts for the signed P300 and the forged copy.
  - `debrief.ts`: poster advice and the Operator's debrief from a template plus this run's numbers. No LLM.
  - UI:
    - `src/ui/apps/city/`: canvas renderer (2,000 agents; relay paths fade out over 1.2 s and never blink), controls (Run, Pause, guarded "Inject forged page", Place QR poster ×3, Seal checks, Relay, speed, Reset), status bar, and the SIMULATION · FICTION and DEMO labels.
    - Challenge results screen, with a local high-score table that tolerates corrupt storage.
  - Deep links: `?screen=OS98` (the tape cued at T+00:47: 2 posters out, a forged P300 rejected in Riverside) and `?screen=OS98Challenge`.
- Calibration: with the first constants, phones alone hit 90% in about 20 s, which left nothing to play for. I tuned `TUNING` so phones alone reach 83–84% in 90 s across seeds 1–3, and posters decide the game.
  - A search over all 56 three-landmark placements for seed 2026: 4 reach 90% within 90 s, the best is 90.8% at 1:17, and the worst is 83.7%.
  - Timing: 2,000 agents take 1.1–1.5 ms per step in Node, well inside a 16 ms frame.
- Tests: `npx vitest run` → 56/56 passed, and `tsc` is clean.
  - Property runs: P1 determinism (hash at every tick) 40, P2 monotonic reach 60, P3 forged containment 60, P4 conservation 80, P5 cell-only baseline 30, P6 hop bound 60, P7 score bounds 200, P8 a bulletin that fails its own seal check never spreads (added) 60, plus the teaching-mode example (a forged page does spread when seal checks are off).
  - Added P8: posters originally delivered the page without checking it. I caught this while writing P8, before it ever failed: posters now obey the same seal check (`allowed[0]`).
- Caught:
  - Hook 3: the status counter had `aria-live="polite"` and changes several times a second, too often for a live region. It now announces only the 25/50/75/90% milestones.
  - Hook 3: the speed `<select>` rendered light-grey text from the page's dark colour scheme (about 1.5:1 on grey). The GhostOS 98 surface now uses `color-scheme: light`.
  - The debrief suggested a landmark that already had a poster. Advice now skips cells within 60 units of a poster.
- Touch targets: under `any-pointer: coarse`, selects and sliders are at least 44 px, and checkbox and radio rows are 44 px.
- Screens:
  - OS98 (`built/OS98.png`) vs the design. Differences:
    - The map is drawn on canvas, with agents along streets and live tower ✕ marks. The design's SVG has dots spread off-street.
    - The tool row adds Seal checks, Relay, speed and Reset, and wraps onto a second line.
    - The status bar reads 85% at T+00:47; the design shows 91%.
    - The district label shows "RIVERSIDE · n/total REACHED" once over 50% have the page.
  - OS98Challenge (`built/OS98Challenge.png`) vs the design. Differences:
    - 1 star, because 1:17 is over 75 s by the spec's thresholds. The design shows 3 stars for 1:12.
    - The high-score table holds real saved runs only (none yet) plus the radio-only baseline; the design has three sample callsigns.
    - "Harder: flood + jammer" is not built.
    - The debrief header says "offline, from this run's numbers" instead of "AI".
    - The handwriting font (Mr Dafoe) is replaced by italic Pixelify, avoiding another download.

## 2026-12-03 · 06-retro-os-shell · Step G: VCR boot, rewind, Phantom System 8, GhostPilot home and Operator
- Built:
  - `src/ui/shell/Tapes.tsx`: the VCR dual boot (tape A/B cassettes, PRESS START, the deck) and the rewind transition, which shows a progress bar and then loads the other tape.
    - The rewind bands slide sideways and the noise band rolls; nothing changes brightness, so nothing flashes.
    - The Plain mood and `prefers-reduced-motion` drop the bands entirely and shorten the rewind to 0.5 s.
  - `src/ui/skins/phantom8/`: Phantom System 8. A menu bar with the ghost menu (Operator Stack, Listen, Mood, Swap Tape), striped silver title bars, right-hand desktop icons, a status strip and a Mailbag table built from the verified edition.
    - The same Receiver, Telegram Office and Operator apps run inside it through the shared `useTitleBar` and `Window` contract.
  - `src/ui/skins/pilot/PilotHome.tsx`: the GhostPilot launcher (P300 alert bar, 9 apps) and the Operator on the phone, which answers from signed pages with a SOURCE citation.
  - App flow: on a desktop the app opens on the boot screen, then GhostOS 98 or Phantom System 8. "Switch/Swap Tape" plays the rewind, and phones get GhostPilot.
  - Deep links: `OSBoot`, `OSRewind` (frozen at 68% like the design), `OSPhantom`, `OSPhantomMore`, `PDAHome`, `PDAOperator`.
  - Fonts: self-hosted Big Shoulders Display, Mr Dafoe (OFL), Permanent Marker and Special Elite (Apache 2.0) for the boot and Phantom designs.
- Tests: `npx vitest run` → 56/56 passed, `tsc` is clean, and the build works.
- Caught:
  - Hook 3: the Phantom menu bar defaulted to the title "Finder", a vendor's file-manager name. Renamed to "Ghost HD". The "Control strip" label, a vendor feature name, became "Status strip". The design's tape label "platinum windows", a vendor theme name, became "silver windows".
  - Hook 3: Phantom desktop labels on the design's lighter stripe (`#6574b0`) were 4.49:1. Stripes are darkened to `#4c5891`/`#55629c` (at least 5.7:1). Expired Mailbag rows use `#5a5a5a` on white (6.9:1), not `#9a9a9a` (2.8:1).
  - The first Phantom screenshot had the OSD overlapping the menu bar. It now sits below the bar, with its own offsets.
  - The GhostPilot Operator deep link opened with an empty answer, because the pages load after the first render. It now answers the drafted question once the pages are in.
  - An interrupted screenshot run left a `vite preview` server on port 4173, and the next run would have shot the stale build. `scripts/dev/screens.ps1` now stops any leftover preview server first.
- Screens (`docs/screenshots/built/` vs `design/`):
  - OSBoot: close to the design. Differences: the PRESS START focus ring is visible, the selected tape uses a teal glow, the deck is the same, and the note adds the DEMO label.
  - OSRewind: matches the layout (bands, OSD, card, 68% bar). The bands are flat colour blocks without the design's blur.
  - OSPhantom: the Receiver shows the real P300 (RIVERSIDE), not the design's EAST-DIST sample. The Telegram Office is the shared sound app, so it shows SEND/LISTEN plus the seal box instead of the typewriter card with Morse…. The Mailbag lists the 6 signed pages. The menu-bar clock shows tape time.
  - PDAHome: the grid matches. I'm Safe, Mailbag, Morse and Settings are marked "soon". The handwriting area is not built.
  - PDAOperator: the question box, a cited answer from P320 and SOURCE: P320 ✓ 14:02 · OFFLINE.

## 2026-12-03 · verification · The test run before the Step G commit failed
- What happened: the `npx vitest run` in the Step G commit command reported 26/34 tests and 6/10 files passing, plus "unhandled errors", and the commit went ahead anyway. My mistake: that command didn't stop when the tests failed.
- Check: three full runs straight afterwards were all 11/11 files and 56/56 tests. `docs/hook-log.md` shows no hook test run overlapping it (the last hook run was 18:00 UTC; the commit was 18:10 UTC). The full output of the failed run wasn't saved, so the cause is not confirmed. My best guess is a test worker that failed to start under load, since 10 files were collected instead of 11.
- Change: from now on test output goes to `.cache/tmp/*.txt` so it can be inspected, and commit commands check the test exit code first.

## 2026-12-03 · 01-page-format · Clear Channel mode for emergency pages (Requirement 5.3)
- Built:
  - `src/core/page/clearchannel.ts`: a pure function that turns an emergency page (P300–P399) into WHAT / WHERE / DO THIS / FROM fields.
    - Each field is copied from the page's labelled rows, including continuation rows. If the page doesn't label it, WHAT, WHERE and FROM come from the signed header.
    - VALID TO always comes from the signed header expiry, the same value freshness checks use.
    - Sealed and non-emergency pages return null.
  - `src/ui/shell/ClearChannel.tsx` and `clearchannel.css`: the takeover from `designs/retro-os/OSAlert.dc.html`.
    - Shows ▌▌ PAUSE · TAPE HELD on an opaque, static stage, so no scanlines, vignette or animation reach it.
    - Large plain type, the seal line, Read aloud (Web Speech, offline voice preferred) and Back to the tape (focused on open, Esc also closes).
    - The app behind is made `inert`.
  - It opens whenever an emergency page that passed the seal check is opened: Receiver page entry and Fastext, Operator citations, Signal Integrity "Details…", GhostPilot "Open P300", the alert bar and the page rocker. Forged, unknown and unreadable pages never take over the screen.
  - Real vs demo: only a page signed by a non-demo key AND not marked demo is a real alert, and only a real alert uses `role="alert"` (assertive). Every demo alert keeps the permanent DEMO / FICTION · NOT A REAL ALERT label and opens as a polite modal dialog. With the demo edition, the assertive path never runs.
  - Deep link: `?screen=OSAlert`.
- Tests:
  - `npx vitest run` → 12/12 files, 60/60 tests. `tsc` is clean and the build works.
  - Property runs: `01-page-format, Property 10 (added)`, Clear Channel shows only what the signed page says. (a) 500 runs over any emergency page: page fields appear in the visible text, header fields equal the header, and VALID TO equals `expires`. (b) 300 runs over labelled pages: every field round-trips exactly.
  - `ClearChannel.test.tsx`: the demo label is present and not assertive; a real alert is `role="alert"`; a demo page signed with a real key, or a real page signed with the demo key, still counts as a demo.
- Hook 3 findings (fixed):
  - `base.css` named the vendor font "Courier New", and the generic aliases `system-ui` and `ui-monospace` resolve to named vendor UI fonts. The stacks now list only self-hosted open fonts, then plain `monospace` or `sans-serif`.
  - The first Clear Channel draft used `system-ui`. It now uses IBM Plex Mono (OFL, self-hosted, as in the OSAlert design).
  - The first draft left the app behind the modal focusable. It is now `inert`.
- Decision: Phantom System 8 now opens the Receiver on P100. P300 would trigger Clear Channel immediately. The `?screen=OSPhantom` deep link still shows P300, as the design does.
- Screens: `built/OSAlert.png` (1440×900) and `built/OSAlert-narrow.png` (540 wide) vs `design/OSAlert.png`. Differences:
  - The stage is opaque black; the design shows the dimmed desktop behind.
  - No tape counter.
  - No "Ask the Operator" button.
  - Notes are a bullet list where the design has a SHELTER field.
  - The tagline says "for alerts", not "for real alerts", because demo alerts open in it too.
  - The kicker reads RIVERSIDE from the signed page, where the design's sample says EAST-DIST.

## 2026-12-04 · 02-carriers · Tone safety measured on the real audio
- Added `tests/carriers/tones.spectrum.test.ts`. It measures the audio we actually send instead of trusting the protocol's documentation.
- Method: Hann-windowed Goertzel over 0.1 s windows (10 Hz resolution) at 853, 960 and 1050 Hz, ±10 Hz.
- First a control test proves the detector works: a synthetic 853 + 960 Hz pair scores above 30% per tone, while the original chime (E6, G6, C7) scores under 1%.
- `02-carriers, Property 11 (added)`: no ggwave frame we send has more than 1% of any window's energy at a forbidden tone. 15 runs of random 16–140-byte frames, lead-in and tail included. Measured worst case: 0.0008%.
- Caught: nothing.

## 2026-12-04 · offline · Service worker and the airplane-mode demo
- The gap: tech.md calls for a service worker, and product demo #1 is "two phones in airplane mode". Without one, a phone that loaded the app and then went offline could not send or listen: the ggwave modem is a lazy chunk, fetched on first use.
- Built:
  - `scripts/build/sw-plugin.ts`: a dependency-free Vite plugin that writes `dist/sw.js` at build time. It precaches all 24 files (app JS/CSS, the ggwave chunk, fonts, the signed pages, the forged samples), with a version hash of every file.
    - First install takes control at once. Later updates wait until every tab is closed.
    - Deep-link navigations are served `index.html` from the cache.
  - `src/main.tsx` registers it in production builds, and loads the modem 1.5 s after the page loads.
  - `scripts/check-dist.ts` (`npm run check:dist`): every precached file exists, every built asset and page is precached, and CSS font URLs resolve. First load is 86.3 KB gzipped against the 150 KB budget; the full offline cache is 591 KB.
  - `scripts/dev/offline-check.mjs` drives real headless Chrome over the DevTools protocol: load once, stop the server, then test the app with no network.
- **Caught by the offline check:** the first version installed and cached all 24 files, but after the server stopped the page came up blank. The diagnostics showed every response carried `Vary: Origin`, so `caches.match()` missed whenever the request headers differed from the precache request.
  - Fix: match with `ignoreVary: true`. Some hosts send `Vary` headers too, so the fix also matters once deployed.
- Result after the fix, all passing with the server stopped:
  - the app and the signed P300 telegram load from the cache
  - the ggwave modem loads, decodes P300, and the seal check passes
  - a forged telegram is rejected
  - `?screen=OSAlert` opens Clear Channel
- Tests: `npx vitest run` → 13 files, 62 tests passed. `tsc` is clean for both configs.

## 2026-12-04 · review · Safety review of the whole repo against safety.md
- Sweep over `src/`, `public/`, `scripts/`, `index.html` and `README.md`:
  - Trademark and vendor names: none in shipped text. Hits were the word "windows" for app windows and my own comments; I reworded the comments that named vendor features.
  - Film and recording names: none.
  - `role="alert"` / assertive: only on Clear Channel's real-alert path.
  - Animations: only the rewind (sideways slide and a rolling noise band, each pixel changing at most about once a second; removed by Plain and reduced motion) and the 90 ms level-meter bars.
  - Timers: clocks and the level meter only. Nothing blinks.
- Fixed:
  - The Signal Integrity dialog (forged P300) had no DEMO label. Added "DEMO / FICTION · NOT A REAL ALERT", black on #ffd84a (15:1).
  - Operator answers that quote a demo page (for example P300's flood text) had no label. `Citation` now carries `demo`, and every such answer shows the label. Test added.
  - Rewind on-screen text sat on bands as bright as #c3c3c3: white was 1.9:1 and the teal "CH 03 · TRACKING" was 1.2–2.6:1. Added a dark backing: about 14:1 and 6.9:1.
- Checked, no change needed:
  - Teletext is real text in a 40-column grid with aria-hidden mosaics.
  - The EAS/WEA tone guard plus the measured spectrum property.
  - Touch targets are at least 44 px on coarse pointers: Clear Channel 58 px, GhostPilot 44–76 px.
  - Callsigns are anonymous, location is never read, and the family key stays in component state.
  - The demo private key is not in `dist/`.
- Tests: `npx vitest run` → 13 files, 63 tests passed.

## 2026-12-04 · 06-retro-os-shell and 05-editor-and-operator · New property tests caught two bugs
I mapped the draft properties of specs 05 and 06 to tests for the first time: the window manager (06 P1, P2) and the Operator (05 P3, P4, P5; P1, P2 and P6 belong to the unbuilt Ghost Editor and radiogram writer). The first run: 3/6 passed, 3 failed.

- **Caught (06):** `06-retro-os-shell, Property 1: exactly one open window is focused whenever one is open` and `Property 2: the focused window is the top visible window`.
  - Counterexample for both: `[{ type: "focus", id: "city" }]` on an empty desktop. Seeds `123665110` (path `3:1:0:1`) and `1703277744` (path `1:1:1:1:1`).
  - **Bug:** `deskReducer` accepted `focus` for a window that isn't open. It set `focus: "city"` and used up a z value, leaving a dangling focus.
  - Effect in the app: anything that focuses a window just as it closes would leave the Phantom System 8 menu-bar title and the taskbar's pressed button pointing at a window that no longer exists.
  - **Fix:** `focus` (and the shared raise step) ignores ids that aren't open.
- **Caught (05):** `05-editor-and-operator, Property 5: stale pages and pages that failed the seal check are never cited`.
  - Counterexample: the question `"s"` against P100, issued 1,600,000,000 and expiring one second later, with rows `["", "S"]`. The Operator quoted "S" and cited P100 after it had expired. Seed `1781274309`.
  - **Bug:** `answer()` never checked freshness, so it would cite expired pages, for example last night's shelter list.
  - Forged pages were already safe, because callers pass only pages that passed the seal check; the test checks that path too.
  - **Fix:** `answer(question, genuinePages, now)` drops stale pages, and every caller passes the tape-time `now`.
- After the fixes, replaying the counterexamples gives focus on an empty desk = `null` with 0 windows, and the stale P100 gets 0 citations.
- Tests: `npx vitest run` → 14 files, 68 tests passed. `tsc` is clean.
  - New property runs: 06 P1 1000, 06 P2 1000, 05 P3 500, 05 P4 500, 05 P5 500, 05 P7 (added: sealed pages never cited) 300.
  - New example test: the Operator app never quotes a page after it has expired.

## 2026-12-04 · specs · Ticked the tasks that are built and tested
- Wrote `scripts/dev/tick-tasks.mjs` and ticked 34 of 62 tasks: 01 8/10, 02 7/11, 03 4/8, 04 7/11, 05 2/10, 06 6/12.
- A task stays unticked when part of it is missing, for example a unit test, double-height text, a Nixie counter, or a property test that hasn't been written yet.

## 2026-12-04 · 06-retro-os-shell · App registry, and screens batch 1 (I'm Safe, Pass It On, Morse Beacon, Numbers Station)
- Built:
  - `src/ui/apps/registry.tsx`: one list of apps, each with an id, title, label, window placement and the designs whose deep link opens it. The GhostOS 98 Haunt menu (Programs, now 2 columns), the Phantom System 8 ghost menu, the GhostPilot launcher and the `?screen=` router all read it, and `AppCtx` carries the edition, tape time and skin to each app.
  - `src/ui/apps/common.css` styles each app's building blocks per skin (GhostOS 98, Phantom System 8, GhostPilot LCD).
- Apps, each built on existing core code:
  - **I'm Safe** (`?screen=OS98Safe`, `PDASafe`): radiograms (`check`, `formatRadiogram`, `fitsOneFrame`) and family sealing (`sealRows`, `numberGroups`). A rule-based, offline shortener only uses phrases the person said or tapped. The shelter name comes from the signed P310.
  - **Pass It On** (`OS98Relay`): `envelope` and `forward` for the relay chain (CIVPROT → ECHO-7-4 → LANTERN-3, hop 2 of 6), `remainingSeconds` for the candle, and a Haunted City `posterAdvice` tip labelled SIMULATION · FICTION. No streaks or leaderboards.
  - **Morse Beacon** (`OS98Morse`): `toMorseString`, `flashSchedule`, `maxFlashesPerSecond` and a 600 Hz beep through the tone guard. Torch is behind feature detection, with the screen flash as fallback.
  - **Numbers Station** (`P8Sealed`): sealed P712 as number groups, `unsealRows` with the family key, number groups read aloud, and the key card labelled DEMO KEY · NOT A SECRET.
- Caught:
  - Hook 3 (Morse): if a message ran longer than 30 s, the next loop started on top of the current one, which would double the flash rate. `loopDelayMs()` now waits for the message to end. Test added.
  - My Safe test expected CHECK 18 for a radiogram with 20 words, an arithmetic slip in the test. The code was right.
  - Vitest ran 15 workers and crashed with "heap out of memory" and ggwave "Aborted()". The machine had 1.3 GB of its 74 GB commit limit free. Capped Vitest at 4 workers; two full runs then passed, 18 files and 75 tests.
  - The screenshot script produced 3 identical images. A stale `vite preview` (Vite 8 allows one per project) refused to start, and the reused Chrome profile served the old build from its service-worker cache. `screens.ps1` now uses a fresh profile and `--bypass-lock`, and so does the offline check.
- Screens (`docs/screenshots/built/` vs `design/`):
  - OS98Safe: voice recording replaced by a text box.
  - P8Sealed: no band dial or repeat counter, and the unseal result appears inline.
## 2026-12-04 · 06-retro-os-shell · Screens batch 2 (Read On Air, Shelters, Newsflash)
- Apps, each built on existing core code and registered with its design:
  - **Read On Air** (`?screen=P8OnAir`): the script comes from `onAirScript` (`src/core/carriers/onair.ts`), which spells page numbers and codes in ICAO words and adds "DEMO. FICTION. NOT A REAL ALERT." for demo pages. Channel buttons pick P101, P100, P310, P300 or P320. "Read it for me" uses offline speech and highlights the line being read. "Check my level" reads the microphone and reports dBFS with advice (`levelOf`). Venue tips are fixed text per channel, with no AI.
  - **Shelters** (`P8Shelters`): the signed P310 beside a hand-drawn pin board of the demo world. `shelters(page)` reads the statuses from P310 (Library basement is FULL), `pinFor` puts each pin at the matching landmark, and the directions are quoted word for word from the page.
  - **Newsflash** (`P8Newsflash`): the P300 telegram in a Seal Inspector, with a table of all 137 bytes (version, page, issued, valid, key id, event, area, text, P-256 signature) and the key words of the signing key.
- Caught:
  - The design's route line, "CIVPROT → ECHO-7-4 → you (hop 2/6)", would be untrue for a telegram straight from the edition. The app says "Straight from the edition (hop 0 of 6)".
  - Hook 3 (Shelters): the status words used inline colours. On the GhostPilot LCD (#a9b98f) "full" was 2.8:1 and "open" 3.8:1. They are now classes: 5.9:1 or better on the white panels, and the LCD ink (7.7:1) on GhostPilot.
  - Hook 3 (Shelters): the window relied on the DEMO row inside the Teletext page. It now also shows the "DEMO / FICTION · NOT A REAL ALERT" strip, like the other apps.
- Screens (`docs/screenshots/built/` vs `design/`):
  - P8OnAir: the design has a dark teleprompter with large serif text, an analog VU-needle window and a "Repeat ×2" button. The build has numbered script lines with the current line highlighted, a bar meter, a channel picker and the DEMO strip. The design's "the Operator (AI) shortens the script" became fixed venue tips. The pace reads about 80 s for the full P310 script (38 s in the design).
  - P8Shelters: the design uses two windows on a cork board, a dashed route from "you" to the gym and AI-written directions. The build is one window with plain map styling, no route line, and directions quoted from P310. Shelter names come from the demo edition, not the mock.
  - P8Newsflash: the design pairs the inspector with a "newsflash came through by sound" dialog and a wax-seal graphic. The build is one window with the telegram text on top, the byte table, and "Inspect the forged copy". Sizes are measured (137 bytes, about 9 s) instead of the mock's 118 bytes and 12 s.
## 2026-12-04 · 06-retro-os-shell and 03-relay-protocol · Screens batch 3 (Signal Lost, Mailbag, Setup)
- Apps, registered with their designs and in all three menus:
  - **Signal Lost** (`?screen=P8SignalLost`): a registry app with a new `takeover` flag, so both desktop skins draw it over the whole screen (above the windows and the tape OSD, below the scanlines, and always below Clear Channel). Both desktops open it when the browser fires `offline`, but not on an offline start. It lists the pages held, the newest issue time, and the fresh emergency and sealed pages (`offlineSummary`). Its buttons open the Mailbag, Listen and the Morse beacon. Any key except Tab, a modifier, or Enter/Space on a button closes it. On GhostPilot it is a plain LCD card.
  - **Mailbag** (`PDAMailbag`): For you, Fresh and Stale lists from the core `groups()`, built from the pages that passed the seal check. Rows open the page, or the Numbers Station for a sealed page. The GhostOS 98 Mailbag icon and Haunt-menu item, the Phantom ghost menu and the GhostPilot Mailbag button now open it. The swap arrives with item 5.
  - **Setup** (`OS98Setup`): a four-step wizard for area, language, test card and practice drill. The area and language are stored on this device in `src/ui/data/settings.ts`. Unknown stored values fall back to the defaults, so a damaged or location-like entry is ignored. The test card is our own design (Teletext colour bars, 8 grey steps, QR-style finder squares and the ghost). "Test camera" opens and closes the camera without recording. The chime is the original `playChime`, and the drill opens the demo P300 in Clear Channel.
- Changed:
  - `groups()` now means what the design shows. "For you" holds sealed family pages, like FidoNet netmail. "Fresh" holds every other fresh page with this area first. "Stale" holds expired pages. The old rule put every page for this area under "For you", which left "Fresh" empty for the whole demo edition. Nothing else used it. The Mailbag test covers the new grouping.
  - The area is now a setting. It was hard-coded as `'RIVERSIDE'` in three files. The Receiver, the Telegram Office listener, the Seal Inspector and I'm Safe all read it.
- Caught:
  - The Seal Inspector always said "for your area · fresh until …", even for another area or an expired telegram. It now checks both.
  - The first Setup screenshot stacked the art above the form. `.gs` in common.css loads after `setup.css` and set the column layout. Fixed with `.gs.setup`.
  - On GhostPilot, the Mailbag deep link lit the Listen button. The Mailbag button is lit now.
  - Signal Lost contrast: the design's 55% noise put white text on greys as light as 3.2:1. The noise is now 35%, and the OSD lines and the footer have a dark backing.
- Screens (`docs/screenshots/built/` vs `design/`, plus `built/P8SignalLost-plain.png` with reduced motion):
  - P8SignalLost: same layout. The headline says "No connection needed…" and adds a preview line while the computer is online, because it is not offline during the screenshot. It shows real counts (6 pages, edition 1, newest 14:40) instead of the mock's 42 pages and edition 14, and adds the DEMO strip. With reduced motion, the noise, tracking bands and colour-split title are gone, as are the scanlines.
  - OS98Setup: the same wizard. The desktop icons stay visible, "· FIRST RUN" is not in the OSD, the checkboxes start unticked, there is an extra "Test camera" button, and the finder squares have a white quiet zone so a camera can see them.
  - PDAMailbag: the same groups and rows from the real edition: P712 sealed, then 300, 310, 320, 100 and 101, and nothing stale yet. The Swap mode note and the "Swap now" button come with item 5. The design's 45% opacity for stale rows is replaced by full-contrast text marked EXPIRED.
- Ticked: 06 task 8 (Signal Lost screen) and 03 task 5 (number groups, built in batch 1 and tested in the Numbers Station test).
- Tests: `npx vitest run` → 24 files, 88 tests passed. `tsc` is clean for both configs. The offline check passes.
## 2026-12-04 · 02-carriers · QR: Poster Maker and camera scanner
- Core:
  - `qrBytes` and `receiveQR` in `src/core/carriers/qr.ts`: a scanned text or URL goes through unpack, decode, the page rules and the seal check, the same path as `receivePage`. It never throws.
  - `qrdraw.ts` (qrcode at level M → module matrix, SVG path, RGBA pixels) and `qrscan.ts` (jsQR) are pure. The UI loads them on first use, so they sit in their own chunks: qrcode 9.0 KB and jsQR 47.6 KB gzipped. The first load stays at 106.2 KB of the 150 KB budget, and the service worker precaches both chunks for offline use.
- Apps (in all three menus; the GhostOS 98 "Poster Maker soon" item is gone):
  - **Poster Maker** (`?screen=OS98Poster`, `PDAPoster`): pick any unsealed page. It defaults to the lowest emergency page, because the edition map fills in whatever order the files arrive. The poster has the DEMO strip, the page's title bar as the headline, one QR code holding the whole signed page, the body lines as the summary, the issuer's key words, and 8 tear-off tabs. Print uses A4 CSS behind an `html.printing-poster` class, so other print buttons are unaffected. "Copy link" gives the `#p=` link for a manual test. Pass It On's "Print QR poster" now opens it.
  - **QR Scanner** (`OS98Scanner`, `PDAScanner`): reads the camera with jsQR (720 px frames every 150 ms, dark-on-light only), a photo (both polarities), or a pasted link. Genuine pages are shown with the seal line, freshness and area. Forged and unknown-key pages are withheld. A genuine emergency page that matches the stored copy opens in Clear Channel, as it does in the Receiver.
  - Opening the app at `/#p=…`, which is what a phone camera does with the poster's code, goes straight to the scanner. Phones get GhostPilot and desktops get GhostOS 98, and the page is read and checked on load.
- Measured: the demo pages make links of 839–934 bytes, so QR versions 23–25 (109–117 modules). At 60 mm that is about 0.5 mm per module.
- Tests:
  - `tests/carriers/qr.scan.test.ts`: every demo page goes page → link → QR modules → pixels → jsQR → seal check and comes back genuine and identical. The forged P300 fails, and junk text is reported, never thrown.
  - App tests: poster text, and the sheet carrying the DEMO label and a drawn code. Scanner: genuine shown and Clear Channel opened; forged withheld with no text leaking; junk reported.
- Caught: my Poster Maker test expected P300 as the default page, but the test edition listed P310 first and P310 is in the emergency range too. The real edition loads pages in network order, so the default was not stable. Pages are now sorted before choosing.
- Print check: `node scripts/dev/poster-print.mjs 300` prints through Chrome DevTools. Sheet 190.0 × 277.0 mm (A4 inside 10 mm margins), QR 60.0 mm, headline 80 px. Output: `docs/screenshots/built/OS98Poster-P300.pdf` and `-print.png`.
- Screens: `OS98Poster`, `PDAPoster`, `OS98Scanner` and `PDAScanner` (opened by a P101 `#p=` link) are in `docs/screenshots/built/`. These screens have no reference design. `screens.ps1` now skips the design shot when there is no design file.
- Ticked: 02 tasks 2 and 3.
- Tests: `npx vitest run` → 27 files, 96 tests passed. `tsc` is clean, and `check:dist` passes.
- Hook 3 (common.css), found on the GhostPilot scanner screenshot: the paste-link placeholder used the browser's default grey, about 3:1. Placeholders in `gs-field` are now #595959 on white (7.0:1) and #2e3a22 on the LCD (5.8:1).
## 2026-12-04 · 05-editor-and-operator · Ghost Editor (offline) and The Station
- Core (`src/core/editor/`, build time only; a new test proves nothing in `src/ui` imports it):
  - `split.ts` numbers the sentences S1, S2, … It keeps decimals ("4.1 m"), abbreviations ("St.") and bullet lines intact.
  - `extract.ts` is a rule-based extractor in place of the LLM call, so the editor needs no network and no key. It sorts sentences into the Clear Channel fields (WHAT, WHERE, DO THIS, FROM, VALID TO, NOTE) and only ever deletes words, so a fact never holds a number its sentence lacks.
  - `validate.ts` is the traceability gate. A fact must cite sentences that exist, and every number or time in it must appear in a cited sentence. It treats extracted facts, typed facts and model output the same way.
  - `compose.ts` lays out the page with a fixed template and builds the telegram. The telegram is the headline, then STOP, the first DO THIS clause cut back to whole clauses, then STOP and SEE P<page>. It always fits `fits(area, text)`. A literal "stop" in the text becomes HALT, so it never reads as the separator.
  - `bulletin.ts` reads the bulletin header (page, area, times). `suggest:` lines add facts that face the same gate.
  - `draft.ts` runs the whole pipeline and the check lamps: facts traced, what and do-this, fits 40 × 24, page ≤ 2 KB, telegram ≤ 140 B and valid-to matches all block signing; plain language and translations are warnings only.
- `scripts/ghost-editor.ts` (`npm run editor`):
  - It drafts every bulletin in `scripts/bulletins/` into `public/editor/drafts.json` and prints sentences, facts, the page grid, the telegram and the checks. Nothing is signed.
  - `--approve <CALLSIGN> <page>` records an approval in `scripts/bulletins/approvals.json`, with the SHA-256 of the exact page and telegram. It refuses a blocked draft, and anything that is not an anonymous callsign.
  - `sign-pages.ts` signs a draft only if it is approved, unchanged and passes every blocking check. If a draft is not signed, any older signed copy of it is removed.
- Demo bulletins (fiction):
  - **P301 evening update**: 9 facts, all traced. The telegram is "FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P301", 137 B. One note is left off for space. Ready for a person to approve.
  - **P302 shuttle notice**: 2 unchecked suggestions are rejected: "no source sentence", and "5.2" is not in S2. Signing is blocked.
- The Station (`?screen=OS98Station`, `PDAStation`, in all three menus; "The Station soon" is gone):
  - Teletype: the bulletin with sentence IDs.
  - CRT: the draft page, marked UNSIGNED DRAFT.
  - Check lamps: a shape and a word for each check, never colour alone.
  - Patch bay: pick a fact to light its sentences; rejected facts are listed in red with the reason.
  - Telegram, and Sign & Broadcast, which stays disabled here. Signing needs a person and the issuer key, and neither belongs in the browser.
  - It reads only `public/editor/drafts.json` and checks every record before showing it. The service worker precaches the file, so The Station also works offline.
- Sign edition (hook 7): `.kiro/hooks/07-sign-edition.json` already runs editor → signer → verifier. With the editor built, the chain runs end to end. I ran the three steps by hand, not through the hook, because the hook records a person's approval:
  - The editor drafted 2 bulletins. The signer signed the 6 edition pages and reported both drafts unsigned. The verifier passed.
  - Approval test: P302 was refused (blocked). "Bob" was refused (not a callsign). LANTERN-3 approved P301, and the signer signed it (1219 B, telegram 137 B), which the verifier accepted.
  - I then changed "180 beds" to "200 beds". The signer reported "changed after LANTERN-3 approved it" and withdrew `p301.json`.
  - Afterwards I removed the test approval and restored the committed edition. No draft is approved, because approving is the person's decision.
- Caught:
  - First editor run: S2, "…River Ash is at 4.1 m … will peak at 4.4 m …", was filed under WHERE, not WHAT. That left the page with no WHAT and blocked it. The river-level pattern used `[^.]*`, which stopped at the decimal point in "4.1". The extractor works one sentence at a time, so the pattern now uses `.*`.
  - First telegram for P302: "SHUTTLE BUS STOP WAIT AT STOP WITH ONE BAG AND LET". It was cut word by word, ended on "LET" and lost the SEE P302 pointer. The bus "stop" also read as the separator. Now the headline and pointer always stay, the action is cut back to whole clauses and never ends on a word like AND or WITH, and a literal stop becomes HALT.
  - The adversarial property's vacuity guard failed once: 40 accepted facts in 400 runs, below its floor of 50. This was not a bug in the gate; the generator rarely made traceable facts. It now also generates facts copied from real sentences, and both sides stay above 200 in repeated runs.
  - The Station test could not find the "F1 WHAT" button. The patch-bay spans had no spaces between them, so the accessible name read "F1WHATS2…", which is also bad for screen readers. Added spaces.
- Property tests (fast-check): `05-editor-and-operator, Property 1` over 400 generated fake bulletins (every extracted fact is accepted and traced), `Property 1 (adversarial)` over 400 runs (the gate accepts exactly the traced facts), and `Property 2` over 250 runs (the telegram fits and signs to 140 B or less, and always ends SEE P<page>).
- Ticked: 05 tasks 1, 2, 3, 5 and 6, and 06 task 10. All registry apps are in all three menus, and the Phantom ghost menu also gained Receiver and Telegram Office. Haunted City stays on GhostOS 98, the tape its designs belong to.
  - 05 task 4 (translations) is still open.
  - The Station's teletype shows the bulletin the editor read. Typing a new one in the browser would need the editor in the browser, which `structure.md` rules out.
