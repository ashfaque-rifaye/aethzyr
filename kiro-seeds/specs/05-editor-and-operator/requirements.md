# Requirements: Ghost Editor (AI copy desk) and the Operator (AI helper)

## Requirement 1: Ghost Editor turns bulletins into pages
**User story:** As a civil-protection editor, I want long bulletins turned into a tiny page and a telegram, so that I can broadcast in minutes.
1. GIVEN a source bulletin (text or PDF text), THE editor SHALL draft a 40×24 Teletext page and a telegram of 140 bytes or less in STOP style.
2. EVERY fact in the draft SHALL link to the source sentence it came from. IF a fact has no source, THEN the editor SHALL flag it and block signing.
3. THE editor SHALL draft translations (EN/ES/AR/FR) and mark each one "needs review" until a person approves it.
4. THE editor SHALL show checks: facts traced, fits 40×24, telegram ≤140 B, plain language, and translations reviewed.
5. Signing and broadcasting SHALL require a human to approve.
6. THE editor SHALL run at build time or on a schedule (Kiro Crew job), never with a key in the client.

## Requirement 2: The Operator answers from signed pages only
**User story:** As a resident, I want to ask "where can I sleep tonight?" in my own words, and get an answer I can trust.
1. THE Operator SHALL answer only from genuine, fresh pages in the device's Mailbag.
2. EVERY answer SHALL cite the page number(s) and seal time it used.
3. IF no stored page answers the question, THEN the Operator SHALL say so and suggest Listen or the test card. It SHALL NOT guess.
4. THE Operator SHALL work offline, using retrieval plus answer templates. Using an LLM is optional and needs the user's own key.
5. THE Operator SHALL offer follow-ups: read aloud, show the page, tell family I'm safe.

## Requirement 3: Radiogram writer
1. GIVEN free speech or text, THE system SHALL propose a radiogram body in uppercase with X as the separator, at most 140 bytes.
2. THE user SHALL be able to edit the proposal before sealing it.
