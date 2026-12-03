# Requirements: Relay protocol, Mailbag and sealed pages

## Requirement 1: Store and forward (Mailbag)
**User story:** As a resident, I want my phone to keep and pass on fresh pages, so that information spreads without towers.
1. THE device SHALL store received genuine pages in the Mailbag (IndexedDB), grouped as For you, Fresh and Stale.
2. WHEN two receivers meet (sound or QR handshake), THE device SHALL offer every fresh page the other device lacks.
3. THE device SHALL NOT store or relay a forged page.
4. WHEN storage is full, THE device SHALL evict stale pages first, then the oldest non-emergency pages.

## Requirement 2: Hops and time to live
1. Every relayed page SHALL carry a hop count, outside the signed body.
2. THE device SHALL NOT relay a page whose hop count has reached its maximum (default 6) or whose expiry has passed.
3. WHEN a newer edition of the same page number and issuer arrives, THE device SHALL replace the older one.

## Requirement 3: Welfare radiograms ("I'm safe")
**User story:** As a family member, I want to send "I'm safe" that only my family can read, so that they stop worrying.
1. A radiogram SHALL have NR, precedence (Emergency / Priority / Welfare), CHECK (word count), place, time, TO, text and signature fields.
2. THE text SHALL fit in a single 140-byte sound frame.
3. WHEN a family key is chosen, THE radiogram body SHALL be encrypted with that key, while the routing header stays readable.
4. Devices without the key SHALL relay sealed radiograms but SHALL display them only as number groups.

## Requirement 4: Relay feedback (no dark patterns)
1. THE device SHALL show how many phones it passed each page to, and the relay chain of anonymous callsigns.
2. THE device SHALL show the page's remaining life as a countdown (the candle).
3. THE system SHALL NOT use streaks, guilt messages or volume leaderboards.
