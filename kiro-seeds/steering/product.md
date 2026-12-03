---
inclusion: always
---

# Product: Ghost Signal

## One line
A serverless emergency-information network that brings old broadcast technology back to life. AI writes tiny signed pages, and those pages reach people when the internet and cell towers fail.

## The problem
When a disaster takes out power and mobile networks (95.6% of cell sites in Puerto Rico after Hurricane Maria; 74% during Hurricane Helene), people lose access to trustworthy, up-to-date instructions just when they need them. Fake alerts spread too. Typical web pages are over 2 MB, which is far too heavy for degraded networks.

## Who it is for
- **Residents** in an outage, including people with low literacy, people who speak other languages, and older phones.
- **Volunteers and shelter staff** who need to pass information on.
- **Civil-protection editors** who publish bulletins.
- **Judges and demo viewers**, who experience it as a haunted 90s computer that plays inside a VHS tape.

## Core idea: "the page is the packet"
Every piece of information is a self-contained, signed Teletext-style page of 40×24 characters and at most 2 KB. Pages travel over carriers that survive outages:
- web or offline cache
- a printed QR code
- sound between phones (a newsflash telegram of 140 bytes or less per frame)
- a Morse beacon
- being read aloud over radio

## Old technology we revive (each one has a real job)
| Technology | Job in Ghost Signal |
|---|---|
| Teletext/Ceefax (1974–2012) | The 40×24 page format, 3-digit page numbers, Fastext keys |
| CONELRAD (1951–63) | Fixed emergency channels: P100 is the index, P300 holds alerts |
| SAME/EAS header | Event, area, issued, expires and issuer fields on every page |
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
1. **Ghost Editor:** turns a long bulletin into a page and a telegram, with every fact traced to the source.
2. **The Operator:** answers questions **only** from signed pages stored on the device, and always cites the page.
3. **Simulator advice:** suggests where to place posters, and debriefs the player after a run.
4. **Radiogram writer:** turns speech or free text into radiogram style.

## Product principles
- **Trust beats spectacle.** Real alerts switch to Clear Channel mode: no effects, plain high-contrast text.
- **Offline first.** Everything important works without a network.
- **Every retro element does a job.** Lamps show status, Nixie digits show numbers, knobs set levels.
- **Honesty.** Simulations and demo alerts are always labelled as fiction.

## Success for the hackathon demo
1. Two phones in airplane mode exchange a signed newsflash by sound.
2. A forged page is rejected on screen.
3. The Haunted City simulation reaches 90% of residents within 90 seconds.
4. Switching tapes moves between GhostOS 98 and Phantom System 8.
