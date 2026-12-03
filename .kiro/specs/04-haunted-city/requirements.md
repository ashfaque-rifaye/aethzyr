# Requirements: Haunted City blackout simulator

## Introduction
The desktop centrepiece. It simulates a town during a blackout and shows how a signed bulletin spreads through people's phones, and how forged pages fail to spread. It uses the same core relay code as the real app.

## Requirement 1: The town
1. THE simulator SHALL load a bundled street network (an OpenStreetMap extract) for one demo town, with districts, a river and cell towers.
2. THE simulator SHALL place 2,000 residents (default) who move along streets.
3. WHEN the scenario starts, THE simulator SHALL take towers down over time until 0 of 14 remain.

## Requirement 2: Spread
1. A signed bulletin SHALL enter at a source (a shelter).
2. Residents with the app SHALL pass pages on by sound when within range, using the relay rules from spec 03 (hops, TTL, verification).
3. QR posters placed on the map SHALL deliver the page to residents who pass by.
4. THE simulator SHALL show reached residents (cyan), waiting residents (grey), dead towers (✕) and relay paths.

## Requirement 3: Forged pages
1. WHEN the user lifts the guarded switch "Inject forged page", THE simulator SHALL add a forged page at a chosen point.
2. WITH signature checks ON, no resident SHALL accept or relay the forged page, and the counter "Forged blocked" SHALL go up.
3. WITH signature checks OFF (a teaching mode), the forged page SHALL spread in red, so the difference is visible.

## Requirement 4: Controls and comparison
1. Controls: toggles for the Sound, QR, Carry and Signed carriers. Knobs for app users (%), willingness to relay (%) and page lifetime (h). Speed 1×, 10× or 60×.
2. THE chart SHALL compare Ghost Signal, radio-only and cell-only reach over time.
3. All simulation views SHALL be labelled "SIMULATION · FICTION".

## Requirement 5: 90-second Blackout Challenge
1. THE challenge SHALL give the player 90 simulated seconds and 3 QR posters to place.
2. THE results screen SHALL show the % reached, the time to reach 90%, stars, forged pages blocked, and a local high-score table.
3. THE Operator (AI) SHALL give a one-paragraph debrief with one concrete suggestion.

## Requirement 6: Determinism
1. Given the same seed and inputs, THE simulator SHALL produce the identical run.
