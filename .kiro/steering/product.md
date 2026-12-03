---
inclusion: always
---

# Product: Ghost Signal

## One line
A serverless emergency-information network that brings old broadcast technology back to life. AI writes tiny signed pages, and those pages reach people when the internet and cell towers fail.

## The problem
When a disaster takes out power and mobile networks, people lose trustworthy, up-to-date instructions just when they need them. FCC outage reports showed over 95% of Puerto Rico's cell sites out of service the day after Hurricane Maria (21 Sept 2017), and 74% of cell sites in the affected western North Carolina counties after Hurricane Helene (28 Sept 2024). Fake alerts spread in the gap. A typical web page is over 2 MB, far too heavy for a degraded network.

## Who it is for
- **Residents** in an outage, including people with low literacy, people who speak other languages, and people on older phones.
- **Volunteers and shelter staff** who pass information on.
- **Civil-protection editors** who publish bulletins.
- **Judges and demo viewers**, who experience it as a haunted 90s computer that plays inside a VHS tape.

## Core idea: "the page is the packet"
Every piece of information is a self-contained, signed, Teletext-style page of 40×24 characters and at most 2 KB. Pages travel over carriers that survive outages:
- the web or the offline cache
- a printed QR code
- sound between phones (a newsflash telegram of 140 bytes or less per frame)
- a Morse beacon
- reading aloud over radio

## Old technology we revive (each one has a real job)
| Technology | Job in Ghost Signal |
|---|---|
| Teletext/Ceefax (1974–2012) | The 40×24 page format, 3-digit page numbers, Fastext keys |
| CONELRAD (1951–63) | Fixed emergency channels: P100 is the index, P300 holds alerts |
| SAME/EAS header | Event, area, issued, expires and issuer fields on every page. We borrow the fields only, never the audio (see `safety.md`). |
| Telegram | The 140-byte "STOP"-style newsflash |
| ARRL radiogram | "I'm safe" welfare messages with precedence and a word count (CHECK) |
| Morse code | A beacon by beep, screen flash or torch |
| ICAO phonetic alphabet | Read-on-air scripts |
| Acoustic modem | Moving data over sound |
| FidoNet | Store-and-forward mailbag |
| Test card and sign-on/sign-off | Receiver calibration and editions |
| Numbers stations | Pages sealed to a family key |
| VHS/VCR, 90s desktop OSes, dial-up | The demo shell: one OS per tape, a rewind transition to switch, and "NO CARRIER" |

## Where AI is used (only here)
1. **Ghost Editor:** turns a long bulletin into a page and a telegram, with every fact traced to the source. It runs at build time, and a person approves each edition before it is signed.
2. **The Operator:** answers questions **only** from signed pages stored on the device, and always cites the page.
3. **Simulator advice:** suggests where to place posters, and debriefs the player after a run.
4. **Radiogram writer:** turns speech or free text into radiogram style.

## Product principles
- **Safety first.** If anything in the other steering files or in a spec conflicts with `safety.md`, `safety.md` wins.
- **Trust beats spectacle.** Real alerts switch to Clear Channel mode: no effects, plain high-contrast text.
- **Offline first.** Everything important works without a network.
- **Every retro element does a job.** Lamps show status, Nixie digits show numbers, knobs set levels.
- **Honesty.** Simulations and demo alerts are always labelled as fiction.

## Success for the hackathon demo
1. Two phones in airplane mode exchange a signed newsflash by sound.
2. A forged page is rejected on screen.
3. The Haunted City simulation reaches 90% of residents within 90 seconds.
4. Switching tapes moves between GhostOS 98 and Phantom System 8.

## If time runs short, build in this order
1. Page format, relay protocol, and the sound and QR carriers
2. The P300 sound demo between two phones, with the seal check
3. The Haunted City with forged-page rejection
4. The GhostOS 98 shell
5. Phantom System 8 and GhostPilot

## Glossary (one term per concept)
- **Page:** a signed, self-contained Teletext-style screen of 40×24 characters, at most 2 KB serialised, with a three-digit number such as P300 (ranges in `structure.md`).
- **Telegram (newsflash):** the short form of a page, 140 bytes or less, so it fits in one sound frame.
- **Carrier:** any way a page travels: web or offline cache, QR code, sound, Morse beacon, or reading on air.
- **Issuer:** the organisation that signs a page. Receivers check the signature against the issuer's public key.
- **Seal check:** verifying a page's issuer signature. A page that fails is shown as forged and rejected.
- **Sealed page:** a page that can only be read with a family key (P700–P799).
- **Edition:** a batch of pages that a person approves and signs together.
- **Mailbag:** a FidoNet-style bundle of pages passed between devices by store-and-forward.
- **Radiogram:** an ARRL-style "I'm safe" welfare message with precedence and a word count (CHECK).
- **Callsign:** the anonymous name a person or device uses, such as LANTERN-3.
- **Clear Channel mode:** the plain, high-contrast takeover for real alerts (rules in `safety.md`).
- **Tape:** one of the two desktop skins, GhostOS 98 or Phantom System 8, chosen at the VCR boot screen. Switching tapes plays the rewind transition.
- **GhostPilot:** the handheld layout used on phones.
- **Mood:** the visual-effects level. The Plain mood turns off static, rewind and scanlines.
