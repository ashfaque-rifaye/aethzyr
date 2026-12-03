// Ghost Editor step 1 (spec 05, task 1): split a bulletin into sentences with IDs S1, S2, …
// Build time only: scripts/ and tests import src/core/editor, the browser bundle never does.

export interface Sentence {
  readonly id: string;
  readonly text: string;
}

/** Words that end with a full stop without ending the sentence. */
const ABBREVIATIONS = new Set(['st', 'rd', 'ave', 'mr', 'mrs', 'ms', 'dr', 'no', 'approx', 'e.g', 'i.e', 'etc', 'mt', 'nr']);
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** Blank lines separate paragraphs, bullet lines stand alone, other lines of a paragraph are joined. */
function blocks(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length > 0) out.push(current.join(' '));
    current = [];
  };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
    } else if (BULLET.test(line)) {
      flush();
      out.push(line.replace(BULLET, ''));
    } else {
      current.push(line);
    }
  }
  flush();
  return out;
}

/** A sentence ends at . ! or ? followed by a space and a capital, digit or quote, except after an abbreviation or an initial. */
function sentencesOf(block: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    const next = block[i + 1];
    if (next !== undefined && next !== ' ') continue;
    if (ch === '.') {
      const word = (/([A-Za-z.]+)$/.exec(block.slice(start, i))?.[1] ?? '').toLowerCase();
      if (ABBREVIATIONS.has(word) || /^[a-z]$/.test(word)) continue;
    }
    const after = block.slice(i + 1).trimStart();
    if (after && !/^[A-Z0-9"'(\u2018\u201c]/.test(after)) continue;
    const sentence = block.slice(start, i + 1).trim();
    if (sentence) out.push(sentence);
    start = i + 1;
  }
  const rest = block.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

export function splitSentences(bulletin: string): Sentence[] {
  return blocks(bulletin)
    .flatMap(sentencesOf)
    .map((text, i) => ({ id: `S${i + 1}`, text }));
}
