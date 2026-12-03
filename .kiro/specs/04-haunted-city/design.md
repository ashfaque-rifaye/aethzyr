# Design: Haunted City simulator

## Architecture
- `core/sim/world.ts`: a street graph (nodes and edges from GeoJSON), with districts, towers and posters.
- `core/sim/agent.ts`: each resident has a position, a path, `hasApp`, `relayWillingness`, a mailbag (the Envelope set from spec 03), and battery.
- `core/sim/step.ts`: `step(state, dt, rng) -> state`. This is a pure function with a fixed time step of 0.25 simulated seconds.
- Sound range is 6 m within the same street segment. The chance a transfer succeeds per tick depends on distance.
- `core/sim/score.ts`: computes reached %, time to 90%, forged blocked, and stars (90% in ≤60 s = 3 stars, ≤75 s = 2, ≤90 s = 1).
- Rendering: one canvas layer for streets and agents, plus a React overlay for panels in GhostOS 98 or Phantom System 8 chrome.
- PRNG: a seeded mulberry32. The seed is shown in the UI so a run can be replayed.

## AI hooks (build time or bring-your-own key)
- Poster advice: a heuristic first. Find the densest cluster of unreached residents near a street node and suggest it. The LLM only phrases the suggestion.
- Debrief: a template filled with run stats. The LLM only rephrases it, and the numbers are never invented.

## Correctness properties
1. **Determinism:** for any seed and inputs, two runs give identical state hashes at every tick.
2. **Monotonic reach:** with no expiry before the end, the reached count never decreases.
3. **Forged containment:** with Signed = ON, for any scenario, forged acceptance stays 0 and forged blocked is at least 0.
4. **Conservation:** reached + waiting always equals the population.
5. **Cell-only baseline:** once all towers are down, cell-only reach stops increasing.
6. **Hop bound:** no agent's copy has more than maxHops hops.
7. **Score bounds:** stars are always 0 to 3 and reach % is always 0 to 100.
