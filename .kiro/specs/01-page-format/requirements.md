# Requirements: Page format ("the page is the packet")

## Introduction
Each piece of information in Ghost Signal is a self-contained Teletext-style page. The page model, renderer, serializer and seal are shared by every carrier and app.

## Requirement 1: Page model
**User story:** As an editor, I want every page to follow one compact structure, so that any receiver can display it.
1. The page SHALL contain: page number (100–899), title, area code, event type, issued time, expiry time, issuer ID, language, rows of styled text, optional mosaic graphics, and Fastext links (red/green/yellow/cyan → page numbers).
2. WHEN a page is rendered, THE system SHALL produce exactly a 40-column × 24-row grid.
3. IF a row is longer than 40 characters, THEN THE system SHALL wrap it at word boundaries without losing any character.
4. IF a page has more than 24 rows, THEN THE system SHALL refuse to publish it and report which rows overflow.

## Requirement 2: Byte budget
**User story:** As someone on 2G, I want pages to be tiny, so that they load and travel fast.
1. THE serialized page SHALL be 2,048 bytes or smaller, including its seal.
2. WHEN a page exceeds the budget, THE editor SHALL show the size and block publishing.
3. THE receiver SHALL show the page size and a comparison with a typical web page.

## Requirement 3: Serialization
1. THE system SHALL serialize pages to a compact binary form and parse them back.
2. Parsing a serialized page SHALL return a page equal to the original.
3. IF the input is malformed, THEN THE parser SHALL return an error, never throw or crash.

## Requirement 4: Seal (signature)
**User story:** As a resident, I want to know a page really comes from Civil Protection, so that I can ignore fakes.
1. THE editor SHALL sign every published page with the issuer's private key.
2. WHEN a page is received, THE receiver SHALL verify the signature against the issuer keys bundled for the area.
3. IF verification fails, THEN THE receiver SHALL mark the page "Forged · rejected", SHALL NOT show it as genuine, and SHALL NOT relay it.
4. THE receiver SHALL show 4 human-readable key words derived from the issuer key, so people can compare them with the printed area card.
5. THE system SHALL use ECDSA P-256 with SHA-256 (WebCrypto) as its only signature algorithm, with 64-byte raw (r‖s) signatures, so every receiver can check every page.

## Requirement 5: Freshness and area
1. WHEN the current time is past a page's expiry, THE receiver SHALL mark it stale and dim it.
2. WHEN a page's area is not the user's area, THE receiver SHALL show it dimmed, but not hidden.
3. Emergency pages (300–399) SHALL open in Clear Channel mode.
