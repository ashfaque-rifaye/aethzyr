# Design: Carriers

## QR
- `toQR(sealed) -> string`: encode the sealed page, convert it to base64url, and wrap it as `https://<host>/#p=<data>`. Render it with the `qrcode` library.
- `fromQR(text) -> Result<SealedPage>`: parse the fragment, `decode` it, then `verify` it.
- Poster: a print-CSS A4 layout. Headline at 80 px or larger, the QR code at about 6 cm, a summary, and tear-off tabs.

## Sound (ggwave)
```ts
// One signed telegram = one ggwave frame, 140 bytes or less INCLUDING the signature:
// [ver|flags 1][page 2][issued 4][valid-min 2][kid 4][event 1][reserved 1][areaLen 1][area][text][sig 64]
// That is a 16-byte header, which leaves 60 bytes for area + text.
interface Telegram { page: number; issued: number; expires: number; kid: Uint8Array; event: string; area: string; text: string; demo: boolean }
// Full pages travel as carousel frames: [magic 1][msgId 2][index 1][count 1][chunk ≤135]
```
- `packFlash(telegram, key) -> Uint8Array` returns at most 140 bytes, otherwise a `TooLong` error naming the excess.
- `Carousel`: plays chime → frames → gap, and repeats.
- `Receiver`: a buffer keyed by message ID that assembles carousel frames in any order and drops duplicates.
- Protocol: ggwave audible "fast" mode. The microphone is opened only on the Listen screen.

## Morse
- `toMorse(text) -> Symbol[]` uses the ITU M.1677 table. Timing comes from PARIS: dot = 1200/wpm ms.
- Outputs: a Web Audio oscillator at 600 Hz (the original tone choice), a CSS flash panel of at most 340×256 px, and the torch through `applyConstraints({advanced:[{torch:true}]})` behind feature detection.

## Phonetic script
- `toScript(page) -> string[]`. Codes matching `/[A-Z0-9]{3,8}/` are spelled in the ICAO alphabet and repeated once ("I say again").

## Correctness properties
1. **QR round trip:** for any valid sealed page `p`, `fromQR(toQR(p))` equals `p`.
2. **Frame limit:** for any input accepted by `packFlash`, the output is at most 140 bytes. Any input it rejects would have exceeded 140 bytes.
3. **Order independence:** a receiver fed a message's carousel frames in any order, with any number of duplicates, assembles the same bytes.
4. **Repeat-fill:** if each frame is lost independently but arrives at least once within N carousel cycles, the receiver completes.
5. **Morse round trip:** for any text using only Morse-supported characters, `fromMorse(toMorse(t))` equals `t` in uppercase.
6. **Flash safety:** at the default settings, the generated flash schedule never has more than 3 on-transitions in any 1-second window.
7. **Phonetic:** every alphanumeric code in a page appears in the script fully spelled.
