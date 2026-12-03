// Guard for the steering rule "core is pure": no DOM, no clock, no Math.random in src/core.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const CORE = join(import.meta.dirname, '..', 'src', 'core');

const FORBIDDEN: ReadonlyArray<[RegExp, string]> = [
  [/\b(document|window|navigator|localStorage|sessionStorage|indexedDB|HTMLElement)\b/, 'DOM global'],
  [/\bDate\.now\s*\(/, 'reads the clock (Date.now)'],
  [/\bnew Date\(\s*\)/, 'reads the clock (new Date())'],
  [/\bMath\.random\s*\(/, 'unseeded randomness (Math.random)'],
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('core purity', () => {
  it('src/core uses no DOM globals, never reads the clock and never calls Math.random', () => {
    const problems: string[] = [];
    for (const file of sourceFiles(CORE)) {
      const code = withoutComments(readFileSync(file, 'utf8'));
      for (const [pattern, label] of FORBIDDEN) {
        if (pattern.test(code)) problems.push(`${relative(CORE, file)}: ${label}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
