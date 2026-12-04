// I'm Safe: turn the person's own words into a radiogram that fits one 140-byte sound frame.
// Offline and rule-based (no LLM): every phrase in the radiogram comes from a pattern the person
// actually said, or a quick-add they tapped, and they check it before sealing.
import { utf8 } from '../../../core/bytes.ts';
import { MAX_TEXT_BYTES, radiogramText } from '../../../core/relay/radiogram.ts';

export const QUICK_ADDS = ['NEED WATER', 'NEED MEDICINE', 'ALL FAMILY SAFE'] as const;
export const SAMPLE_WORDS =
  "Hey mum, it's me, we're fine. We're at the school gym with the dog. My phone's nearly dead, I'll call tomorrow.";

const WITH_RE = /\bwith (?:the |our |my )?(dog|cat|pets?|kids|children|baby|gran|grandma|grandad|neighbours?)\b/i;

/** Lower-case words: runs of letters and digits. */
function wordsOf(text: string): string[] {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Radiogram-style text from free words, using the shelter names on the signed P310 page. */
export function shorten(words: string, shelterNames: readonly string[], quick: readonly string[] = []): string {
  const parts: string[] = [];
  if (/\b(fine|ok|okay|safe|alright|all right)\b/i.test(words)) parts.push('ALL SAFE');
  // Plain word matching: shelter names come from page text, so no pattern is ever built from them.
  const spoken = new Set(wordsOf(words));
  const shelter = shelterNames.find((name) => wordsOf(name).some((w) => w.length > 2 && !['the', 'north', 'south', 'east', 'west'].includes(w) && spoken.has(w)));
  // The name comes from page text: radiogram style only, with abbreviation stops and apostrophes
  // dropped ("St. Mary's Hall" becomes ST MARYS HALL), and no place at all if nothing is left.
  const place = shelter ? radiogramText(shelter.replace(/['’.]/g, '')) : '';
  if (place) parts.push(`AT ${place}`);
  const company = WITH_RE.exec(words);
  if (company) parts.push(`WITH ${company[1]!.toUpperCase()}`);
  if (/\b(phone|battery)\b[^.]*\b(dead|dying|low|flat)\b/i.test(words)) parts.push('BATTERY LOW');
  const call = /\bcall\b[^.]*\b(tomorrow|tonight|later|soon)\b/i.exec(words);
  if (call) parts.push(`WILL CALL ${call[1]!.toUpperCase()}`);
  if (/\b(hurt|injured)\b/i.test(words)) parts.push('NEED MEDICAL HELP');
  for (const add of quick) if (!parts.includes(add)) parts.push(add);
  let text = parts.length > 0 ? parts.join(' X ') : radiogramText(words);
  while (utf8(text).length > MAX_TEXT_BYTES) text = text.split(' ').slice(0, -1).join(' ');
  return text;
}

/** About how long one sound frame of this size plays (measured: 137 B ≈ 9 s, including the chime). */
export function soundSeconds(bytes: number): number {
  return Math.round(1.75 + bytes * 0.053);
}
