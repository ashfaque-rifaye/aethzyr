# Kiro seeds: Ghost Signal

These are **draft** steering docs and specs, written outside Kiro to plan the build.

> **Important (Kiroween rule):** work done by another agent harness, such as Claude Code, does not count as using Kiro. Use these drafts as **input**. Load them into Kiro and let Kiro's own agent refine them into the real `.kiro/` specs, then build from those. The Kiro lead confirmed that drafting requirements outside Kiro and then refining them inside Kiro is fine.

## How to use them
1. Create the GitHub repo (MIT licence). **Do not gitignore `.kiro/`.**
2. **Steering:** in Kiro, create steering files and paste the contents of `steering/product.md`, `tech.md`, `structure.md` and `safety.md`. Keep the `inclusion: always` front matter.
3. **Specs:** for each folder in `specs/`, start a new **Spec** in Kiro and paste `requirements.md` as the starting point. Ask Kiro to:
   - "Refine these requirements, add any missing EARS criteria, and check them for conflicts."
   - Generate the design. Compare it with `design.md` and keep the correctness properties.
   - Generate tasks. Compare them with `tasks.md`.
   - Iterate at least once before accepting. That iteration is the "spec-driven, not vibe coding" story for the video.
4. **Hooks:** create the hooks listed in `hooks.md`.
5. **MCP:** add the Chrome DevTools MCP server, so Kiro can check screens against `/designs/retro-os`.
6. **Build order** (the highest-risk work comes first):
   1. `01-page-format`
   2. `03-relay-protocol`
   3. `02-carriers`
   4. `04-haunted-city`
   5. `06-retro-os-shell`
   6. `05-editor-and-operator`
7. Keep screenshots of the specs, the hooks firing, and property tests catching bugs, for the "How Kiro was used" write-up.

## Spec index
| Folder | Feature | Property tests |
|---|---|---|
| `specs/01-page-format` | Page model, 40×24 renderer, 2 KB budget, signatures, freshness | 7 |
| `specs/02-carriers` | QR, sound frames + carousel, Morse, read on air | 7 |
| `specs/03-relay-protocol` | Mailbag, hops/TTL, merge, family-sealed pages, radiograms | 8 |
| `specs/04-haunted-city` | Blackout simulator, forged injection, 90-second challenge | 7 |
| `specs/05-editor-and-operator` | AI Ghost Editor (fact-traced), Operator (cited answers only) | 6 |
| `specs/06-retro-os-shell` | VHS dual boot, two OS skins, alert override, GhostPilot mobile | 5 |
