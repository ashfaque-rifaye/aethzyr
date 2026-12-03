# Tasks: Relay protocol

- [x] 1. Envelope type plus `canRelay` and `relay`, with no-forged-relay and hop-bound property tests
- [ ] 2. Mailbag store in IndexedDB, plus `merge`, with idempotent, commutative and newest-wins property tests
- [x] 3. Eviction policy, with an eviction-order property test
- [x] 4. Family-key sealing with PBKDF2 and AES-GCM, with a seal round-trip property test
- [ ] 5. Number-group display of sealed bodies
- [x] 6. Radiogram model plus `check()`, with a CHECK-correct property test
- [ ] 7. Swap handshake: exchange page-ID lists and send only what's missing
- [ ] 8. Relay feedback view: reach count, callsign chain, candle countdown
