// Ghost Editor step 2, offline (spec 05, task 2): a rule-based extractor that stands in for the LLM
// call, so the editor runs with no network and no API key. It sorts sentences into the Clear
// Channel fields and only ever deletes words, so a fact never holds a number its sentence lacks.
// The validator still checks every fact, exactly as it would check model output.
import type { EventCode } from '../page/model.ts';
import type { Sentence } from './split.ts';
import type { Fact, Field } from './validate.ts';

export interface Extraction {
  readonly facts: readonly Fact[];
  readonly event: EventCode;
  readonly headline: string;
}

const HAZARDS: readonly (readonly [RegExp, EventCode, string])[] = [
  [/\bflood/i, 'FLW', 'FLOOD WARNING'],
  // One sentence at a time, so ".*" can cross decimal points ("4.1 m") without crossing sentences.
  [/\b(?:river|water level|gauge)\b.*\b(?:rising|rises|peak|above)\b/i, 'FLW', 'FLOOD WARNING'],
  [/\bevacuat/i, 'EVAC', 'EVACUATION'],
  [/\bboil\b|\bdrinking water\b|\bwater supply\b/i, 'WTR', 'WATER NOTICE'],
  [/\bshelters? (?:is|are) open\b/i, 'SHL', 'SHELTERS OPEN'],
  [/\bstorm\b|\bgale\b|\bheavy rain\b|\bsnow\b|\bheatwave\b/i, 'WX', 'WEATHER WARNING'],
];
const FROM = /^(?:this (?:warning|notice|bulletin|update|message) (?:is|was) (?:issued|sent) by|issued by)\s+/i;
const ADVICE =
  /^(?:please\s+)?(?:all\s+)?(?:residents|people|everyone|you|drivers|families|visitors)(?:\s+(?:in|of|near)\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)?\s+(?:should|must|need to|are (?:advised|asked|urged|told) to)\s+/i;
const IMPERATIVE =
  /^(?:please\s+)?(?:move|go|take|leave|avoid|do not|don't|never|stay|boil|bring|call|check|keep|turn off|switch off|follow|head|use|tell|help|charge|fill|wait)\b/i;
const VALID = /\b(?:valid (?:until|to)|remains in force until|in force until|until|expires(?: at)?)\b\s*/i;
const PLACE = /\b(?:district|street|road|lane|bridge|avenue|park|square|estate|village|quay|ward|junction)s?\b/i;
const FILLER =
  /^(?:(?:the|our)\s+(?:latest|evening|morning|last)\s+(?:reading|update|report|check)s?\s+(?:shows?|says?|is)\s+(?:that\s+)?|it is (?:expected|forecast|likely) that\s+|we (?:expect|can confirm) (?:that\s+)?|please note (?:that\s+)?)/i;

/** How many facts each field takes. Extra sentences with numbers become notes. */
const LIMITS: Readonly<Record<Field, number>> = { WHAT: 1, WHERE: 1, 'DO THIS': 4, FROM: 1, 'VALID TO': 1, NOTE: 3 };

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/[.!]+$/, '').trim();
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A heading: capitals only, with no full stop at the end. It names the bulletin but states no fact. */
function isHeading(sentence: string): boolean {
  return /[A-Z]/.test(sentence) && sentence === sentence.toUpperCase() && !/[.!?]$/.test(sentence);
}

/** The field a sentence belongs to and its fact text, or null to leave it out. */
export function classify(sentence: string): { field: Field; text: string } | null {
  if (isHeading(sentence.trim())) return null;
  const s = clean(sentence);
  if (!s) return null;
  if (FROM.test(s)) return { field: 'FROM', text: s.replace(FROM, '') };
  if (ADVICE.test(s)) return { field: 'DO THIS', text: capitalise(s.replace(ADVICE, '')) };
  if (IMPERATIVE.test(s)) return { field: 'DO THIS', text: capitalise(s.replace(/^please\s+/i, '')) };
  const valid = VALID.exec(s);
  if (valid && /\d/.test(s.slice(valid.index))) return { field: 'VALID TO', text: s.slice(valid.index + valid[0].length) };
  if (HAZARDS.some(([re]) => re.test(s))) return { field: 'WHAT', text: capitalise(s.replace(FILLER, '')) };
  if (PLACE.test(s)) return { field: 'WHERE', text: capitalise(s.replace(FILLER, '')) };
  if (/\d/.test(s)) return { field: 'NOTE', text: capitalise(s.replace(FILLER, '')) };
  return null;
}

export function extract(sentences: readonly Sentence[]): Extraction {
  const facts: Fact[] = [];
  const counts = new Map<Field, number>();
  for (const sentence of sentences) {
    const found = classify(sentence.text);
    if (!found || !found.text) continue;
    let field = found.field;
    if ((counts.get(field) ?? 0) >= LIMITS[field]) {
      if (!/\d/.test(found.text)) continue;
      field = 'NOTE';
      if ((counts.get(field) ?? 0) >= LIMITS[field]) continue;
    }
    counts.set(field, (counts.get(field) ?? 0) + 1);
    facts.push({ id: `F${facts.length + 1}`, field, text: found.text, sourceIds: [sentence.id] });
  }
  const what = facts.find((f) => f.field === 'WHAT')?.text ?? '';
  const hazard = HAZARDS.find(([re]) => re.test(what)) ?? HAZARDS.find(([re]) => sentences.some((s) => re.test(s.text)));
  return { facts, event: hazard?.[1] ?? 'INFO', headline: hazard?.[2] ?? 'NOTICE' };
}
