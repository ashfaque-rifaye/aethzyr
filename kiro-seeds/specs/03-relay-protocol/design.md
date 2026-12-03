# Design: Relay protocol

## Envelope
```ts
interface Envelope { sealed: SealedPage; hops: number; maxHops: number; via: string[] /* callsigns, ≤6 */ }
```
- `canRelay(env, now)` = `verify(env.sealed) === 'genuine' && env.hops < env.maxHops && fresh(env.sealed.page.header, now)`
- `relay(env, me)` = `{...env, hops: env.hops+1, via: [...env.via, me].slice(-6)}`
- `merge(mailbag, env)` keeps one entry per (issuer, page) pair with the highest edition, de-duplicated by page hash.

## Sealed family pages
- The family key is a passphrase such as `RAVEN-0417`. It is stretched with PBKDF2-SHA256 (100k rounds) into an AES-GCM-256 key.
- A sealed body is the IV followed by the ciphertext. If it doesn't fit in a 140-byte frame, it goes by QR.
- Number-group view: show the ciphertext as base-10 groups of 5 digits.

## Radiogram
- `CHECK` is computed as the word count of the text, where `X` counts as a word, following radiogram convention.
- The AI writer turns free speech into radiogram style. It is validated afterwards for length 140 bytes or less, uppercase, and no names beyond what the user typed.

## Correctness properties
1. **No forged relay:** for any envelope whose verification fails, `canRelay` is false.
2. **Hop bound:** for any chain of relays, hops never exceed maxHops, and `canRelay` becomes false at maxHops.
3. **Merge idempotent:** `merge(merge(m, e), e)` equals `merge(m, e)`.
4. **Merge commutative:** for pages from different keys, `merge(merge(m, a), b)` equals `merge(merge(m, b), a)`.
5. **Newest wins:** after merging editions in any order, the mailbag holds the highest edition.
6. **Seal round trip:** `open(seal(text, key), key)` equals `text`. With any other key, `open` fails.
7. **CHECK correct:** `check(text)` equals the number of whitespace-separated tokens.
8. **Eviction order:** no fresh emergency page is evicted while any stale page remains.
