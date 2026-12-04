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
