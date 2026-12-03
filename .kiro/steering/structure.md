---
inclusion: always
---

# Project structure

```
/.kiro/            steering, specs, hooks (never gitignored)
/src/core/         pure TypeScript, no DOM
  page/            page model, renderer-to-grid, serializer, byte budget
  seal/            signing and verifying, family-key sealing
  carriers/        qr/, sound/ (ggwave framing + repeat-fill), morse/
  relay/           store-and-forward, hop/TTL rules, dedupe, mailbag
  sim/             Haunted City agents, network model, scoring
  editor/          Ghost Editor prompts + validators (build-time only)
  operator/        retrieval over stored pages, answer templates
/src/ui/
  shell/           VHS frame, boot (VCR), rewind transition, Clear Channel takeover
  skins/os98/      GhostOS 98 window manager, taskbar, Start menu
  skins/phantom8/  Phantom System 8 menu bar, platinum windows
  skins/pilot/     GhostPilot handheld layout (mobile)
  apps/            receiver, listen, operator, telegram, morse, safe, relay,
                   sealed, onair, shelters, mailbag, station, postermaker, city, setup
/scripts/          build-time Node scripts: check-pages.ts (page budget), sign-pages.ts,
                   verify-pages.ts, ghost-editor.ts; hooks/ holds the agent-hook helper
/public/pages/     pre-generated signed demo pages (JSON)
/designs/          reference mockups (.dc.html opens in any browser; README.md indexes them)
/tests/            tests for src/core, in folders that mirror it
/docs/             kiro-log.md (build log), spec-refinement.md (what changed in each spec),
                   hook-log.md (hook firings), kiro-usage.md (how Kiro was used), screenshots/
```

## Conventions
- Each app lives in one folder with three parts: `App.tsx`, `model.ts` and `App.test.tsx`.
- Apps receive their skin chrome through a `Window` component, so the same app runs in both OS skins.
- `src/core/editor/` runs only at build time. Only `/scripts/` and tests import it. `src/ui/` never does, so prompts and keys stay out of the browser bundle.
- Name each property test after its spec folder and property number, for example `01-page-format, Property 3: …`, so every result traces back to its spec.
- Every reference design has a deep link: `/?screen=<design file name>` (for example `/?screen=OS98Safe`) opens the app in that state with demo data, so screenshots can be compared with the design.
- The hook scripts depend on these exact names: `scripts/check-pages.ts`, `scripts/sign-pages.ts`, `scripts/verify-pages.ts` and `scripts/ghost-editor.ts`.

## Page numbers
| Number | Use |
|---|---|
| 100 | Index |
| 101–199 | Everyday information |
| 300–399 | Emergency |
| 600 | Telegram office |
| 700–799 | Sealed pages |
| 888 | Test card |

Numbers not listed are unassigned.
