// Seal check over the whole edition: every page and telegram in public/pages/ must be genuine,
// every forged sample in public/demo/forged/ must be rejected, and the demo private key must
// not appear anywhere in dist/. Exits non-zero if anything fails.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkTelegram } from '../src/core/carriers/telegram.ts';
import { buildTrustStore } from '../src/core/seal/keys.ts';
import { receivePage } from '../src/core/seal/sign.ts';
import { DEMO_ISSUER_PRIVATE_JWK, DEMO_TRUST } from '../src/demo/demo-keys.ts';
import { pageFiles, telegramFiles } from './lib/edition-files.ts';
import { FORGED_DIR, ROOT } from './lib/paths.ts';

const store = await buildTrustStore(DEMO_TRUST);
let failures = 0;
const report = (good: boolean, message: string) => {
  if (!good) failures += 1;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${message}`);
};

for (const { file, bytes } of pageFiles()) {
  const received = await receivePage(bytes, store);
  report(received.kind === 'genuine', `${file}: ${received.kind}${received.kind === 'forged' ? ` (${received.reason})` : ''}`);
}
for (const { file, bytes } of telegramFiles()) {
  const verdict = bytes ? await checkTelegram(bytes, store) : { status: 'invalid' as const };
  report(verdict.status === 'genuine', `${file}: ${verdict.status}`);
}
for (const { file, bytes } of pageFiles(FORGED_DIR)) {
  const received = await receivePage(bytes, store);
  report(received.kind === 'forged', `forged sample ${file}: ${received.kind} (expected forged)`);
}
for (const { file, bytes } of telegramFiles(FORGED_DIR)) {
  const verdict = bytes ? await checkTelegram(bytes, store) : { status: 'invalid' as const };
  report(verdict.status === 'forged', `forged sample ${file}: ${verdict.status} (expected forged)`);
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const dist = join(ROOT, 'dist');
if (existsSync(dist) && DEMO_ISSUER_PRIVATE_JWK.d) {
  const leaked = filesUnder(dist).filter((file) => readFileSync(file, 'latin1').includes(DEMO_ISSUER_PRIVATE_JWK.d!));
  report(leaked.length === 0, leaked.length === 0 ? 'dist/ does not contain the demo private key' : `demo private key found in ${leaked.join(', ')}`);
}

console.log(failures === 0 ? 'Seal check: everything verified as expected.' : `Seal check: ${failures} problem(s).`);
process.exitCode = failures === 0 ? 0 : 1;
