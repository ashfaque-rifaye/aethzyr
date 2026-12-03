// Ghost Editor step 4 (spec 05, task 3): deterministic templates. Accepted facts become a page in
// the Clear Channel layout (WHAT, WHERE, DO THIS, FROM, VALID TO), and a fixed set of rules
// compresses them into a STOP-style telegram that always fits one 140-byte sound frame.
import { TELEGRAM_FREE_BYTES } from '../carriers/telegram.ts';
import { COLS, DEMO_LABEL, ROWS, isAllowedChar, isEmergency, wrap } from '../page/model.ts';
import type { EventCode, Page } from '../page/model.ts';
import type { Fact, Field } from './validate.ts';

export interface DraftMeta {
  readonly page: number;
  readonly title: string;
  readonly area: string;
  readonly issuer: string;
  readonly kid: string;
  /** Unix seconds. */
  readonly issued: number;
  readonly expires: number;
  readonly edition: number;
  readonly demo: boolean;
  readonly fastext: readonly [number, number, number, number];
}

export interface Composed {
  readonly page: Page;
  /** Facts placed on the page, in order. */
  readonly placed: readonly Fact[];
  /** Facts left off because the page was full. */
  readonly dropped: readonly Fact[];
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const ORDER: readonly Field[] = ['WHAT', 'WHERE', 'DO THIS', 'FROM', 'VALID TO'];
const LABEL_WIDTH = 10;
const FIRST_ROW = 3;
/** Rows 22 and 23 hold the Fastext keys and the demo label. */
const LAST_ROW = ROWS - 3;
const LABEL_ROW = `^Y^k${(' '.repeat(Math.floor((COLS - DEMO_LABEL.length) / 2)) + DEMO_LABEL).padEnd(COLS, ' ')}`;

const pad = (n: number) => String(n).padStart(2, '0');

export function hhmmUtc(unix: number): string {
  const d = new Date(unix * 1000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function stamp(unix: number): string {
  const d = new Date(unix * 1000);
  return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${hhmmUtc(unix)}`;
}

/** Visible page text: typographic quotes become plain ones and characters a page cannot show are dropped. */
export function pageText(text: string): string {
  return Array.from(text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"'))
    .filter((ch) => ch === '^' || isAllowedChar(ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Page markup for visible text: a caret is written "^^". Width is unchanged. */
const markup = (visible: string) => visible.replace(/\^/g, '^^');

function labelled(field: Field, text: string, first: boolean): string[] {
  const wrapped = wrap(pageText(text), COLS - LABEL_WIDTH).map(markup);
  const lines = wrapped.length > 0 ? wrapped : [''];
  return lines.map((line, i) => (i === 0 && first ? `^y ${field.padEnd(LABEL_WIDTH - 1)}^w${line}` : `^w${' '.repeat(LABEL_WIDTH)}${line}`));
}

function head(meta: DraftMeta): string {
  const time = stamp(meta.issued);
  // Issuer codes are [A-Z0-9-]{2,16}; drop the brand when a long one would overflow the row.
  const long = ` P${meta.page} ${meta.issuer} GHOST SIGNAL ${time}`;
  return long.length <= COLS ? `^w P${meta.page} ^y${meta.issuer} ^cGHOST SIGNAL ^w${time}` : `^w P${meta.page} ^y${meta.issuer} ^w${time}`;
}

function bar(headline: string, meta: DraftMeta): string {
  const style = isEmergency(meta.page) ? '^R^k' : '^B^w';
  const visible = Array.from(` ${pageText(`${headline} · ${meta.area}`)}`).slice(0, COLS).join('');
  return `${style}${markup(visible.padEnd(COLS, ' '))}`;
}

const KEY_NAMES: Readonly<Record<number, string>> = { 100: 'INDEX', 101: 'WEATHER', 300: 'ALERT', 310: 'SHELTER', 320: 'WATER' };

/** The four Fastext keys, named where the page is a standard one, numbers only if the names overflow. */
function fastextRow(meta: DraftMeta): string {
  const [a, b, c, d] = meta.fastext;
  const name = (n: number) => (KEY_NAMES[n] ? ` ${KEY_NAMES[n]}` : '');
  const named = `^r${a}${name(a)} ^g${b}${name(b)} ^y${c}${name(c)} ^c${d}`;
  return named.replace(/\^./g, '').length <= COLS ? named : `^r${a} ^g${b} ^y${c} ^c${d}`;
}

export function composePage(facts: readonly Fact[], headline: string, event: EventCode, meta: DraftMeta): Composed {
  const room = LAST_ROW - FIRST_ROW + 1;
  const main = ORDER.flatMap((field) => facts.filter((f) => f.field === field));
  const notes = facts.filter((f) => f.field === 'NOTE');
  const placed: Fact[] = [];
  const dropped: Fact[] = [];
  const body: string[] = [];
  for (const fact of main) {
    const first = !placed.some((p) => p.field === fact.field);
    const lines = labelled(fact.field, fact.text, first);
    if (body.length + lines.length > room) {
      dropped.push(fact);
      continue;
    }
    body.push(...lines);
    placed.push(fact);
  }
  for (const fact of notes) {
    const lines = wrap(pageText(fact.text), COLS - 1).map((line) => `^c ${markup(line)}`);
    const gap = placed.some((p) => p.field === 'NOTE') ? 0 : 1;
    if (body.length + gap + lines.length > room) {
      dropped.push(fact);
      continue;
    }
    if (gap) body.push('');
    body.push(...lines);
    placed.push(fact);
  }
  const rows = [head(meta), bar(headline, meta), '', ...body];
  while (rows.length < ROWS - 2) rows.push('');
  rows.push(fastextRow(meta));
  if (meta.demo) rows.push(LABEL_ROW);
  const page: Page = {
    header: {
      page: meta.page,
      title: meta.title,
      area: meta.area,
      event,
      issued: meta.issued,
      expires: meta.expires,
      issuer: meta.issuer,
      kid: meta.kid,
      lang: 'en',
      edition: meta.edition,
      demo: meta.demo,
      fastext: [...meta.fastext],
    },
    body: { rows },
  };
  return { page, placed, dropped };
}

/** Telegram style: no articles or helper words, a few fixed abbreviations, STOP between parts. */
const DROP = new Set(['A', 'AN', 'THE', 'PLEASE', 'THAT', 'IS', 'ARE', 'WILL', 'BE', 'BEEN', 'ALREADY', 'STILL', 'VERY']);
const ABBREVIATIONS: Readonly<Record<string, string>> = {
  IMMEDIATELY: 'NOW',
  APPROXIMATELY: 'ABOUT',
  STREET: 'ST',
  ROAD: 'RD',
  AVENUE: 'AVE',
  INFORMATION: 'INFO',
  KILOMETRES: 'KM',
  METRES: 'M',
  MINUTES: 'MIN',
  HOURS: 'HRS',
  TELEPHONE: 'PHONE',
};

/** Words a shortened clause must not end on: "…ONE BAG AND" reads as a mistake. */
const DANGLING = new Set(['AND', 'OR', 'BUT', 'TO', 'WITH', 'AT', 'ON', 'IN', 'OF', 'FOR', 'BY', 'FROM', 'LET', 'NOT', 'DO', 'IF', 'WHICH']);

export function telegramWords(text: string): string[] {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9:./\- ]+/g, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/^[.:/-]+|[.:/-]+$/g, ''))
    .filter((word) => word !== '' && !DROP.has(word))
    .map((word) => ABBREVIATIONS[word] ?? word)
    // "STOP" separates the parts of a telegram, so a stop in the text itself is written HALT.
    .map((word) => (word === 'STOP' ? 'HALT' : word));
}

/** The longest start of `words` that fits `room` characters: whole clauses first, then words. */
function shorten(words: readonly string[], room: number): string[] {
  const fit = (w: readonly string[]) => w.join(' ').length <= room;
  if (fit(words)) return [...words];
  for (let end = words.length - 1; end > 0; end--) {
    if (words[end] === 'AND' || words[end - 1]?.endsWith(',')) {
      const clause = words.slice(0, end);
      if (fit(clause)) return clause;
    }
  }
  let cut = [...words];
  while (cut.length > 0 && (!fit(cut) || DANGLING.has(cut.at(-1) ?? ''))) cut = cut.slice(0, -1);
  return cut;
}

/**
 * The newsflash: headline STOP first DO THIS fact STOP SEE P<page>. The headline and the pointer to
 * the full page always stay; the DO THIS clause gets the room left and is cut back to whole
 * clauses or words. The result is never empty and always satisfies `fits(area, text)`, so the
 * signed telegram is at most 140 bytes.
 */
export function compressTelegram(facts: readonly Fact[], headline: string, area: string, page: number): { text: string; used: readonly string[] } {
  const budget = TELEGRAM_FREE_BYTES - area.length;
  const pointer = `SEE P${page}`;
  const words = telegramWords(headline);
  let head = shorten(words, budget - pointer.length - ' STOP '.length);
  if (head.length === 0) head = [(words[0] ?? 'NOTICE').slice(0, Math.max(1, budget - pointer.length - ' STOP '.length))];
  const todo = facts.find((f) => f.field === 'DO THIS');
  const room = budget - head.join(' ').length - pointer.length - 2 * ' STOP '.length;
  const action = todo ? shorten(telegramWords(todo.text), room) : [];
  const parts = [head.join(' '), ...(action.length >= 2 ? [action.join(' ')] : []), pointer];
  return { text: parts.join(' STOP '), used: action.length >= 2 && todo ? [todo.id] : [] };
}
