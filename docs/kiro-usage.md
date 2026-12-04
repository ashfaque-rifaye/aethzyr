# How Kiro was used to build Ghost Signal

Everything here was built in Kiro between 3 and 4 December 2026, and deployed to https://aethzyr.vercel.app. The full, dated build log is `docs/kiro-log.md`, and every command-hook firing is in `docs/hook-log.md` (times in UTC; the build machine was on UTC+5:30).

## At a glance
| Measure | Value |
|---|---|
| Steering files | 4 in `.kiro/steering/` (a fifth, temporary one was deleted at the finish) |
| Specs | 6 in `.kiro/specs/`, with 58 of 63 tasks done |
| Agent hooks | 7 in `.kiro/hooks/` |
| Tests | 143 in 42 files, all passing |
| Property-based tests (fast-check) | 62, generating 28,912 cases per full run; every draft property has one |
| Bugs caught by property tests | 7 (below), each logged with its counterexample before the fix |
| Reference screens with a built match | 23 of 23, each with a screenshot pair |
| Headless-Chrome checks | 10 scripts in `scripts/dev/`; the QA pass presses every button on all 35 deep links (1,895 presses, no console errors) and runs 48 flow checks |
| Live site | https://aethzyr.vercel.app, checked online and with no network (14 of 14) |

## Steering
| File | Role | What changed from the draft |
|---|---|---|
| `product.md` | What we build and why | Outage figures corrected against FCC reports (over 95% for Maria; 74% for the affected North Carolina counties after Helene). Added the build priority order, a glossary (seal check vs sealed page), human approval before signing, and "safety.md wins". |
| `tech.md` | Stack, budgets, rules | ECDSA P-256 only (Ed25519 removed so every receiver can check every page). Approved dev dependencies listed. The 150 KB first-load budget is compressed. Core code never reads the clock. The Operator's optional LLM call never sends location or keys. The build-process rules: log counterexamples before fixing. |
| `structure.md` | Folders and conventions | Added `/scripts/` (hook scripts) and `/docs/`. Property tests are named `<spec>, Property N`. `/?screen=<design>` deep links. |
| `safety.md` | Rules that are never broken | Copied byte for byte from the draft. One change at the finish, at your request: the boot screen may show exactly three plain-text lines (an "inspired by" caption under each tape and the tribute note) and they may appear nowhere else. |
| `local-environment.md` | Temporary, now deleted | Drive C: was full, so npm caches and temp files went to `.cache/` on D:. Deleted at the finish, at your request. |

## Specs, and what changed while building
The plan was to refine each draft with Kiro's spec workflow (EARS requirements, a reviewed design, tasks). That workflow lost its work when drive C: filled up and Kiro restarted, and the build then moved into the chat at your request. So the six drafts were copied into `.kiro/specs/` with light fixes, and every later decision was logged in `docs/kiro-log.md`. The changes that alter a spec are collected in `docs/spec-refinement.md`, but **most spec documents have not yet been updated with them**, and the requirements are not yet in EARS form.

| Spec | Built | Changes made during the build | Draft properties tested |
|---|---|---|---|
| 01-page-format | Page model, 40×24 renderer, codec, P-256 seal, freshness, Clear Channel | New requirement 4.5 (P-256 only). The codec is canonical JSON instead of a binary header: readable files, the same 2 KB budget, and only one accepted encoding per page. Clear Channel (requirement 5.3) built with its own property. | 7 of 7, plus 3 added |
| 02-carriers | Telegram, QR codec, Poster Maker and QR Scanner, carousel frames, ggwave modem, Morse timing, on-air script, tone guard | A telegram is one frame of ≤140 B *including* its 64-byte signature (16-byte header, 60 B for area and text). Frames are at least 16 B, with silence before and after (both found by property tests). Flash opt-in is capped at 7 wpm. The tone guard also blocks 1050 Hz. A QR link is the whole signed page (`#p=`), with an optional hop count (`&h=`). | 7 of 7, plus 4 added |
| 03-relay-protocol | Mailbag rules, merge, eviction, family sealing, radiograms, IndexedDB storage, the swap (page list and sound bundle) | Merge keeps the maximum under a total order, so it is idempotent, commutative and associative. Sealing binds the page number. Rows are compressed before encryption. The swap got its own properties (9 and 10, now in the design), and the two properties added earlier became 11 and 12. The Mailbag groups are defined. A swapped page keeps its hop count and relay chain. | 8 of 8, plus 4 added |
| 04-haunted-city | Seeded 2,000-agent simulator on real OpenStreetMap streets, canvas, challenge, debrief | The street layout of Bakewell, Derbyshire, bundled as a 5 KB module (not raw GeoJSON), credited on the map. Fictional place names are pinned to real junctions, and the districts follow the river. Phones alone reach about 81% in 90 s, so the posters decide the game, and the pins were moved so the challenge can be won (90.4%, 90% at 1:23). The sim uses the app's relay rule and the real seal-check results, and posters obey the seal check. | 7 of 7, plus 1 added |
| 05-editor-and-operator | The Operator (offline, extractive, cited). The Ghost Editor: sentence IDs, extraction, the traceability gate, page and telegram composer, approval, and The Station screen. The radiogram writer (I'm Safe) and the check that guards sealing. | The editor runs offline: a rule-based extractor replaces the LLM call, and the validator still gates every fact. A person approves a draft with a command that stores the SHA-256 of the exact page and telegram; the signer refuses anything unapproved or changed. Answers copy sentences from signed pages rather than generating them, and skip expired pages (found by a property test). Only accepted radiogram text is sealed. | 6 of 6, plus 1 added, a second (adversarial) test of P1 and a writer test of P6 |
| 06-retro-os-shell | Window manager, VHS frame, VCR boot, rewind, GhostOS 98, Phantom System 8, GhostPilot, Clear Channel takeover, Signal Lost, Setup, the opening intro, Ghost Broadcast | One app registry feeds the Haunt menu, the ghost menu, the GhostPilot launcher and the deep links. Each app gets its chrome from one `Window` component. Signal Lost is a full-screen takeover, always below Clear Channel. Deep links for all 23 designs. Only pages signed by a non-demo key count as real alerts. The open page lives in the shell, so it survives a tape swap. Clear Channel takes over when an emergency page for this area arrives. The Plain mood or reduced motion renders no effects at all. At the finish: a 1440 px stage scaled to any window, the intro, Ghost Broadcast (task 13, with Property 6), and Sign Off Air (a shell `eject`, covered by P3 and P4). | 5 of 5, plus 1 added |

## Every property test
Names match `<spec>, Property N` so each result traces back to its spec. "Runs" is fast-check's `numRuns`: the number of generated cases each time the suite runs.

| Spec | Property | Runs | Caught |
|---|---|---|---|
| 01 | P1 grid is exactly 24×40 for any page | 500 | – |
| 01 | P2 wrap is lossless and fits 40 columns | 1,000 | – |
| 01 | P3 decode(encode(p)) = p | 500 | – |
| 01 | P4 published pages are ≤2,048 B; bigger ones are refused | 200 | – |
| 01 | P5 any changed byte is never accepted as genuine | 300 | – |
| 01 | P6 decode never throws | 1,000 | – |
| 01 | P7 freshness is monotonic | 1,000 | – |
| 01 | P8 (added) every visible character has contrast ≥4.5:1 | 500 | – |
| 01 | P9 (added) demo pages show the DEMO label; pages without it are refused | 300 | – |
| 01 | P10 (added) Clear Channel shows only what the signed page says | 500 + 300 | – |
| 02 | P1 QR round trip, and the payload fits one QR code | 300 | – |
| 02 | P2 telegrams are ≤140 B including the signature | 500 | – |
| 02 | P3 carousel frames reassemble in any order, with duplicates | 500 | – |
| 02 | P4 repeat-fill completes | 300 | – |
| 02 | P5 Morse round trip | 1,000 | – |
| 02 | P6 never more than 3 flashes in any second, even with opt-in | 1,000 | – |
| 02 | P7 every code is spelled in the on-air script | 500 | – |
| 02 | P8 (added) telegram seal check and tamper detection | 300 | – |
| 02 | P9 (added) no playable tone within 40 Hz of 853, 960 or 1050 Hz | 2,000 | – |
| 02 | P10 (added) any 16–140-byte frame is heard exactly once and unchanged through real ggwave | 25 | **2 bugs** |
| 02 | P11 (added) measured audio has no energy at 853, 960 or 1050 Hz (worst case 0.0008%) | 15 | – |
| 03 | P1 a forged page is never relayed or stored | 100 | – |
| 03 | P2 hops never exceed maxHops (6) | 100 | – |
| 03 | P3 merge is idempotent | 500 | – |
| 03 | P4 merge is commutative | 500 | – |
| 03 | P5 the newest edition wins | 500 | – |
| 03 | P6 family seal round trip; any other key fails | 60 | – |
| 03 | P7 CHECK equals the word count | 500 | **1 bug** |
| 03 | P8 no fresh emergency page is evicted while a stale one remains | 500 | – |
| 03 | P9 (added) a swap sends only what is missing, and afterwards nothing fresh is missing | 1,000 | – |
| 03 | P10 (added) the page list and the sound bundle round-trip; other bytes are refused without throwing | 500 + 200 + 300 + 12 | – |
| 03 | P11 (added) merge is associative | 300 | – |
| 03 | P12 (added) the pure-TS inflater matches the platform's deflate | 300 | – |
| 04 | P1 the same seed gives identical state hashes every tick | 40 | – |
| 04 | P2 reach never decreases | 60 | – |
| 04 | P3 with seal checks on, no forged page is accepted | 60 | – |
| 04 | P4 reached + waiting = population | 80 | – |
| 04 | P5 cell-only reach stops once the towers are down | 30 | – |
| 04 | P6 no copy exceeds maxHops | 60 | – |
| 04 | P7 stars 0–3, reach 0–100% | 200 | – |
| 04 | P8 (added) a bulletin that fails its own seal check never spreads | 60 | – |
| 05 | P1 every accepted fact cites existing sentences that hold all its numbers and times | 400 | – |
| 05 | P1 (adversarial) facts with no source, unknown sources or invented numbers are always rejected | 400 | – |
| 05 | P2 the telegram fits one 140-byte frame for any accepted fact set | 250 | – |
| 05 | P3 every answer cites the page its sentences came from | 500 | – |
| 05 | P4 every number in an answer is in the cited page | 500 | – |
| 05 | P5 stale and forged pages are never cited | 500 | **1 bug** |
| 05 | P6 any accepted radiogram text is ≤140 B, upper case in radiogram style, and its CHECK equals its word count | 1,000 | – |
| 05 | P6 (writer) every proposal I'm Safe makes from a person's words is accepted unchanged | 1,000 | **2 bugs** |
| 05 | P7 (added) sealed family pages are never cited | 300 | – |
| 06 | P1 exactly one open window is focused | 1,000 | **1 bug** |
| 06 | P2 z values are unique and the focused window is on top | 1,000 | (same bug) |
| 06 | P3 switching to either tape keeps the open page and the mood, and lands on that tape | 1,000 | – |
| 06 | P3 (Swap Tape button) any run of swaps and rewinds keeps the page and the mood | 500 | – |
| 06 | P4 a genuine, fresh emergency page for this area that arrived, or a page that was opened, shows until closed, whatever the windows, tape and rewind do | 500 | – |
| 06 | P5 with the Plain mood or reduced motion, no scanlines, static or moving rewind is rendered | 60 | – |
| 06 | P5 (CSS, not fast-check) the only CSS animations over 200 ms are on effects a calm shell never renders | every stylesheet | – |
| 06 | P6 (added) the Teletext carousel shows every page in order, wraps from the last to the first, and never skips one | 1,000 | – |

### Bugs the property tests caught
1. **Radiogram text lost a real word** (03 P7). Counterexample `[["X"], " "]`, seed `1425545486`. `radiogramText()` removed every trailing "X" token, not just the one made from a final full stop.
2. **The sound modem returned the previous message** (02 P10). Seed `574499055`. ggwave reports a message only after hearing audio past its end marker. Frames now carry 0.25 s of silence before and 1.5 s after, and decoding runs in microphone-sized chunks.
3. **ggwave mis-corrects very short frames** (02 P10 again). Counterexample `[52, 114]` heard as `[60, 106]`, seed `-607172530`. Measured 16 of 300 wrong for frames under 16 B, and 0 of 500 from 16 B up. Frames under 16 B are now refused, and the carousel never makes one.
4. **The window manager accepted focus for a closed window** (06 P1, P2). Counterexample `[{ type: "focus", id: "city" }]` on an empty desktop. Focus now ignores windows that aren't open.
5. **The Operator cited expired pages** (05 P5). The question `"s"` against a P100 that had expired. `answer()` now takes `now` and skips stale pages.
6. **I'm Safe crashed on a shelter name with a bracket** (05 P6 writer). Counterexample `["", ["(!!"], []]`, seed `681690675`. `shorten()` built a regular expression from each word of each shelter name on the signed page, without escaping it. Names are now matched as plain words.
7. **A shelter name broke radiogram style** (05 P6 writer). Counterexample `[{"names":["𐊀ꓐ"],"words":" we are at 𐊀ꓐ"},[]]`, seed `-1061085053`. The name was copied in with only `toUpperCase()`, so "St. Mary's Hall" kept its full stop and apostrophe, and the text sealed would differ from the text the person checked. Names are now put in radiogram style first.

Some property failures were test problems, not bugs:
- The 05 P1 adversarial test's guard wants at least 50 accepted facts, and one run had 40 of 400, because the generator rarely made traceable facts. The generator now also copies facts from real sentences.
- 06 P4's coverage guard found its runs too short to queue many alerts. Runs are now 4 to 40 steps.
- 05 P6 (writer) first passed when it should not have: its generator rarely mentioned a shelter, and a hand probe showed the gap behind bug 7. It now names a shelter in half its messages. 06 P3, 06 P4 and 05 P6 (writer) now fail if the cases they cover get too thin, and 06 P5 has a control test showing the effects do render in the Haunted mood.

### Other checks that caught problems
- The **offline check** (`scripts/dev/offline-check.mjs`, real headless Chrome with the server stopped) found the service worker missing every cached file because of `Vary: Origin`. Fixed with `ignoreVary`.
- The **Haunted City calibration** (`scripts/dev/city-calibrate.ts`) found that on the first landmark pins on the real map, none of the 35 ways to put the three posters on landmarks reached 90%, so the challenge could not be won. A search over the 48 junctions found a winning trio, the pins moved there, and `tests/sim/osm-town.test.ts` now checks that the shipped posters win and phones alone don't.
- **Screenshots against the designs** found:
  - the Mailbag stuck on "Opening the Mailbag…", because it waited for IndexedDB, which never answered under the screenshot's virtual time. The edition now shows first, and opening the database gives up after 3 s;
  - the OpenStreetMap credit printed over a district label;
  - at the finish, the `OSPhantomMore` deep link opening the Operator directly behind the Telegram Office, where it could not be seen.
- **The Ghost Editor's first runs** filed a river-level sentence under WHERE (the pattern stopped at the decimal point in "4.1"), and cut P302's telegram so it lost "SEE P302" and read the bus "stop" as the STOP separator.
- **App tests** found the QR Scanner storing a page before opening Clear Channel (alerts now come first), the patch-bay buttons in The Station having run-together accessible names ("F1WHATS2…"), and an unstable default page in Poster Maker.
- **A contrast check while building Signal Lost** found that the design's 55% noise put white text on greys as light as 3.2:1. The noise is now 35%, with a dark backing under the text.
- **Writing 06 P3, P4 and P5** found three gaps before any run:
  - the Receiver page reset on every tape swap;
  - an arriving emergency page never took over (requirement 6.1);
  - with reduced motion but the Haunted mood, the rewind still moved for 1.8 s and the effects were drawn, hidden only by CSS.
- **Review while writing the swap** found that the first sound bundle carried only page bytes, so every swapped page would have restarted at hop 0. Each page now carries its hop count and relay chain.
- **`tsc`** caught a fastext tuple type and a widened deep-link type. **jsdom** caught `Element.scrollTo`, which older browsers also lack.
- **`publish()`** refused a P310 edit whose row reached 42 characters, so the page budget works.
- **Vitest with 15 workers** ran out of memory on the build machine. It is capped at 4.
- **A test run before the Step G commit** failed once and never reproduced (three clean runs after). Since then test output is saved and commits check the exit code first.
- **The QA pass** (`scripts/dev/qa-check.mjs`) presses every button on all 35 deep links and runs 48 flow checks. The full list is in `docs/kiro-log.md`. It found:
  - four controls that did nothing: Run Drill… and Sign Off Air… in the Haunt menu, and the Graveyard icon on both tapes;
  - no way to show FORGED – REJECTED on one phone except a deep link;
  - Copy link failing silently when the clipboard is blocked;
  - an uncaught "Cannot close a closed AudioContext" in Read On Air's level meter, which could also open a second microphone.
  Reading every other place that closes audio then found more:
  - the Morse Beacon opened a new audio context every 30 s and never closed the old ones;
  - Stop left the torch's camera on;
  - the sound listener could free its decoder twice;
  - a microphone granted after its window had closed stayed on.
  All of these are fixed.
- **The Vercel deploy** found, before the first upload, that the CLI ignores `.gitignore`. It would have sent the 1.8 GB `.cache/` and the private notes. `.vercelignore` cut the upload to 1.4 MB. `scripts/dev/live-check.mjs` then checked the live site online, and again with no hostname resolving at all.
- **The fit check** (`scripts/dev/fit-check.mjs`) screenshots the boot screen and both desktops at 1366 × 768, 1440 × 900, 1920 × 1080 and 390 × 844. It fails if anything is cut off or readable text is under 14 px on screen. **The drill, intro and Ghost Broadcast checks** press every control of those screens. The first phone screenshot of Ghost Broadcast showed its CH 1 label over the Teletext header.
- **06 P3's coverage guard** failed once during the intro work: 249 tapes swapped, against a floor of 250 out of 1,000 runs. The property held, but the floor sat right at its expected value, so it is now 150. Adding Sign Off Air kept it safe: eject has weight 1 of 21, so most runs still end on a desk.

## Hooks, and when they fired
| # | Trigger | Action | Fired | What happened |
|---|---|---|---|---|
| 1 | File saved in `src/core/**` | `vitest related --run <file>` | 103 times, 15 FAIL | 57 firings found no test importing the file yet, mostly because the source was saved before its tests were written. The first FAIL exposed a bug in the hook itself: Kiro starts hooks from `d:\`, Vite records paths as `D:\`, and `vitest related` matches paths case-sensitively. Fixed in `scripts/hooks/hook.mjs`. Five FAILs came while fixing the ggwave modem (17:43–17:47 UTC on 3 Dec), and one on `operator.ts` mid-fix (18:53:14), with a pass 4 s later. Two on `mailbag.ts` (20:33 UTC) had no failing test: Vitest exited with an error, and one run got through only 9 of 19 tests. Three on `inventory.ts` and `bundle.ts` (03:34 UTC on 4 Dec) had 2 of the 3 swap tests failing while those codecs were being edited, and all 3 passed at 03:38. The build log has no counterexample for that run, so which property failed is not recorded. Two on `sim.ts` (04:00:53–54 UTC) came during a burst of edits and passed 1.4 s later. One on `tones.ts` (08:25 UTC) came while Ghost Broadcast's tests were being written: 1 of 31 related tests failed. The full run before that commit passed, and the hook log does not record which test it was. |
| 2 | File saved in `public/pages/**` or `src/core/page/**` | `scripts/check-pages.ts` | 6 times | 5 skipped before the script existed, then 1 pass (all 6 pages within budget). No later edit touched `src/core/page/`, and `sign:pages` writes `public/pages/` outside the editor, which fires no save hook. `npm run check:pages` was run by hand instead. |
| 3 | File saved in `src/ui/**` | Agent prompt: check the file against `safety.md` | On every UI save (prompt hooks aren't written to the hook log) | Caught: the vendor names "Finder", "Control strip" and "platinum"; the vendor font "Courier New" and `system-ui` stacks; `role="alert"` on error messages; too-fast live-region updates; Morse loops that could overlap and double the flash rate; contrast failures (dimmed Teletext, the status pill, disabled icons, Phantom stripes, the speed menu, the rewind OSD, shelter status words on the GhostPilot LCD at 2.8:1, placeholder text at about 3:1); 22 px rocker targets; a non-inert background behind Clear Channel; missing DEMO labels on the forged-page dialog, Operator answers and the Shelters window. All fixed. During the finish it was checked after every save: the stage, boot screen, intro, drill, Ghost Broadcast and QA fixes. It found nothing more to fix: the intro flicker (2 a second) and the Broadcast roll had been designed to the rule first. |
| 4 | Prompt submitted | Adds the core-constraints reminder | 21 times | Once per message. |
| 5 | Spec task completed | Agent prompt: update the README | 0 | Tasks were ticked with `scripts/dev/tick-tasks.mjs`, not through Kiro's task status, so the hook never fired. The README was updated by hand. |
| 6 | Before a Chrome DevTools MCP call | Names the matching design | 0 | The MCP server isn't configured (below). |
| 7 | Prompt starting "sign edition" | Ghost Editor, then signer, then verifier | 0 | The prompt is a person's approval, so only you can send it, and nobody did. With the Ghost Editor built, the same three steps were run by hand and work end to end, including refusing a draft changed after approval. |

## MCP
The Chrome DevTools MCP server was **not** configured: writes to `.kiro/settings/` were blocked by the permission rules, and the config was handed over for you to add. Instead:
- `scripts/dev/screens.ps1` takes headless Chrome screenshots of each built screen and its reference design at the design's own size. They are in `docs/screenshots/`, and every comparison and list of differences is in `docs/kiro-log.md`:
  - 41 built and 23 design screenshots, plus the printed poster as a PDF;
  - 12 fit screenshots;
  - 4 of the live site.
- Nine scripts drive Chrome over the DevTools protocol directly, sharing `scripts/dev/lib/chrome.mjs`:
  - `offline-check.mjs`: the airplane-mode demo with no network;
  - `mailbag-check.ts`: IndexedDB storage and forged-page refusal;
  - `poster-print.mjs`: the A4 poster print;
  - `fit-check.mjs`: the screen fit;
  - `drill-check.mjs`, `intro-check.mjs` and `broadcast-check.mjs`: those screens;
  - `qa-check.mjs`: the QA pass;
  - `live-check.mjs`: the deployed site.

Once the MCP server is added to `.kiro/settings/mcp.json`, hook 6 will start supplying the matching design before each screenshot.

## Workflows
Two Kiro workflows ran first: spec refinement with toolchain setup in parallel, then the core build gated on each refined spec. Both lost their progress when drive C: filled up and Kiro restarted. After a resume, you asked for a direct build, so both were aborted (recorded at the top of `docs/kiro-log.md`).

## Still to do
- Fold the build decisions in `docs/spec-refinement.md` and `docs/kiro-log.md` back into `.kiro/specs/*`, and rewrite the criteria in EARS form.
- The 5 open spec tasks listed under "Not built yet" in `README.md`, plus Ghost Broadcast's optional channel 4 (live weather and earthquake data).
- Add the Chrome DevTools MCP server, so hook 6 runs.
- P301, the evening update, is ready for a person to approve and sign.
