# Design: Ghost Editor and Operator

## Ghost Editor pipeline (`core/editor`, build time)
1. **Split:** break the bulletin into sentences, each with an ID.
2. **Extract:** an LLM call with a JSON schema returns `{facts: [{text, sourceIds[]}], event, area, expires}`.
3. **Validate:** every `sourceId` must exist, and every number or time in a fact must appear in a cited sentence. Anything else is rejected.
4. **Compose:** a deterministic template turns the facts into a Page. A deterministic compressor produces the telegram (drop articles, use STOP, abbreviate from a fixed list).
5. **Check:** use the page-format and carrier validators.
6. **Sign:** only after a person approves. The output goes to `public/pages/*.json`.

## Operator (`core/operator`, on device)
- Index: a keyword and synonym table over stored page rows, using a small multilingual synonym list (sleep→shelter, water→water point).
- Intents: shelter, water, medical, family, weather, what to do. Each intent maps to page ranges.
- Answer: a template filled from the best page rows, plus a citation `{page, sealedAt}`.
- Optional: a user-supplied key lets an LLM rephrase the template. It must keep the citation and must not add new facts. Its output is checked for numbers that aren't in the cited page.

## Correctness properties
1. **Traceability:** for any extraction accepted by the validator, every fact has at least one existing source ID, and every number or time in it appears in a cited sentence.
2. **Telegram bound:** for any accepted fact set, the telegram is at most 140 bytes.
3. **Citation always:** for any question, the answer either cites at least one genuine fresh page or is the "I don't know" answer.
4. **No invented numbers:** every number in an Operator answer appears in a cited page.
5. **Stale excluded:** stale or forged pages are never cited.
6. **Radiogram bound:** any accepted radiogram text is at most 140 bytes, uppercase, and its CHECK equals its word count.
