#!/usr/bin/env node
// Helper for the Ghost Signal agent hooks in .kiro/hooks/.
// Usage: node scripts/hooks/hook.mjs <related-tests | page-budget | reminder | design-match | sign-edition>
//
// Kiro passes each hook its session context as JSON on stdin. The field names depend on the
// trigger, so this script searches the whole payload for what it needs (saved file paths, the
// tool's URL, the prompt text) instead of relying on a single key.
// Every command-hook firing is appended to docs/hook-log.md for the "how Kiro was used" write-up.
// Plain JavaScript with no dependencies, so the hooks work before `npm install` has run.

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Kiro may start hooks from "d:\..." while Vite's module graph uses "D:\...". Vitest's
// `related` lookup is case-sensitive, so normalise the drive letter to upper case.
const RAW_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROOT = /^[a-z]:/.test(RAW_ROOT) ? RAW_ROOT[0].toUpperCase() + RAW_ROOT.slice(1) : RAW_ROOT;
const LOG_FILE = join(ROOT, 'docs', 'hook-log.md');
const DESIGNS_DIR = join(ROOT, 'designs', 'retro-os');
const TS_FLAGS = ['--experimental-strip-types', '--disable-warning=ExperimentalWarning'];

const REMINDER =
  'Ghost Signal reminder: the page is the packet. Every page is 40×24 and at most 2 KB, ' +
  'and a telegram is at most 140 bytes. Real alerts open in Clear Channel mode. ' +
  'Never generate EAS, SAME or WEA alert tones.';

function readStdin() {
  if (process.stdin.isTTY) return '';
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Every string value anywhere in the payload, or the raw text if it wasn't JSON. */
function allStrings(payload, raw) {
  if (payload === null) return raw ? [raw] : [];
  const out = [];
  const walk = (value) => {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(payload);
  return out;
}

/** Repo-relative path with forward slashes, or null if the text isn't a file path inside the repo. */
function toRepoPath(text) {
  let candidate = text.trim();
  if (!/\.[a-z0-9]+$/i.test(candidate)) return null;
  if (candidate.startsWith('file:')) {
    try {
      candidate = fileURLToPath(candidate);
    } catch {
      return null;
    }
  }
  if (!/[\\/]/.test(candidate)) return null;
  const rel = relative(ROOT, resolve(ROOT, candidate));
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  return rel.split(sep).join('/');
}

function filesUnder(strings, prefixes) {
  const found = new Set();
  for (const text of strings) {
    const rel = toRepoPath(text);
    if (rel && prefixes.some((prefix) => rel.startsWith(prefix))) found.add(rel);
  }
  return [...found];
}

function log(hook, target, result) {
  try {
    mkdirSync(dirname(LOG_FILE), { recursive: true });
    if (!existsSync(LOG_FILE)) {
      writeFileSync(
        LOG_FILE,
        '# Hook log\n\n' +
          'One row per command-hook firing, written by `scripts/hooks/hook.mjs`. ' +
          'Hooks 3 and 5 are prompt hooks: they add text to the agent context and do not write here.\n\n' +
          '| Time (UTC) | Hook | Target | Result |\n|---|---|---|---|\n',
      );
    }
    const cell = (value) =>
      String(value).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim().slice(0, 200);
    appendFileSync(
      LOG_FILE,
      `| ${new Date().toISOString()} | ${cell(hook)} | ${cell(target)} | ${cell(result)} |\n`,
    );
  } catch {
    // Logging must never break the hook itself.
  }
}

function runNode(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 170_000,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '').trim();
  return { status: result.status ?? 1, output };
}

function summaryLine(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.find((line) => /^Tests\s/.test(line)) ?? lines.at(-1) ?? 'no output';
}

// Hook 1: a file under src/core/ was saved, so run the tests that import it.
function relatedTests(strings) {
  const files = filesUnder(strings, ['src/core/']);
  const vitest = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
  if (files.length === 0) {
    log('1 related-tests', '(no src/core file in event)', 'skipped');
    return 0;
  }
  if (!existsSync(vitest)) {
    log('1 related-tests', files.join(', '), 'skipped: vitest not installed yet');
    return 0;
  }
  const { status, output } = runNode([vitest, 'related', '--run', '--passWithNoTests', ...files]);
  console.log(output);
  log('1 related-tests', files.join(', '), `${status === 0 ? 'pass' : 'FAIL'} · ${summaryLine(output)}`);
  return status;
}

// Hook 2: a page or the page model was saved, so check every page against the budgets.
function pageBudget(strings) {
  const files = filesUnder(strings, ['public/pages/', 'src/core/page/']);
  const target = files.join(', ') || '(page files)';
  const script = join(ROOT, 'scripts', 'check-pages.ts');
  if (!existsSync(script)) {
    log('2 page-budget', target, 'skipped: scripts/check-pages.ts not built yet');
    return 0;
  }
  const { status, output } = runNode([...TS_FLAGS, script]);
  console.log(output);
  log('2 page-budget', target, `${status === 0 ? 'pass' : 'FAIL'} · ${summaryLine(output)}`);
  return status;
}

// Hook 4: before every prompt, remind the agent of the product's core constraints.
function reminder() {
  console.log(REMINDER);
  log('4 reminder', 'prompt submitted', 'reminder added to context');
  return 0;
}

// Hook 6: before a Chrome DevTools MCP call, point the agent at the matching reference design.
function designMatch(strings) {
  let design = null;
  for (const text of strings) {
    const match = text.match(/[?&]screen=([A-Za-z0-9]+)/) ?? text.match(/([A-Za-z0-9]+)\.dc\.html/);
    if (match && existsSync(join(DESIGNS_DIR, `${match[1]}.dc.html`))) {
      design = match[1];
      break;
    }
  }
  if (design) {
    console.log(
      `Reference design for this screen: designs/retro-os/${design}.dc.html. ` +
        'Screenshot it at the same viewport size and list every difference from the built screen in docs/kiro-log.md.',
    );
    log('6 design-match', design, 'matched design');
  } else {
    console.log(
      'Reference designs are in designs/retro-os/ (index: designs/README.md). ' +
        'Deep links use /?screen=<design name>. Load the matching design before comparing screenshots.',
    );
    log('6 design-match', '(no screen in tool input)', 'sent design index');
  }
  return 0;
}

// Hook 7: the person types "sign edition" to approve the edition. Draft, sign, then verify.
function signEdition(strings) {
  if (!strings.some((text) => /^\s*sign edition\b/i.test(text))) return 0;
  const steps = [
    ['Ghost Editor', 'ghost-editor.ts'],
    ['Signer', 'sign-pages.ts'],
    ['Verifier', 'verify-pages.ts'],
  ];
  const report = [];
  let ran = 0;
  let failed = false;
  for (const [label, file] of steps) {
    const script = join(ROOT, 'scripts', file);
    if (!existsSync(script)) {
      report.push(`${label}: skipped (scripts/${file} is not built yet)`);
      continue;
    }
    ran += 1;
    const { status, output } = runNode([...TS_FLAGS, script]);
    report.push(`${label}: ${status === 0 ? 'ok' : `FAILED (exit ${status})`}\n${output}`);
    if (status !== 0) {
      failed = true;
      break;
    }
  }
  console.log(`Sign edition: approval received from the person at the keyboard.\n\n${report.join('\n\n')}`);
  const result = ran === 0 ? 'skipped: scripts not built yet' : failed ? 'FAILED' : 'edition signed and verified';
  log('7 sign-edition', 'public/pages', result);
  return 0;
}

const handlers = {
  'related-tests': relatedTests,
  'page-budget': pageBudget,
  reminder,
  'design-match': designMatch,
  'sign-edition': signEdition,
};

const command = process.argv[2];
const handler = handlers[command];
if (!handler) {
  console.error(`Unknown hook command "${command}". Expected one of: ${Object.keys(handlers).join(', ')}`);
  process.exitCode = 1;
} else {
  const raw = readStdin();
  process.exitCode = handler(allStrings(parseJson(raw), raw));
}
