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
_None yet._

## Screenshots
_None yet._

## Built with Kiro
- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`
- Agent hooks: `.kiro/hooks/`

## Licence
MIT, see `LICENSE`.

## Credits
- Map data (when the Haunted City uses a real town extract): © OpenStreetMap contributors, ODbL.
