# Tasks: Page format

- [x] 1. Define the `Page`, `Header`, `Span` and `SealedPage` types in `src/core/page/types.ts`
- [x] 2. Implement `wrap()`, with property tests for lossless wrapping and width 40 or less
- [x] 3. Implement `render()` to a 40×24 grid, with a property test for grid shape
- [x] 4. Implement the versioned binary `encode`/`decode`, with property tests for round trip and no crash
- [x] 5. Implement the byte-budget check and `publish()` guard, with a property test for the budget
- [x] 6. Implement ECDSA P-256 `sign`/`verify` with WebCrypto, with a tamper-detection property test
- [x] 7. Implement `keyWords()` with the bundled word list, plus a unit test
- [x] 8. Implement `freshness()` and area dimming, with a monotonic-freshness property test
- [ ] 9. Add a `TeletextView` React component that renders the grid as real text with the 8 colours and double height
- [x] 10. Add the Clear Channel view for pages 300–399
