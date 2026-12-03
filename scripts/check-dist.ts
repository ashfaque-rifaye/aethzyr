// Static-site check for dist/ (run after `npm run build`): the service worker precaches every file
// the app needs offline, every precached file exists, CSS font URLs resolve, and the first load
// stays near the 2G budget in tech.md. Exits non-zero if anything fails.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from './lib/paths.ts';

const DIST = join(ROOT, 'dist');
const FIRST_LOAD_BUDGET = 150 * 1024;
let failures = 0;
const report = (good: boolean, message: string) => {
  if (!good) failures += 1;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${message}`);
};

if (!existsSync(join(DIST, 'sw.js'))) {
  report(false, 'dist/sw.js is missing: run npm run build first');
  process.exit(1);
}

const sw = readFileSync(join(DIST, 'sw.js'), 'utf8');
const files = JSON.parse(/const FILES = (\[.*\]);/.exec(sw)?.[1] ?? '[]') as string[];
const version = /const VERSION = "(\w+)"/.exec(sw)?.[1] ?? '?';
const missing = files.filter((f) => f !== './' && !existsSync(join(DIST, f)));
report(missing.length === 0, `sw.js ${version}: ${files.length} precached files, missing: ${missing.join(', ') || 'none'}`);

const assets = readdirSync(join(DIST, 'assets'));
for (const asset of assets) report(files.includes(`assets/${asset}`), `precached assets/${asset}`);
report(files.some((f) => /^assets\/ggwave-.*\.js$/.test(f)), 'the lazy ggwave sound modem is precached');
for (const page of readdirSync(join(ROOT, 'public', 'pages'))) report(files.includes(`pages/${page}`), `precached pages/${page}`);

for (const css of assets.filter((a) => a.endsWith('.css'))) {
  const text = readFileSync(join(DIST, 'assets', css), 'utf8');
  for (const [, url] of text.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
    const target = url!.startsWith('/') ? join(DIST, url!) : normalize(join(dirname(join(DIST, 'assets', css)), url!));
    report(existsSync(target), `font ${url} resolves`);
  }
}

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const entry = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]!);
const firstLoad = entry.reduce((sum, file) => sum + gzipSync(readFileSync(join(DIST, file))).length, 0);
const size = (n: number) => `${(n / 1024).toFixed(1)} KB`;
console.log(`info first load (index.html entry JS + CSS, gzip): ${size(firstLoad)} · budget ${size(FIRST_LOAD_BUDGET)} · ggwave loads after first paint`);
report(firstLoad <= FIRST_LOAD_BUDGET, `first load within the tech.md budget`);
const total = files.filter((f) => f !== './').reduce((sum, f) => sum + statSync(join(DIST, f)).size, 0);
console.log(`info offline cache size: ${size(total)}`);

console.log(failures === 0 ? 'dist check: ready to deploy as a static site.' : `dist check: ${failures} problem(s).`);
process.exitCode = failures === 0 ? 0 : 1;
