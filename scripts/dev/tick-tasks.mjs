// Tick finished tasks in a spec's tasks.md, so the Kiro Specs panel shows real progress.
// Usage: node scripts/dev/tick-tasks.mjs <spec folder> <task number>...
//   e.g. node scripts/dev/tick-tasks.mjs 01-page-format 1 2 3
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [spec, ...numbers] = process.argv.slice(2);
if (!spec || numbers.length === 0) {
  console.error('Usage: node scripts/dev/tick-tasks.mjs <spec folder> <task number>...');
  process.exit(1);
}
const file = join(ROOT, '.kiro', 'specs', spec, 'tasks.md');
const lines = readFileSync(file, 'utf8').split('\n');
const ticked = [];
for (const n of numbers) {
  const index = lines.findIndex((line) => new RegExp(`^(\\s*- )\\[[ xX]\\]( ${n}\\. )`).test(line));
  if (index < 0) {
    console.error(`${spec}: task ${n} not found`);
    process.exitCode = 1;
    continue;
  }
  lines[index] = lines[index].replace(/^(\s*- )\[[ xX]\]/, '$1[x]');
  ticked.push(n);
}
writeFileSync(file, lines.join('\n'));
const done = lines.filter((line) => /^\s*- \[x\]/i.test(line)).length;
const total = lines.filter((line) => /^\s*- \[[ xX]\]/.test(line)).length;
console.log(`${spec}: ticked ${ticked.join(', ') || 'none'} · ${done}/${total} done`);
