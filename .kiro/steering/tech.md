---
inclusion: always
---

# Tech stack and constraints

## Stack
- **Build:** Vite and TypeScript (strict mode).
- **UI:** React 18. One codebase serves two skins (GhostOS 98 and Phantom System 8) and the GhostPilot mobile layout.
- **Tests:** Vitest for unit tests and **fast-check** for property-based tests. Every spec defines correctness properties, and each one gets its own property test.
- **Offline:** a service worker (Workbox or hand-written). Pages are stored in IndexedDB.
- **Hosting:** a static site (Netlify, Vercel or AWS Amplify), with no app server.

## Libraries
| Need | Choice | Notes |
|---|---|---|
| Data over sound | `ggwave` (MIT, WASM) | 140-byte maximum per message, roughly 8–16 B/s. Default to audible "fast" mode. |
| QR generation | `qrcode` | A whole page fits in one code at error-correction level M |
| QR scanning | `jsQR` | Safari and Firefox lack `BarcodeDetector` |
| Signatures | WebCrypto ECDSA P-256 | 64-byte raw signature (r‖s, the format WebCrypto returns). P-256 is the only signature algorithm, so every receiver, including older phones, can check every page. |
| Compression | Built-in `CompressionStream('deflate-raw')` | With a pure-TS fallback |
| Text to speech | Web Speech API | Prefer voices that work offline (`localService`) |
| Map data | Pre-extracted OpenStreetMap GeoJSON for one demo town | Bundled; no runtime API calls. The data is under the ODbL: credit "© OpenStreetMap contributors" wherever the map is shown. |
| Weather and earthquake data | Open-Meteo and USGS feeds | Both work from the browser (CORS), but are optional, because pages are pre-built for the demo |
| Build and type support | `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `@types/node`, `@types/qrcode` | Added at Checkpoint 1 |
| Component tests | `jsdom`, `@testing-library/react`, `@testing-library/dom` | For each app's `App.test.tsx`. Added at Checkpoint 1 |

**Dependencies:** use only what this file lists. Ask before adding anything else. Prefer hand-written code (PRNG, deflate fallback, IndexedDB wrapper, service worker) over new packages.

## Toolchain
- Node 22 (22.17 on the build machine). Build-time scripts in `/scripts/` are TypeScript run with `node --experimental-strip-types`, so no extra runner is needed.
- Because of that, all code follows Node's type-stripping rules: relative imports include the file extension (`./serializer.ts`), types are imported with `import type`, and only erasable syntax is used (no `enum`, `namespace` or constructor parameter properties).

## AI
- **Never ship an LLM API key in client code.** Build-time keys come from environment variables and are never committed.
- The Ghost Editor runs at build time, as a script or a Kiro Crew job. It drafts pages and telegrams and runs the validators. Pages are signed and written as JSON to `public/pages/` only after a person approves the edition.
- The Operator works offline, using retrieval over stored pages plus templated answers. It can optionally call an LLM if the user supplies their own key. That call sends only the question and the public pages it cites, never the device's location, family keys or sealed pages. Every answer must cite a page ID.

## Performance budgets
- Each page's serialised data: **≤ 2 KB**. Newsflash telegram: **≤ 140 bytes per sound frame**.
- First load over 2G: about **150 KB** of compressed JavaScript and CSS (the effects layers load lazily).
- The simulator holds 60 fps with 2,000 agents on a mid-range laptop. Use canvas rendering, not DOM nodes. Teletext pages never use canvas (see `safety.md`).

## Code rules
- **Pure logic** (`src/core/`) contains no DOM: page model, codecs, signatures, relay rules and simulator.
- **The UI** (`src/ui/`) is only React components and skins.
- Core code never reads the clock. Callers pass the current time in, so expiry and freshness checks are deterministic in tests.
- All randomness in the simulator goes through a **seeded PRNG**, so a given seed always produces the same run.

## Build process
- After each task, run the tests related to it.
- If a property test fails, write the counterexample and an explanation of the bug in `docs/kiro-log.md` before fixing it, and include both in the task summary.
- Keep a running log in `docs/kiro-log.md`: the date, spec, task, and what the tests caught.
- After building each UI screen, screenshot it beside its reference design in `designs/retro-os/` and list the differences in `docs/kiro-log.md`. Use the Chrome DevTools MCP when it is available, otherwise headless Chrome.
