# Requirements: Carriers (QR, sound, Morse, read aloud)

## Introduction
Carriers move sealed pages and newsflashes between devices without a network.

## Requirement 1: Full page by QR
**User story:** As a shelter volunteer, I want to print a page as one QR code, so that anyone can scan it with no internet.
1. THE system SHALL encode a whole sealed page into a single QR code at error-correction level M.
2. WHEN a QR code is scanned, THE receiver SHALL decode it, verify its seal and display the page, all offline.
3. THE system SHALL generate a printable A4 poster: headline, QR code, short summary, and tear-off page tabs.
4. The QR payload SHALL be a URL fragment (`#p=...`), so a phone's camera app can open Ghost Signal while the data never reaches a server.

## Requirement 2: Newsflash by sound
**User story:** As a resident with no signal, I want my phone to receive a newsflash from a phone nearby, so that I hear about danger.
1. A newsflash SHALL be a telegram of 140 bytes or less INCLUDING its 64-byte ECDSA P-256 signature, sent in one sound frame that carries the page number, area, expiry and telegram text.
2. A sealed newsflash SHALL fit in that single frame. Full pages that need more than one frame SHALL travel as numbered carousel frames of 140 bytes or less each.
3. THE sender SHALL repeat the frames in a carousel until stopped, so receivers can fill gaps.
4. WHEN a telegram is received and its signature verifies against a known issuer key, THE receiver SHALL show "Seal checked". IF the signature fails, THEN it SHALL show "Forged · rejected". IF the key is unknown, THEN it SHALL show "Unverified".
5. THE sender SHALL play an original chime before the data, never an alert tone.
6. THE receiver SHALL show decoding progress in bytes, and a signal-strength meter.

## Requirement 3: Morse beacon
**User story:** As someone with no app on the other end, I want to send SOS or a page number in Morse, so that anyone can read it by eye or ear.
1. THE beacon SHALL send any text of 40 characters or fewer as beeps, small-panel screen flashes, or torch flashes (on Android).
2. Speed SHALL default to 5 wpm and SHALL NOT produce more than 3 flashes per second without an explicit opt-in.
3. THE beacon SHALL loop every 30 seconds until stopped.

## Requirement 4: Read on air
1. THE system SHALL produce a speaking script for a page, spelling codes in the ICAO phonetic alphabet.
2. THE system SHALL read the script aloud with an offline voice where one is available.
