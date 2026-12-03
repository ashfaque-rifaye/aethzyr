# Design: Page format

## Data model (TypeScript)
```ts
type PageNumber = number;              // 100..899
type Color = 'black'|'red'|'green'|'yellow'|'blue'|'magenta'|'cyan'|'white';
interface Span { text: string; fg?: Color; bg?: Color; doubleHeight?: boolean }
interface Header {
  page: PageNumber; title: string; area: string;          // e.g. "EAST-DIST"
  event: 'FLW'|'SHL'|'WTR'|'WX'|'INFO'|'WELFARE'|'DRILL';
  issued: number; expires: number;                          // unix seconds
  issuer: string; lang: 'en'|'es'|'ar'|'fr'; edition: number;
}
interface Page { header: Header; rows: Span[][]; mosaic?: Uint8Array; fastext: [PageNumber,PageNumber,PageNumber,PageNumber] }
interface SealedPage { page: Page; sig: Uint8Array /* 64 B P-256 raw */ }
```

## Modules
- `render(page) -> Grid` returns a 40×24 array of cells. It is pure, deterministic, and makes no DOM calls.
- `wrap(text, width=40) -> string[]` breaks lines at word boundaries and splits words longer than 40 characters.
- `encode(sealed) -> Uint8Array` and `decode(bytes) -> Result<SealedPage, DecodeError>`. Encoding is a versioned binary header, then deflate-raw rows, then the signature.
- `sign(page, privateKey)` and `verify(sealed, publicKeys) -> 'genuine'|'forged'|'unknown-issuer'`.
- `keyWords(publicKey) -> [string,string,string,string]` maps the SHA-256 of the key onto a fixed 256-word list.
- `freshness(header, now) -> 'fresh'|'stale'`.

## Correctness properties (for property-based tests)
1. **Grid shape:** for any page, `render(page)` returns exactly 24 rows of 40 cells.
2. **Lossless wrap:** for any string `s`, `wrap(s).join('')` with whitespace normalised equals `s` with whitespace normalised.
3. **Round trip:** for any valid sealed page `p`, `decode(encode(p))` equals `p`.
4. **Budget:** for any page accepted by `publish()`, `encode(p).length` is at most 2048.
5. **Tamper detection:** changing any byte of an encoded page makes `verify` return `'forged'`, or makes `decode` fail.
6. **No crash:** for any random bytes, `decode` returns a Result and never throws.
7. **Freshness is monotonic:** if a page is stale at time t, it is stale at every t′ > t.
