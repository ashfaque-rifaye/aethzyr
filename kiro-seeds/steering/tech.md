---
inclusion: always
---

# Tech stack and constraints

## Stack
- **Build:** Vite and TypeScript (strict mode).
- **UI:** React 18. One codebase serves two skins (GhostOS 98 and Phantom System 8) and the GhostPilot mobile layout.
- **Tests:** Vitest for unit tests and **fast-check** for property-based tests. Every spec defines correctness properties, and each one gets a property test.
- **Offline:** a service worker (Workbox or hand-written). Pages are stored in IndexedDB.
- **Hosting:** a static site (Netlify, Vercel or AWS Amplify), with no app server.

## Libraries
| Need | Choice | Notes |
|---|---|---|
| Data over sound | `ggwave` (MIT, WASM) | 140-byte maximum per message, roughly 8–16 B/s. Default to audible "fast" mode. |
| QR generation | `qrcode` | A whole page fits in one code at error-correction level M |
| QR scanning | `jsQR` | Safari and Firefox lack `BarcodeDetector` |
| Signatures | WebCrypto ECDSA P-256 | 64-byte raw signature. Use Ed25519 only where the browser supports it. |
| Compression | Built-in `CompressionStream('deflate-raw')` | With a pure-TS fallback |
| Text to speech | Web Speech API | Prefer voices that work offline (`localService`) |
| Map data | Pre-extracted OpenStreetMap GeoJSON for one demo town | Bundled; no runtime API calls |
| Weather and earthquake data | Open-Meteo and USGS feeds | Both work from the browser (CORS), but are optional, because pages are pre-built for the demo |

## AI
- **Never ship an LLM API key in client code.**
- The Ghost Editor runs at build time, as a script or a Kiro Crew job. It writes signed page JSON into `public/pages/`.
- The Operator works offline with retrieval over stored pages plus templated answers. It can optionally call an LLM if the user supplies their own key. Every answer must cite a page ID.

## Performance budgets
- Each page's serialised data: **≤ 2 KB**. Newsflash telegram: **≤ 140 bytes per sound frame**.
- First load over 2G: about **150 KB** of JavaScript and CSS (the effects layers load lazily).
- The simulator holds 60 fps with 2,000 agents on a mid-range laptop. Use canvas rendering, not DOM nodes.

## Code rules
- **Pure logic packages** (`core/`) contain no DOM: page model, codecs, signatures, relay rules and simulator.
- **The UI** (`ui/`) is only React components and skins.
- All randomness in the simulator goes through a **seeded PRNG**, so a given seed always produces the same run.
