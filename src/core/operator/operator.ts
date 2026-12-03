// The Operator: answers questions offline, ONLY from signed pages stored on the device, and
// always cites them. Answers are extractive (every sentence is copied from a cited page), so
// it cannot invent facts. Spec: .kiro/specs/05-editor-and-operator
import { freshness } from '../page/freshness.ts';
import { visibleText } from '../page/model.ts';
import type { SignedPage } from '../page/model.ts';

export const NO_ANSWER = 'No signed page on this device answers that. Try the index, P100.';
export const MAX_SENTENCES = 3;

export interface Citation {
  readonly page: number;
  readonly title: string;
  readonly issuer: string;
  readonly issued: number;
  /** The cited page is fiction: the answer must carry the DEMO label too. */
  readonly demo: boolean;
}

export interface OperatorAnswer {
  readonly sentences: readonly string[];
  readonly citations: readonly Citation[];
}

const STOP = new Set(
  ('a an the is are am i me my we our us to of in on at for and or can could do does where what when how there ' +
    'tonight today have has it be with any get go find near now please you your this that some will would should ' +
    'tell about which who need want there here up out from by')
    .split(' '),
);

const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  sleep: ['shelter', 'beds', 'gym', 'hall'],
  stay: ['shelter', 'beds'],
  shelter: ['shelter', 'shelters', 'beds', 'open'],
  bed: ['beds'],
  dog: ['pets'],
  cat: ['pets'],
  pet: ['pets'],
  water: ['water', 'drinking', 'boil', 'bottled'],
  drink: ['drinking', 'water'],
  clean: ['boil', 'bottled', 'safe'],
  flood: ['flood', 'river', 'uphill'],
  river: ['river', 'gauge'],
  weather: ['rain', 'wind', 'temp', 'weather'],
  rain: ['rain'],
  wind: ['wind'],
  food: ['food'],
  bus: ['shuttle', 'bus'],
  transport: ['shuttle', 'transport', 'bus'],
  evacuate: ['uphill', 'move'],
  leave: ['uphill', 'move'],
};

function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

/** Search terms for a question: lower case, stop words removed, simple synonyms added. */
export function terms(question: string): string[] {
  const words = (question.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => !STOP.has(word));
  const out = new Set<string>();
  for (const word of words) {
    out.add(word);
    out.add(stem(word));
    for (const synonym of SYNONYMS[stem(word)] ?? SYNONYMS[word] ?? []) out.add(synonym);
  }
  return [...out];
}

export function normalise(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * A page's readable items: each row with its indented continuation rows, whitespace normalised.
 * Skips the Teletext header row, the Fastext row and the DEMO label row.
 */
export function items(signed: SignedPage): string[] {
  const body = signed.page.body;
  if (!('rows' in body)) return [];
  const lines = body.rows.map((row) => visibleText(row) ?? '');
  const out: string[] = [];
  lines.forEach((line, index) => {
    if (index === 0 || /DEMO \/ FICTION/.test(line) || /^\d{3} \S+ \d{3} /.test(line.trim())) return;
    if (!line.trim()) return;
    if (/^\s{3,}/.test(line) && out.length > 0) out[out.length - 1] = normalise(`${out[out.length - 1]} ${line}`);
    else out.push(normalise(line));
  });
  return out;
}

function words(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[a-z0-9]+/g) ?? []).flatMap((word) => [word, stem(word)]));
}

function score(item: string, query: readonly string[]): number {
  const have = words(item);
  return query.reduce((sum, term) => sum + (have.has(term) ? 1 : 0), 0);
}

/**
 * Answer from genuine, fresh, readable pages only. The caller must pass only pages that passed the
 * seal check; pages that have expired at `now` (unix seconds) are never quoted or cited.
 */
export function answer(question: string, genuinePages: readonly SignedPage[], now: number): OperatorAnswer {
  const query = terms(question);
  let best: { signed: SignedPage; scored: { item: string; score: number }[]; top: number } | null = null;
  for (const signed of genuinePages) {
    if (freshness(signed.page.header, now) === 'stale') continue;
    const scored = items(signed).map((item) => ({ item, score: score(item, query) }));
    const titleBonus = score(signed.page.header.title, query) > 0 ? 0.5 : 0;
    const top = Math.max(0, ...scored.map((s) => s.score)) + (scored.some((s) => s.score > 0) ? titleBonus : 0);
    if (top > 0 && (!best || top > best.top)) best = { signed, scored, top };
  }
  if (!best) return { sentences: [NO_ANSWER], citations: [] };
  const threshold = Math.max(1, Math.floor(best.top) - 1);
  const sentences = best.scored
    .filter((s) => s.score >= threshold)
    .slice(0, MAX_SENTENCES)
    .map((s) => s.item);
  const h = best.signed.page.header;
  return { sentences, citations: [{ page: h.page, title: h.title, issuer: h.issuer, issued: h.issued, demo: h.demo }] };
}
