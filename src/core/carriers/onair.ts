// Read on air: a speaking script for a page. Codes are spelled in the ICAO phonetic alphabet
// and repeated once ("I say again").
import { visibleText } from '../page/model.ts';
import type { Page } from '../page/model.ts';

const ICAO: Readonly<Record<string, string>> = {
  A: 'ALFA', B: 'BRAVO', C: 'CHARLIE', D: 'DELTA', E: 'ECHO', F: 'FOXTROT', G: 'GOLF', H: 'HOTEL',
  I: 'INDIA', J: 'JULIETT', K: 'KILO', L: 'LIMA', M: 'MIKE', N: 'NOVEMBER', O: 'OSCAR', P: 'PAPA',
  Q: 'QUEBEC', R: 'ROMEO', S: 'SIERRA', T: 'TANGO', U: 'UNIFORM', V: 'VICTOR', W: 'WHISKEY', X: 'XRAY',
  Y: 'YANKEE', Z: 'ZULU', '0': 'ZERO', '1': 'ONE', '2': 'TWO', '3': 'THREE', '4': 'FOUR', '5': 'FIVE',
  '6': 'SIX', '7': 'SEVEN', '8': 'EIGHT', '9': 'NINER', '-': 'DASH',
};

/** A code is 3–8 letters, digits or dashes containing at least one digit, like P310 or B-12. */
export const CODE_RE = /\b(?=[A-Z0-9-]*[0-9])[A-Z0-9-]{3,8}\b/g;

export function spell(code: string): string {
  return [...code.toUpperCase()].map((ch) => ICAO[ch] ?? ch).join(' ');
}

export function codesIn(text: string): string[] {
  return text.toUpperCase().match(CODE_RE) ?? [];
}

export function toScript(page: Page): string[] {
  const h = page.header;
  const lines = [`THIS IS GHOST SIGNAL, PAGE ${spell(String(h.page))}, FROM ${spell(h.issuer)}.`];
  if (h.demo) lines.push('DEMO. FICTION. NOT A REAL ALERT.');
  if (!('rows' in page.body)) {
    lines.push('THIS PAGE IS SEALED FOR ONE FAMILY. IT CANNOT BE READ ON AIR.');
    return lines;
  }
  for (const row of page.body.rows) {
    const text = (visibleText(row) ?? '').replace(/\s+/g, ' ').trim();
    if (!text || /^[^A-Za-z0-9]+$/.test(text)) continue;
    lines.push(text);
    for (const code of codesIn(text)) {
      lines.push(`I SPELL: ${spell(code)}. I SAY AGAIN: ${spell(code)}.`);
    }
  }
  lines.push(`END OF PAGE ${spell(String(h.page))}.`);
  return lines;
}
