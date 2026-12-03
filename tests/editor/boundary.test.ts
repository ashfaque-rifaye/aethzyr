// Guard for the steering rule "src/core/editor runs only at build time": the browser code in
// src/ui must never import it, so prompts, rules and keys stay out of the bundle. The Station
// reads the editor's output from public/editor/drafts.json instead.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const UI = join(import.meta.dirname, '..', '..', 'src', 'ui');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('editor boundary', () => {
  it('no file under src/ui imports src/core/editor', () => {
    const offenders = sourceFiles(UI).filter((file) => /from\s+['"][^'"]*core\/editor\//.test(readFileSync(file, 'utf8')));
    expect(offenders.map((file) => relative(UI, file))).toEqual([]);
  });
});
