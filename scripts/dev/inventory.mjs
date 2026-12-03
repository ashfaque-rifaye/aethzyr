// Inventory for docs/kiro-usage.md: every test with its numRuns (read from the source), and hook
// firings per hook (read from docs/hook-log.md). Run: node scripts/dev/inventory.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.test\.tsx?$/.test(name)) files.push(path);
  }
};
walk(join(ROOT, 'tests'));
walk(join(ROOT, 'src'));

let total = 0;
for (const file of files.sort()) {
  const source = readFileSync(file, 'utf8');
  const starts = [...source.matchAll(/\bit\(\s*'((?:[^'\\]|\\.)*)'/g)];
  console.log(`\n${relative(ROOT, file).split(sep).join('/')}`);
  starts.forEach((match, i) => {
    const body = source.slice(match.index, starts[i + 1]?.index ?? source.length);
    const runs = [...body.matchAll(/numRuns:\s*(\d+)/g)].map((m) => m[1]);
    total += 1;
    console.log(`  - ${match[1]}${runs.length ? ` · numRuns ${runs.join(' + ')}` : ''}`);
  });
}
console.log(`\n${total} tests in ${files.length} files`);

const log = readFileSync(join(ROOT, 'docs', 'hook-log.md'), 'utf8').split('\n').filter((line) => line.startsWith('| 20'));
const byHook = new Map();
for (const line of log) {
  const [, time, hook, , result] = line.split('|').map((cell) => cell.trim());
  const entry = byHook.get(hook) ?? { count: 0, first: time, last: time, fails: 0 };
  entry.count += 1;
  entry.last = time;
  if (/FAIL/.test(result)) entry.fails += 1;
  byHook.set(hook, entry);
}
console.log('\nhook firings (docs/hook-log.md):');
for (const [hook, e] of [...byHook].sort()) console.log(`  ${hook}: ${e.count} (FAIL ${e.fails}) · ${e.first} → ${e.last}`);
