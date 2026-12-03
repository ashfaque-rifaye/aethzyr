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
