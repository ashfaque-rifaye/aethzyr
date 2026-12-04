---
inclusion: always
---

# Safety, legal and accessibility rules (never break these)

## Emergency-alert rules
- **Never** generate the 853 + 960 Hz EAS attention tone, SAME header audio bursts, or the WEA tone. That includes shortened or distorted versions. The FCC bars simulated alert tones (47 CFR 11.45). Use original chimes only.
- Every demo or simulated alert shows a permanent **"DEMO / FICTION · NOT A REAL ALERT"** label.
- Real-alert pages open in **Clear Channel** mode: no glitch effects, no flicker, high contrast, and labelled WHAT / WHERE / DO THIS / FROM / VALID TO fields.
- Never put corrupted or glitched text on safety content.

## Trademarks and copyright
- The two OS skins are **original**. Never use Microsoft, Windows, Apple, Macintosh, Mac OS or Palm names, logos or system sounds.
- **The one exception:** the boot screen may show exactly these three descriptive lines, as plain text and nowhere else: "inspired by Windows 98" under Tape A, "inspired by Mac OS 8" under Tape B, and the footer "Original tribute skins. Not affiliated with Microsoft or Apple." The skins keep their own names (GhostOS 98, Phantom System 8), and still no logos, icons, fonts, sounds or UI copied from either company.
- No BBC Test Card F and no RCA Indian-head pattern. The test card is our own design.
- No film names, quotes or music: Twilight Zone, Poltergeist, The Ring and similar. No Conet Project recordings.

## Accessibility
- Never more than **3 flashes per second**. The Morse screen flash runs at 5 wpm or slower, in a small panel, unless the user opts in.
- Respect `prefers-reduced-motion`. The Plain mood turns off static, rewind and scanlines.
- Text contrast is at least 4.5:1, and touch targets are at least 44 px.
- Teletext is real text in a 40-column grid, never drawn on a canvas. Mosaic graphics use `aria-hidden`.
- Use `aria-live="assertive"` only for real alerts.

## Privacy
- Callsigns are anonymous (for example LANTERN-3). No real names.
- Location never leaves the device. Family keys are stored only on the device.
