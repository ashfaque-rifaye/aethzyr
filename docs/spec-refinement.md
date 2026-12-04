# Spec refinement

What changed in each spec after it was copied from `kiro-seeds/` into `.kiro/specs/`. The fixes made while copying (Step A) are in `docs/kiro-log.md`.

## 03-relay-protocol
- **2026-12-04 · Properties 9 and 10 added (swap handshake).** Task 7 asked for a swap that "sends only what's missing", but no correctness property covered it. Property 9 states it: the giver offers nothing the other device already holds at the same or a newer version, and afterwards nothing fresh is missing. Property 10 covers the two new codecs (the page list and the sound bundle). The design now also gives both byte layouts.
- **2026-12-04 · Properties 11 and 12 numbered.** Two properties added earlier in the build, merge associativity and the pure-TS inflate fallback, had been tested as "Property 9 (added)" and "Property 10 (added)", which clashed with the new swap properties above. They are now Properties 11 and 12 in the design and in `tests/relay/relay.property.test.ts`, so each test name traces to one property.
- **2026-12-04 · Mailbag groups defined.** Requirement 1.1 names the groups For you, Fresh and Stale but did not define them. "For you" now means fresh sealed family pages, like FidoNet netmail, as the PDAMailbag design shows. "Fresh" is every other fresh page, with this area first, and "Stale" is expired pages.

## 04-haunted-city
- **2026-12-04 · Task 1: the town is bundled as a compact module, not raw GeoJSON.**
  - `scripts/osm-extract.ts` fetches Bakewell's streets and river from Overpass once. It clips them to the 760 × 400 map, keeps the largest connected network, simplifies the chains between junctions and writes `src/core/sim/osm-town.data.ts`.
  - The result is 5 KB instead of about 100 KB of GeoJSON, with the same street geometry and the ODbL notice in the file.
  - Only the layout is real. The place names stay the demo's fictional ones, pinned to junctions, and the events are labelled fiction.
- **2026-12-04 · Districts follow the river.** Requirement 1.1 asks for districts. On the real map, Riverside is the ground within about 60 m of the Wye, East is across the main channel, North is the upper town and Centre is the rest. The grid town keeps its fixed thresholds.

## 05-editor-and-operator
- **2026-12-04 · Step 2 runs offline.** The design calls an LLM to extract facts. The build uses a rule-based extractor instead, so the editor runs with no network and no API key. It sorts sentences into the Clear Channel fields and only deletes words. The validator (step 3) is unchanged and still checks every fact, so model output can be added later through the same gate: the `suggest:` lines in a bulletin show how.
- **2026-12-04 · Approval made concrete.** Requirement 1.5 says signing needs a person's approval. A person runs `npm run editor -- --approve <CALLSIGN> <page>`, which stores the SHA-256 of the exact draft page and telegram. `sign-pages.ts` signs a draft only while that hash still matches and every blocking check passes.
- **2026-12-04 · Property 6: "accepted" defined.** A radiogram text is accepted when `acceptRadiogram` (src/core/relay/radiogram.ts) passes it: radiogram style (letters, digits, "/" and "-", single spaces, "X" for a full stop), at least one word, and 140 bytes or less. I'm Safe seals nothing else.
  - The writer is I'm Safe's offline shortener. Its proposals must be accepted unchanged, so the person checks exactly the text that gets sealed.
  - Requirement 3.2 (edit the proposal) is met by editing the words and the quick-adds, which redraws the proposal. The proposal itself is not edited in place. Speech input is not built; requirement 3.1 allows text.

## 06-retro-os-shell
- **2026-12-04 · Task 13 and Property 6 added (Ghost Broadcast).** A new app, an old TV with three channels: the Teletext carousel, the newsreader and the test card. Property 6 states the carousel order: the next page is the next higher page number, or the lowest after the highest, so a full cycle shows every page once and none is skipped, even if a page leaves the carousel mid-cycle.
- **2026-12-04 · Property 3: the state that survives a switch.** The shell state is the tape, the rewind, the mood and the page open in the Receiver (`src/ui/shell/session.ts`). `switchOS(shell, tape)` changes only the view. The Mailbag and the issuer keys live in the edition store, outside the shell and every desktop. Family keys are never stored, so they cannot be carried over: the Numbers Station asks for the key again.
- **2026-12-04 · Property 4: "present" and "unacknowledged" defined.**
  - Present: the page arrived on this device by QR, sound or swap, or the person opened it. It must have passed the seal check, be P300–P399, be for this receiver's area and be fresh when it arrives.
  - The edition loaded at start, and pages read back from storage, are the baseline the person browses, not arrivals. Otherwise every load would open a takeover for P300, P310 and P320 in turn.
  - Unacknowledged: not yet closed with "Back to the tape". A closed copy never comes back; a newer copy (a later edition, or the same edition issued later) does.
  - Alerts wait in arrival order. A page the person opens goes first.
- **2026-12-04 · Sign Off Air added to the shell state (QA pass).** The Haunt menu's "Sign Off Air…" was a disabled placeholder. It is now a shell action, `eject`, that goes from a desk back to the boot screen and keeps the open page and the mood, as a swap does. The ghost menu has it too. Property 3's reachable states and Property 4's shell steps include it.
- **2026-12-04 · Property 5: "calm" defined.** Calm means the Plain mood or the system's reduce-motion setting, either one. When calm, the scanlines, vignette, rewind bands and noise, rewind progress bar and Signal Lost static are not rendered at all, not just hidden by CSS. A calm tape swap is a still card for 0.5 s, which satisfies requirement 2.3's "simple fade" with no motion at all. The only CSS animations longer than 200 ms are on those effects, which the test checks against the stylesheets.
