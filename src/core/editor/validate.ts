// Ghost Editor step 3 (spec 05, task 2): the traceability gate. Every fact must cite sentences
// that exist, and every number or time in a fact must appear in a sentence it cites. Anything
// else is rejected, and a rejected fact blocks signing. The gate does not trust the extractor:
// it checks rule-based facts, facts a person typed and model output in exactly the same way.
import type { Sentence } from './split.ts';

export const FIELDS = ['WHAT', 'WHERE', 'DO THIS', 'FROM', 'VALID TO', 'NOTE'] as const;
export type Field = (typeof FIELDS)[number];

export interface Fact {
  readonly id: string;
  readonly field: Field;
  readonly text: string;
  /** IDs of the bulletin sentences the fact came from (S1, S2, …). */
  readonly sourceIds: readonly string[];
}

export interface Rejection {
  readonly fact: Fact;
  readonly reason: string;
}

export interface Validation {
  readonly accepted: readonly Fact[];
  readonly rejected: readonly Rejection[];
}

/** Numbers and times exactly as written: "4.4", "23:00", "180", "1,200". */
export function numbersIn(text: string): string[] {
  return text.match(/\d+(?:[.,:]\d+)*/g) ?? [];
}

/** Why a fact is rejected, or null if it is traced. */
export function checkFact(fact: Fact, byId: ReadonlyMap<string, Sentence>): string | null {
  if (!(FIELDS as readonly string[]).includes(fact.field)) return `unknown field "${fact.field}"`;
  if (fact.text.trim() === '') return 'the fact is empty';
  if (fact.sourceIds.length === 0) return 'no source sentence';
  const missing = fact.sourceIds.find((id) => !byId.has(id));
  if (missing !== undefined) return `cites ${missing}, which is not in the bulletin`;
  const cited = new Set(fact.sourceIds.flatMap((id) => numbersIn(byId.get(id)?.text ?? '')));
  const invented = numbersIn(fact.text).find((n) => !cited.has(n));
  if (invented !== undefined) return `"${invented}" is not in ${fact.sourceIds.join(', ')}`;
  return null;
}

export function validateFacts(facts: readonly Fact[], sentences: readonly Sentence[]): Validation {
  const byId = new Map(sentences.map((s) => [s.id, s]));
  const accepted: Fact[] = [];
  const rejected: Rejection[] = [];
  for (const fact of facts) {
    const reason = checkFact(fact, byId);
    if (reason === null) accepted.push(fact);
    else rejected.push({ fact, reason });
  }
  return { accepted, rejected };
}
