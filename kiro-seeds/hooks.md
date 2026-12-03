# Kiro hooks to create (in the Kiro hooks panel)

| # | Trigger | Action | Why it matters (say this in the video) |
|---|---|---|---|
| 1 | File saved in `src/core/**` | Run `vitest run --related` | Property tests catch broken page, relay and seal rules within seconds |
| 2 | File saved in `public/pages/**` or `src/core/page/**` | Run the page-budget check (≤2 KB, 40×24, telegram ≤140 B) | Every page stays small enough to travel by sound and QR |
| 3 | File saved in `src/ui/**` | Prompt: "Check this component against steering/safety.md (flashes, contrast, no trademarks, demo labels)" | Safety and legal rules are enforced while building |
| 4 | Before prompt submit | Inject a short reminder: "page is the packet; ≤2 KB; Clear Channel for real alerts; no real alert tones" | Keeps the agent on the product's core constraints |
| 5 | After task completed | Update the README feature list and screenshots list | Docs stay in sync for the judges |
| 6 | Before MCP call (Chrome DevTools) | Load the matching design from `/designs/retro-os` | The agent compares the built screen with the reference design |
| 7 | Manual: "Sign edition" | Run the Ghost Editor build script, then the signature verifier, over `public/pages` | Shows the AI pipeline gated by human approval |

## MCP servers
- **Chrome DevTools MCP:** lets the agent open the app, screenshot each screen, and compare it with `/designs`.
- **Fetch / Open-Meteo / USGS:** optional, for live weather and earthquake pages at build time.

## Kiro Crew (optional, for the Best Kiro Crew App bonus)
- A **"Ghost Editor" crew job** runs every 30 minutes. It pulls feeds, drafts pages and telegrams, runs the validators, and opens a pull request for a person to approve and sign.
