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
/public/pages/     pre-generated signed demo pages (JSON)
/designs/          reference mockups (.dc.html opens in any browser)
/tests/            property tests mirror src/core
```

## Conventions
- Each app lives in one folder with three parts: `App.tsx`, `model.ts` and `App.test.tsx`.
- Apps receive their skin chrome through a `Window` component, so the same app runs in both OS skins.
- Page numbers are three digits: 100 is the index, 101–199 everyday information, 300–399 emergency, 600 the telegram office, 700–799 sealed pages, and 888 the test card.
