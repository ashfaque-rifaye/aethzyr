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
## 2026-12-04 · 03-relay-protocol · Pages kept in IndexedDB, and the Mailbag swap
- Store (`src/ui/data/store.ts`): a hand-written IndexedDB wrapper with no library. Each record holds the signed page bytes, hops, relay chain, carrier and receive time.
  - Records are checked again on every load, so a page edited inside the browser's storage is rejected like any other forgery.
  - Without IndexedDB (some private windows) everything still works for the session, and opening gives up after 3 s.
- Pages (`src/ui/data/edition.ts`): the edition is now a small store that apps subscribe to.
  - On load it shows the network or offline-cache edition first, then merges the stored pages and stores the edition's own pages.
  - `receivePages` checks, keeps and publishes pages that arrive by QR, sound or swap. Forged, unknown-key and unreadable pages are never kept, and an older copy never replaces a newer one. Past 300 pages, the core eviction rule picks what goes.
  - `forgetPages` empties the device for trying a swap. The edition returns from the offline copy on reload; pages that came by QR, sound or swap do not.
- Core:
  - `src/core/relay/inventory.ts`, the page list: 3 + 12 bytes per page, so up to 11 pages fit one sound frame. Short lists are padded to ggwave's 16-byte floor, because an empty list is only 3 bytes. It travels as a `#inv=` link for QR.
  - `wanted()` picks what to send: fresh pages with hops left that the other device lacks or holds older.
  - `src/core/relay/bundle.ts`, the sound bundle: a deflated blob of pages. Each page keeps its hop count and relay chain, so the hop limit still holds after a swap.
  - Page links can carry `&h=<hops>` (`qrHops`).
- Mailbag swap (`?screen=PDAMailbag`, `OS98Mailbag`):
  - **Swap now** shows my page list as a QR code, with **Play my list by sound**.
  - **Give pages** reads their list (QR Scanner, sound, or a pasted link) and lists what they lack, each forwarded one hop with this callsign. It sends those pages as one `#p=` QR code per page, or as a sound carousel played twice.
  - **Listen for pages** reassembles carousel frames, then unpacks, seal-checks and keeps each page.
  - The QR Scanner now keeps genuine pages and hands a scanned page list to the Mailbag. A phone camera opening `/#inv=…` lands in the Mailbag.
- Specs: added 03 Properties 9 (a swap sends only what is missing, and afterwards nothing fresh is missing) and 10 (the codecs round-trip and refuse other bytes) to `design.md`, with the byte layouts. Started `docs/spec-refinement.md`, which `structure.md` lists, with this and the item 2 and item 4 spec changes.
- Tests:
  - `03-relay-protocol, Property 9` (1,000 runs).
  - `Property 10` (500 + 200 + 300 runs): page list and link round-trip, bundle round-trip with hops and relay chain, sound frames 16–140 bytes, and junk refused without throwing.
  - End to end: B's missing pages go over shuffled, repeated carousel frames and arrive genuine, a forged page in the same bundle is refused, and afterwards nothing is missing.
  - Mailbag app: `toSend` forwards one hop and never sends stale pages, and the panel works out what a pasted list lacks.
- Browser check: `scripts/dev/mailbag-check.ts` runs in real headless Chrome; all 12 steps pass.
  - Online, the 6 edition pages reach IndexedDB.
  - P150, a page not in the edition and signed by the demo key for the check, arrives by `#p=` link at hop 2 and is kept.
  - A forged P150 is rejected and stores nothing.
  - With the server stopped, an offline reload still lists P150 (from IndexedDB) and the edition pages.
  - `offline-check.mjs` still passes, and the first load is 114.6 KB of the 150 KB budget.
- Caught:
  - The QR Scanner kept the page before checking for Clear Channel, so an emergency page opened its takeover only after the IndexedDB write. The scanner test caught it, because `openPage(300)` was no longer called in time. Alerts now come first, then storage.
  - The first Mailbag screenshots, in both skins, stuck on "Opening the Mailbag…". `load()` waited for IndexedDB before showing anything, and IndexedDB never answered under the screenshot's virtual-time budget. A real device with a stuck or blocked database would hang the same way. Now the edition shows first, stored pages merge in afterwards, and opening the database gives up after 3 s.
  - My first bundle carried only page bytes. Every swapped page would have restarted at hop 0, so the hop limit would have meant nothing. Each page now carries its hops and relay chain, as the envelope does.
- Screens: `PDAMailbag` and `OS98Mailbag` (lists and swap panel), plus `OS98MailbagGive` and `PDAMailbagGive`, opened by a `#inv=` list from a device that holds only P310. It lists the 5 pages that device lacks, each at hop 1 of 6.
- Ticked: 03 tasks 2 (IndexedDB store, with the merge properties from Phase C) and 7 (swap handshake).
- Tests: `npx vitest run` → 32 files, 111 tests passed. `tsc` is clean for both configs.
## 2026-12-04 · 04-haunted-city · The Haunted City on real OpenStreetMap streets
- Data: `scripts/osm-extract.ts` fetches one small town from Overpass, Bakewell in Derbyshire, a market town on the River Wye. The bounding box is 53.2105, -1.6828 to 53.2155, -1.6655.
  - The town's 92 road ways become 195 nodes and 209 edges: 6.8 km of street, with 1 map unit ≈ 1.52 m. The river comes from 5 river ways.
  - It writes `src/core/sim/osm-town.data.ts` (5 KB, bundled), with no runtime API calls.
  - The file carries the ODbL 1.0 notice and says that only the layout is real. The raw response is cached in `.cache/osm/`, so the extract can be rebuilt without the network.
  - overpass-api.de answered HTTP 406, so the script falls back to the maps.mail.ru mirror.
- World (`src/core/sim/osm-town.ts`):
  - It builds the street graph and finds the bridges where streets cross the main channel. The first bridge becomes "the Old Mill Bridge".
  - The demo's fictional place names are pinned to real junctions.
  - Districts follow the river (`townDistrict`). `World` gained optional `district`, `attribution` and `riverWidth`. The sim state carries the world's district rule, so `stats()` and forged sources name the right part of town on either map.
  - The grid town (`demoWorld`) stays as the Shelters pin board and as the fixed world of the eight sim property tests.
- Credit and labels: the city map shows "Streets © OpenStreetMap contributors · real streets, fictional places and events", linked to the copyright page, at 12:1. The DEMO / FICTION · NOT A REAL ALERT and SIMULATION · FICTION labels stay.
- Calibration (`scripts/dev/city-calibrate.ts`, seed 2026, 2,000 residents):
  - Phones alone reach 80.9% in 90 s, close to the grid town's 81.0%. The model constants were left alone.
  - Caught: on the first pins, none of the 35 three-landmark placements reached 90%; the best was 89.5%. That would have made the challenge unwinnable.
  - A greedy search over all 48 junctions (`--search`) found a winning trio: the market square, an upper-town corner and the school gates (90.5%, 90% at 1:21). I moved the fictional landmark pins to those junctions and added "the school gates".
  - Now 3 of the 56 three-landmark placements win. The shipped challenge (school gates, market square, bus depot, with the forger at the Low Road) reaches 90.4%, with 90% at 1:23 and 59 forged copies refused.
- Tests:
  - `tests/sim/osm-town.test.ts`: the network is connected and inside the map, the ODbL credit is present, all four districts exist, Riverside is on the river and the shelter is not, runs are deterministic and conserve residents, and the shipped posters win while phones alone do not.
  - `tests/sim/debrief.test.ts` (04 task 11): poster advice and the debrief use only the run's own numbers and the world's own place names.
- Caught: in the first city screenshot, the OSM credit sat on top of the "RIVERSIDE · 162/184 REACHED" line. Moved it to the free top-right corner.
- Screens: `OS98` (city), `OS98Challenge` (90%, 90% at 1:23) and `OS98Relay` (the tip now names a Bakewell-map district and landmark). The design shows a stylised grid; the build shows the real street pattern, with the river 10 units (about 15 m) wide.
- Ticked: 04 tasks 1 (OpenStreetMap town and loader) and 11 (advice and debrief, now tested).
- Tests: `npx vitest run` → 34 files, 118 tests.
## 2026-12-04 · finish · Safety review, docs and the last screenshot pair
- Safety review of the whole repo against `safety.md`, all clean:
  - No vendor names. "windows" appears only for app windows ("grey windows", "silver windows", code comments).
  - No film names, quotes or music.
  - 853, 960 and 1050 Hz appear only in the tone guard (`tones.ts`) and its tests. The 960 in the app registry is a window width.
  - `role="alert"` and `aria-live="assertive"` appear only on Clear Channel's real-alert path.
  - The only animation is the rewind in `tapes.css`, which the Plain mood and reduced motion remove.
  - No geolocation, and family keys are never stored.
- Spec 03 property names: two tests both claimed `03-relay-protocol, Property 9` and `Property 10`. One pair was merge associativity and the inflate fallback, added earlier as "(added)". The other pair was the swap properties, which item 5 wrote into `design.md` as 9 and 10. The first pair is now Properties 11 and 12, in the design and in `tests/relay/relay.property.test.ts`, so each name traces to one property (also in `docs/spec-refinement.md`).
- OSPhantomMore was the one design without a screenshot pair (`docs/screenshots/built/` vs `design/`).
  - Caught: the deep link opened the Operator Stack at (700, 120), directly behind the Telegram Office at (680, 92), so the screen showed only the Telegram Office. Fix in `initial()` in `src/ui/skins/phantom8/Desktop.tsx`: the Operator opens in front at the design's (330, 70), and the Telegram Office opens at (910, 70) on its Listen tab, where the design has its Listen window.
  - Hook 3 fired after each save of `Desktop.tsx`. Only window positions and the opening tab changed, so there was nothing to fix.
  - Differences from the design:
    - The ghost menu is closed.
    - The Operator is a chat window answering "where is clean water?" from the signed P320, with the DEMO label and the source line. The design shows a card stack ("Card 3 of 12") answering a shelter question.
    - The Listen tab is idle (0/140 B, "Press LISTEN NOW…"), where the design shows a reception in progress.
    - There is no Control Panel window: the mood is in the ghost menu and the area is in Setup.
    - The menus are File, Edit, View, Signal, Special (design: File, Edit, Go, Signal), and the clock shows tape time.
- README: "Not built yet" now lists only the 14 open spec tasks, each with what exists and what is missing. Also updated: Status, Features, Quick start (editor, approval, signing, browser checks), deep links for all 23 designs plus the 7 screens without one and the `#p=`/`#inv=` links, a swap walkthrough, the screenshot index, the OpenStreetMap ODbL credit, and the qrcode (MIT) and jsQR (Apache 2.0) credits.
- `docs/kiro-usage.md`: the test, property and bug counts, hook firings from `docs/hook-log.md` (hook 1: 99 firings, 14 FAIL), and the screenshot and check scripts.
- Deleted `.kiro/steering/local-environment.md`, as asked. Commands in this session still keep npm caches and temp files on D:, because C: is still short of space.
- Results: `npm test` → 34 files, 118 tests passed. `npm run build` passes, with both typechecks. `verify:pages`, `check:pages` and `check:dist` pass: first load 117.8 KB of the 150 KB budget, offline cache 863.3 KB. `offline-check.mjs` passes with the server stopped.
## 2026-12-04 · 06-retro-os-shell and 05-editor-and-operator · The last four property tests (06 P3, P4, P5 and 05 P6)
- **Caught (05 P6):** `05-editor-and-operator, Property 6 (writer): every proposal I'm Safe makes from a person's words is accepted unchanged`.
  - Counterexample: `["", ["(!!"], []]`: no words, one shelter named "(!!", no quick-adds. Found after 3 runs and shrunk 12 times. Seed `681690675`, path `2:3:1:4:3:5:6:8:7:7:7:7:8`.
  - `shorten()` threw `SyntaxError: Invalid regular expression: /\b(!!\b/: Unterminated group`.
  - **Bug:** `shorten()` (src/ui/apps/safe/model.ts) builds a regular expression from each word of each shelter name on the signed P310 page, without escaping it. A shelter name with a bracket, "+" or "*" in it (for example "Hall (annex" or "C++ Club") would crash the I'm Safe screen while it renders, and a "." in a name would match any character.
  - Fix: match the person's words against the shelter-name words as plain words, with no regular expression built from page text.
- The writer property passed after that fix, which I didn't trust: a probe of `shorten('we are fine at the hall', ["St. Mary's Hall"])` returned `ALL SAFE X AT ST. MARY'S HALL`, which is not radiogram style. The generator rarely put a shelter's name in the person's words, so the shelter branch almost never ran. The writer property now names a shelter in half of its messages.
- **Caught (05 P6, again):** the same writer property.
  - Counterexample: `[{"names":["𐊀ꓐ"],"words":" we are at 𐊀ꓐ"},[]]`. Found on the first run and shrunk 24 times. Seed `-1061085053`, path `0:0:2:5:4:4:3:3:3:3:3:5:7:8:6:6:6:6:6:6:6:8:6:7:5`.
  - The proposal was `AT 𐊀ꓐ`, but `acceptRadiogram` turns it into `AT`, so the person would check one text and a different one would be sealed.
  - **Bug:** `shorten()` copies the shelter's name from the page into the radiogram with only `toUpperCase()`. Full stops, apostrophes and letters outside A–Z stay in the text ("ST. MARY'S HALL"). A radiogram carries only letters, digits, "/" and "-", and a full stop there means X.
  - Fix: put the name in radiogram style before using it (abbreviation stops and apostrophes dropped, so "St. Mary's Hall" becomes ST MARYS HALL), and leave the place out if nothing is left. The Seal button now also takes only the accepted text.
- 06 P4's coverage guard failed ("expected 145 to be greater than 300"). The property held in every run, so this was not a bug in the alert queue; the runs were too thin.
  - My first guess was the clock: arrivals were stamped relative to the start time while the test clock moved on, so later ones had expired. Stamping arrivals at the time they arrive (and capping clock steps at an hour) only moved it from 145 to 143.
  - The real cause was run length. fast-check's default "small" array size gave a run only a few steps, so few arrivals reached a queue that already held other alerts. Runs now have 4 to 40 steps at "medium" size.
- Found while writing 06 P3 (no failing run, because the property needed the change first): the page open in the Receiver lived inside each desktop, so every tape swap reset it to P100. The rewind card says "Your pages, mailbag and keys come with you".
  - Fix: `src/ui/shell/session.ts` holds the shell state: tape, rewind, mood and the open page. `App.tsx` keeps it above both desktops, and both desktops read the page from there.
  - The Mailbag and the issuer keys were already safe: they live in the edition store, outside every desktop. Family keys are never stored, so the Numbers Station asks again after a swap.
- Found while writing 06 P4: Clear Channel opened only when someone opened an emergency page. Requirement 6.1 and the design's AlertOverlay want it to take over when one arrives.
  - `src/ui/shell/alerts.ts` is the pure queue. An arrival takes over when it passed the seal check, is P300–P399, is for this receiver's area, is fresh, and that copy has not been closed before. Opening an emergency page puts it first. "Back to the tape" closes the alert on screen, and a newer copy raises it again.
  - `receivePages` now tells subscribers which pages it kept, and the Clear Channel provider listens. The edition loaded at start and pages read back from IndexedDB are not arrivals, so a reload never opens three takeovers in a row.
- Found while writing 06 P5: the shell checked only the Plain mood. With reduced motion on and the Haunted mood chosen in the menu, the rewind still ran for 1.8 s with a moving progress bar. The scanlines and the Signal Lost static were still drawn, hidden only by CSS.
  - `src/ui/shell/motion.ts` defines calm as the Plain mood or reduced motion. When calm, `VhsFrame`, `Rewind` and Signal Lost leave the effects out of the page entirely. A calm swap is a still card for 0.5 s with nothing moving and no progress bar.
- I'm Safe now seals only text that `acceptRadiogram` (src/core/relay/radiogram.ts) accepts: radiogram style, at least one word, and 140 bytes or less. The Seal button stays disabled otherwise.
- Tests:
  - `tests/shell/session.property.test.ts`: `06 Property 3` (1,000 runs: any reachable shell state, a switch to either tape keeps the page and the mood, and the rewind lands on that tape) and `Property 3 (Swap Tape button)` (500 runs).
  - `tests/shell/alerts.property.test.ts`: `06 Property 4` (500 runs). It mixes arrivals of any page, area, age and seal verdict with opens, closes, area changes, time passing, window actions, tape swaps and mood changes, and checks every step against a plain model of the alerts waiting.
  - `src/ui/shell/motion.test.tsx`: `06 Property 5` (60 runs rendering the real `VhsFrame`, `Rewind` and Signal Lost in every calm combination), plus a control test that the effects do render in the Haunted mood. `Property 5 (CSS)` reads every stylesheet in `src/ui` and checks that the only animations longer than 200 ms are on effects a calm shell never renders (the rewind bands and noise).
  - `tests/relay/radiogram.property.test.ts`: `05 Property 6` (1,000 runs of any text through `acceptRadiogram`) and `Property 6 (writer)` (1,000 runs of `shorten` with any words, shelter names and quick-adds).
  - 06 P3, 06 P4 and 05 P6 (writer) also count the cases they actually covered and fail if those get too thin: tape switches, alerts raised and closed, proposals, and proposals that name a shelter.
  - `ClearChannel.test.tsx`: a page signed with the demo key that arrives through the real `receivePages` takes over for this area's emergency page, but not for another area's emergency page or for a weather page.
- Ticked: 06 tasks 6, 7 and 11, and 05 task 10.
- `tsc` caught a name clash: `HauntedDesktop` already had a `page` (the signed P300 for the city), and the new `page` prop collided with it. It is now `bulletin`.
- Results:
  - `npm test` → 38 files, 127 tests passed. `npm run build` passes, with both typechecks.
  - `verify:pages`, `check:pages` and `check:dist` pass; the first load is 118.7 KB of the 150 KB budget.
  - In headless Chrome, `offline-check.mjs` and `mailbag-check.ts` pass with the server stopped.
- This is the last feature work before the deadline.
## 2026-12-04 · 06-retro-os-shell · The frame fits every window
- The problem, at 100% browser zoom: the VHS frame had a minimum size of 1024 × 680, and the boot screen a 560 px minimum height plus its deck and note. On a 1366 × 768 laptop, whose browser leaves about 650 px for the page, the top OSD and the bottom of the boot screen were cut off and the page scrolled. Windows were placed for a 1412 × 872 desktop, so some ran off the right or bottom edge.
- Fix: a scaled stage (`src/ui/shell/stage.ts`, `Stage.tsx`).
  - The desktops, the boot screen and the rewind are laid out on a stage 1440 px wide, the width of the reference designs, and drawn with one uniform `transform: scale()`, centred, so nothing is stretched or cropped and the page never scrolls.
  - The stage's height follows the window's shape between 16:10 (900 px, the designs) and 16:9 (810 px), so a 16:9 laptop is filled edge to edge and 1440 × 900 matches the designs exactly. Anything wider or taller is letterboxed.
  - The scale is a plain 2D transform with no `will-change`, so the browser paints the text at its final size and it stays sharp. The Haunted City canvas draws at its on-screen size.
  - Window drags divide pointer moves by the scale. A window always sits fully on the desktop, and a window taller than the room below it scrolls inside instead of running off the screen.
  - Phones and windows narrower than 768 px get GhostPilot, as spec 06 requirement 8.1 says, even from a desktop deep link (`?screen=OS98` on a phone opens the launcher). The handheld now fits the window, and only its LCD scrolls.
- Text size: at 1366 × 768 the scale is 0.948. Every readable text below 15 px (55 rules, plus three inline sizes) is now 15 px, which is 14.2 px on screen. GhostPilot is never scaled, so its smallest text is 14 px.
  - The Station's draft page grew from 13 px to 15 px.
  - Poster Maker's on-screen tear-off tabs show just the page number at 15 px; the printed tabs keep the full line. On a phone the sheet grows taller instead of cutting off its tabs.
- Caught by the new check: an Operator answer, the dial-up text, the forged-page dialog and the relay labels were 14 px inline; the Phantom Mailbag ran past the screen bottom at 1366 × 768; GhostPilot's 17 app buttons pushed the DEMO label off a 390 × 844 screen; and a 404 for `favicon.ico` showed in the console on every page (an original ghost icon is now `public/favicon.svg`).
- `scripts/dev/fit-check.mjs` loads each screen in headless Chrome at each window size and checks four things:
  - whether the page scrolls;
  - whether any text is cut off by a clipping box or the window edge (text inside a box that scrolls counts as reachable);
  - the smallest on-screen text size;
  - console errors.
  It also saves a screenshot.
- Results:
  - `OSBoot`, `OS98` and `OSPhantom` at 1366 × 768, 1440 × 900, 1920 × 1080 and 390 × 844 all pass; the screenshots are in `docs/screenshots/fit/`.
  - Every desktop deep link passes at 1366 × 768, and every GhostPilot deep link at 390 × 844.
  - The poster still prints at 190 × 277 mm with a 60 mm QR code.
  - `npm test` (127), the build, `verify:pages`, `check:pages`, `check:dist` (first load 119.0 KB) and `offline-check.mjs` pass.
## 2026-12-04 · 06-retro-os-shell · Boot screen title, tape captions and the tribute note
- Title: "AETHZYR" is a smaller line above "GHOST SIGNAL" (30 px, wide letter spacing, #9cc8ff, 10:1). "dual boot" was absolutely positioned over the last letters of SIGNAL. It now sits on its own line under the title, right-aligned, 46 px, with a softer glow so it reads cleanly.
- Tapes: each tape has a caption under it, "inspired by Windows 98" (Tape A) and "inspired by Mac OS 8" (Tape B), and a new footer line reads "Original tribute skins. Not affiliated with Microsoft or Apple." The OS names stay GhostOS 98 and Phantom System 8. No logo, icon, font or sound from either company is used.
- `safety.md` changed at the owner's request. The trademark rule now has one exception: exactly those three lines, as plain text on the boot screen and nowhere else. The text lives in one place (`INSPIRED_BY` and `TRIBUTE_NOTE` in `src/ui/shell/Tapes.tsx`).
- The page title is "Aethzyr · Ghost Signal", and so is the README heading and the page description.
- Layout: the boot screen's content is centred with tighter gaps (the title is 108 px, was 128 px; the tapes are 176 px tall, were 190 px), so the extra lines fit. The fit check passes at 1366 × 768 and 1440 × 900.
## 2026-12-04 · 04-haunted-city · "Light Up the Town: 90-second drill"
- The "90-second Blackout Challenge" is now "Light Up the Town: 90-second drill": on the boot screen, the results window title and the results text. The wording lives in one module, `src/ui/apps/city/drill.ts`. Its numbers match the sim's rules (3 posters, 90% of residents, 90 s).
- One plain sentence explains the drill on the boot screen, and over the map at the start of every drill until Run is pressed: "The town is dark. Place 3 QR posters so the signed flood warning reaches 90% of residents in 90 seconds. Forged pages will try to spread." The brief lets clicks through, so posters can be placed while it shows.
- A 3-step how-to (Place posters, Press Run, Watch the reach) opens the first time a fresh drill opens on a device. "Got it" closes it and stores that on the device. The design deep link `OS98`, which starts mid-run, never shows it. `?screen=OS98Drill` opens a fresh drill.
- The results screen explains the score: the share of the 2,000 residents holding the genuine, signed warning at 90 s; stars for 90% within 60, 75 or 90 s; and forged copies the seal check stopped are counted separately and never add to the score.
- `scripts/dev/drill-check.mjs` checks the drill in headless Chrome:
  - the how-to on the first visit only, and the brief;
  - Place QR poster (3 map clicks use all 3 posters);
  - Run moves the clock, and Pause holds it;
  - Inject forged page, with a map click, opens Signal Integrity reporting the page rejected;
  - Reset returns to T+00:00 with 3 posters;
  - a full run at 60× opens the results with the explanation;
  - no console errors.
  All 23 steps pass, and the fit check passes for `OSBoot`, `OS98Drill` and `OS98Challenge` at 1366 × 768 and 1440 × 900.
## 2026-12-04 · 06-retro-os-shell · The opening intro
- `src/ui/shell/Intro.tsx` and `intro.css` run before the boot screen on a plain visit to `/`; deep links skip it, and `?screen=OSIntro` shows it on purpose. The full intro takes 10 s:
  - a dark screen with VHS tracking noise (three soft bands) over static;
  - the AETHZYR / GHOST SIGNAL title flickering in;
  - from 4 s to 7.5 s, a slow fade from the static to our own test card (the Setup test card);
  - a typed "Searching for a signal..." and then "SIGNAL FOUND".
- Rules:
  - Any key, click or tap skips it, and it says "press any key to skip". Tab, modifiers, and Enter or Space on its one button do not skip, so keyboard users can reach the button.
  - It plays in full on the first visit only; after that it is a 2-second version.
  - With reduced motion or the Plain mood it is a still title card for 2 seconds.
  - The DEMO / FICTION label is always on screen.
- Flash safety:
  - The title dips 6 times in 3 s, only to 45% opacity, which is 2 a second. A new test reads `intro.css` and fails if the flicker goes over 3 a second.
  - Each tracking band crosses the screen every 3 s, offset by 1 s, so a band passes any point once a second.
  - The static fades out once.
  - All of these effects are in `EFFECT_CLASSES`, so 06 Property 5 now also checks that a calm intro renders none of them, and its CSS check covers `intro.css`.
- The hum is two low sines, 98 and 147 Hz (G2 and D3), through a 400 Hz low-pass, faded in and out. They live in `HUM_HZ` in `src/core/carriers/sound/tones.ts` and go through `assertSafeTones`; 02 Property 9 now checks them too.
  - Browsers block sound before the first gesture, and the first gesture skips the intro. So the intro has a "♪ Sound off / on" button that turns the hum on without skipping. The hum never starts by itself, which also keeps autoplay warnings out of the console.
- While the intro plays, `src/ui/preload.ts` loads and seal-checks the edition, and fetches the sound-modem and QR chunks and the fonts, so the boot screen and the first app don't wait.
- `scripts/dev/intro-check.mjs` checks all 18 steps in headless Chrome:
  - the first visit plays in full, with the DEMO label and the skip line;
  - "Searching for a signal..." then "SIGNAL FOUND", and the boot screen after about 10 s;
  - the edition, the sound modem and the QR chunk were fetched during the intro;
  - the second visit gets the 2-second version;
  - a key or a click skips it, and the sound button does not;
  - with reduced motion it is the still card, with no static, bands or flicker;
  - deep links skip it, and a phone gets a full-screen version that leads to GhostPilot;
  - no console errors.
  `scripts/dev/lib/chrome.mjs` is the shared headless-Chrome helper for the newer checks.
- During the item-4 test run, 06 P3's coverage guard failed once: "expected 249 to be greater than 250". The property itself held in every run. A run switches tapes only when the state it reaches is on a desk and the target is the other tape, which is about 25–30% of runs, so a floor of 250 out of 1,000 sat right at the edge. The floor is now 150, which still proves the property is not vacuous.
## 2026-12-04 · 06-retro-os-shell · Ghost Broadcast: old TV, new news
- `src/ui/apps/broadcast/` (App.tsx, model.ts, App.test.tsx, broadcast.css): an original CRT television with a wooden cabinet, rounded glass with a soft highlight, scanlines, a GHOSTVISION brass plate, a channel knob that turns with the channel, three channel buttons and a speaker grille. It shows only the project's own signed pages and drawings: no real news, broadcasters, logos or footage, so `public/media/CREDITS.md` was not needed.
  - **Channel 1, Teletext:** the signed pages P100–P320 (genuine, readable, P100–P399) as a carousel, a new page every 8 s, with the seal line under the set. There is "Hold this page" (moving content can be paused) and "Open P… in the Receiver".
  - **Channel 2, News:** an original title card (an antenna mast and GHOST SIGNAL NEWS) for 2.5 s, then the newsreader. It shows the Read On Air script for the lowest emergency page, P300, with ICAO spelling, line by line as the browser's speech reads it ("▶ Read the news aloud"). A ticker of every page's title and what to do ends with the DEMO label.
  - **Channel 3, Test card:** our own test card, tone off. "♪ Tone" plays a soft 440 Hz sine. It is `TEST_CARD_TONE_HZ` in the core tone module, goes through `assertSafeTones`, and 02 Property 9 checks it with the hum.
  - Channel 4 (live Open-Meteo and USGS data) was optional and is not built.
- Safety:
  - The picture rolls (0.6 s) only on a channel change, and never while an emergency page is on screen. Each channel opens on something that is not safety content (P100, or the title card), so the warning never rolls or glitches.
  - The roll, the scanlines and the scrolling ticker are in `EFFECT_CLASSES`, so the Plain mood and reduced motion render none of them. 06 Property 5 now renders Ghost Broadcast with a real signed test edition and clicks a channel, in both the calm and the Haunted runs.
  - Leaving a channel stops its speech or tone.
- Menus: it is a registry app, so it appears in the Haunt menu, the Phantom ghost menu and the GhostPilot launcher. Its deep links are `?screen=Broadcast` (GhostOS 98), `P8Broadcast`, `OS98Broadcast` and `PDABroadcast`.
- Property test: `06-retro-os-shell, Property 6`, in `src/ui/apps/broadcast/App.test.tsx`, 1,000 runs. For any set of pages and any start, even off the carousel:
  - every step goes to the next higher page, with none in between;
  - going down only happens from the last page, and lands on the first;
  - a full cycle shows each page exactly once.
  The property is in the 06 design as Property 6, and task 13 is ticked.
- `scripts/dev/broadcast-check.mjs` checks it in headless Chrome:
  - the deep link and the seal line;
  - the carousel moving from P100 to P101 after 8 s;
  - the title card, then the newsreader and the ticker;
  - the test card with the tone off;
  - the app in the Haunt menu, the ghost menu and on the GhostPilot launcher, and `PDABroadcast`;
  - no console errors.
  Screenshots are in `docs/screenshots/built/` (`Broadcast-ch1/2/3.png`, `PDABroadcast.png`). The fit check passes at 1366 × 768, 1440 × 900 and 390 × 844.
- Caught in the first phone screenshot: the CH 1 label sat on the Teletext header. On GhostPilot it now sits in the bottom margin.
## 2026-12-04 · 06-retro-os-shell · Full QA pass
- `scripts/dev/qa-check.mjs` (new) runs the built app in headless Chrome with a fake microphone and camera, `print()` recorded instead of opened, and focus emulation on (headless pages are never focused, and the clipboard needs focus). It has two parts:
  - **Sweep:** all 35 deep links, 25 desktop screens at 1440 × 900 and 10 phone screens at 390 × 844. On each screen it presses every enabled button once per window, up to 100 presses: first the buttons inside the apps, then the desktop icons, menus and taskbar, then the title-bar controls. A screen fails on any console error, uncaught exception or blank app.
  - **Flows:** these press specific controls and check the result. They cover:
    - windows: open, focus, drag, minimise, restore from the taskbar and close;
    - every Programs item (19) and ghost menu item (18) opening its app;
    - the tape swap both ways, Sign Off Air, Run Drill and the Graveyard;
    - the Operator's three questions;
    - the Telegram Office loopbacks;
    - the Receiver's Fastext keys and the family key;
    - the Poster Maker's print and link, and the Scanner opening a `#p=` link;
    - the Mailbag swap, Morse, Read On Air, I'm Safe and Setup;
    - Signal Lost and Clear Channel.
  `--screens A,B` and `--verbose` sweep chosen screens and list every press; `--origin URL` runs against a live site.
- **Problems found in the app, and the fixes:**
  1. **Haunt menu, Run Drill…** was disabled with a "soon" label. It now resets the Haunted City to a fresh drill and opens it. A new key drops the cued T+00:47 tape and any earlier run.
  2. **Haunt menu, Sign Off Air…** was disabled with "soon". A new shell action, `eject`, goes from a desk back to the boot screen and keeps the open page and the mood. Phantom System 8's ghost menu has it too. 06 Property 3's reachable states and 06 Property 4's shell steps now include it. In P3 it has weight 1 of 21, so most runs still end on a desk and the coverage floor still holds.
  3. **Graveyard icon:** it did nothing on either tape (disabled on GhostOS 98, a picture with no button on Phantom System 8). It now opens the Mailbag, whose Stale list holds the expired pages.
  4. **Telegram Office:** the one-phone loopback only sent the genuine P300, so FORGED – REJECTED could only be shown on one device through `?loopback=forged`. A new button, **One-phone test (forged copy)**, runs the forged telegram through the same modem loopback and seal check.
  5. **Poster Maker, Copy link** did nothing when the browser blocked the clipboard (plain http on a LAN, an unfocused page, or permission refused). It now shows the `#p=` link in a read-only field to copy by hand.
  6. **Read On Air, Check my level:** a console error, "InvalidStateError: Cannot close a closed AudioContext". Stop closed the audio context, and closing the window ran the same stop again. Two more faults in the same control:
     - the button changed to "Stop" only after the first reading, so a quick second press opened a second microphone that was never released;
     - closing the window while the browser asked for the microphone left it on.
     The stop now runs once, the button follows a starting/on/off state, and a microphone granted after the window closed is released straight away.
  7. **The same class of bug, found by reading every other `ctx.close()` after item 6:**
     - **Morse Beacon:** it opened a new audio context on every 30-second loop and never closed the old ones. With the torch, Stop left the camera on, and with it the torch. It now opens one context per beacon, Stop releases the camera, and a Stop during the torch permission prompt ends that run.
     - **The test-card tone (Ghost Broadcast) and the intro hum:** each stop now runs once.
     - **The sound listener (`listen()` in `src/ui/audio/sound.ts`):** `stop()` is now safe to call twice. When the Mailbag stopped listening from inside a heard frame, the decoder was freed twice and a new one was created that was never freed; that no longer happens.
     - **Telegram Office and the Mailbag swap:** each releases a microphone granted after its window closed.
     A new helper, `closeAudio()`, closes a context once and ignores a second close.
- **Problems in the check itself, not the app:**
  - `click()` in `scripts/dev/lib/chrome.mjs` matched `innerText || aria-label`. So icon buttons whose text is `_` or `×`, and Fastext keys whose text is `101` with the label "Cyan key: page 101", never matched. It now matches the text and the label together.
  - P100's Fastext order is red 300, green 310, yellow 320, cyan 101. The first draft of the check assumed yellow was 101.
  - CSS sets some labels in capitals, and `innerText` follows `text-transform`, so "Sending" reads "SENDING". Those checks now compare in upper case.
  - The first sweep stopped after a few presses. The second Clear Channel takeover's buttons had the same names as the first's, so they counted as done, and everything behind the takeover is inert. Takeovers are now keyed by their page, and "Back to the tape" is never used up. With that, OS98 goes from 13 presses to 85.
  - Signal Lost's key check pressed Escape the moment the screen painted, before its key listener was attached in an effect. It failed once in three runs. The check now waits 300 ms, as a person would.
- **Checked and working, with no change:**
  - Windows: a 100 px drag moves the window exactly 100 px (160 → 260); focus, minimise, restore from the taskbar and close all work.
  - Tape swap and rewind work both ways.
  - The Operator answers "where is clean water?" citing P320, "where is the shelter?" citing P310, and "is there a flood?" citing P300.
  - The loopback shows SEAL OK, and P712 unseals with RAVEN-0417.
  - Print A4 poster turns on the poster print layout, and the `#p=` link opens the Scanner, which shows the page as genuine.
  - The Mailbag swap refuses pasted text that is not a page list.
  - Morse starts and stops, the Read On Air channel buttons change the script, and I'm Safe seals with the family key.
  - Setup's Next and Finish work.
  - Signal Lost opens on `offline` and closes on a key.
  - OSAlert's Clear Channel shows the DEMO label, and Back to the tape closes it.
- **Result:**
  - The final QA run passes all 83 checks: 35 screens and 1,895 button presses with no console errors, plus 48 flow checks.
  - Every other check also passes: `offline-check.mjs`, `drill-check.mjs` (23), `intro-check.mjs` (18), `broadcast-check.mjs` (12) and `mailbag-check.ts`.
  - `npm test` (131 tests, 39 files), `npm run build`, `verify:pages`, `check:pages` and `check:dist` all pass. The first load is 126.1 KB of the 150 KB budget.
## 2026-12-04 · Deploy · Vercel
- Live at **https://aethzyr.vercel.app** (project `aethzyr`, deployed with `npx vercel --prod --yes` from this machine; the CLI was already logged in).
- `vercel.json` already had the Vite preset, `npm run build`, `dist` and `Cache-Control: no-cache` on `/sw.js`. Node 22 comes from `engines` in `package.json`. Vercel's documentation says that field overrides the project's Node setting, which shows the account default, 26.x.
- **Problem found before the first upload:** the Vercel CLI uploads the working folder and does not read `.gitignore`. With no `.vercelignore` it would have sent `.cache/` (1.8 GB of npm cache) and the private planning notes. The new `.vercelignore` lists them, and the upload was 1.4 MB (320 files).
- `vercel link` added `.vercel` to `.gitignore`. Vercel's build produced the same asset hashes as the local build.
- `scripts/dev/live-check.mjs` (new) passes all 14 checks against the live site:
  - `/sw.js` is served with `no-cache`, and `/?screen=OS98` gets the app page;
  - OSBoot, OS98, Broadcast (1440 × 900) and PDAListen (390 × 844) load with no console errors;
  - the service worker installs and caches 28 files;
  - the WASM sound modem decodes the signed P300 (SEAL OK).
  Then Chrome restarts with the same profile and `--host-resolver-rules=MAP * ~NOTFOUND`, so no hostname resolves, the service worker's included (the test confirms example.com fails). In that state the P300 telegram loads from the cache, the loopback still gives SEAL OK, the forged copy is rejected, and OSAlert opens Clear Channel.
  Screenshots are in `docs/screenshots/live/`. `withChrome()` gained `fresh` and `keep`, so one profile can carry across two runs.
## 2026-12-04 · Finish · README, kiro-usage, specs
- **README.md:**
  - The live URL.
  - New features: the opening intro, the boot screen's captions, the stage that fits any screen, Run Drill, Sign Off Air and the Graveyard.
  - A section that explains the Light Up the Town drill: the goal, how to play, how the score and stars work, and where to open it.
  - A Ghost Broadcast section.
  - The new deep links and browser checks, and the one-phone forged test.
  - The screenshot folders (`fit/`, `live/`, Broadcast).
  - The Deploy section.
  - Credits for the synthesised tones and the original drawings.
  - "Not built yet" now also lists channel 4 and the torch fix that hasn't been tried on a phone.
  The README does not repeat the vendor names; `safety.md` allows them only on the boot screen.
- **docs/kiro-usage.md:**
  - 131 tests in 39 files, and 57 properties generating 28,412 cases, with 06 P6 added to the table.
  - 53 of 63 tasks.
  - The QA pass, the Vercel finding, and the fit, drill, intro, Broadcast and live checks.
  - Hook counts: related-tests 103 firings with 15 FAIL, and the reminder 21.
  - `safety.md`'s one change.
- **docs/spec-refinement.md:** Sign Off Air as a shell action.
- **Spec tasks:** none to tick. Task 06-13 was ticked with Ghost Broadcast. The 10 open tasks are still open, and none of this finish work completes one.
- The fit screenshots were refreshed from the final build; the fit check passes all 12.
