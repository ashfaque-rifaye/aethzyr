#!/usr/bin/env node
// Build gate: is a spec ready to build?
// Ready = the toolchain setup is committed AND the spec's refinement has finished.
// A spec's refinement has finished when its review gate says APPROVED, when the next spec in the
// refinement order has started (the review loop moved on), or when the spec has been committed.
//
// Two modes:
// - Workflow watch handler: no CLI arguments; reads {"cursor", "config": {"spec": "<folder>"}} on stdin
//   and prints {"outcome": "idle" | "terminal-state", "cursor", "payload"}.
// - CLI: node scripts/workflow/wait-for-spec.mjs <spec folder> [--block] [--max-minutes N]
//   Prints the status as JSON. Exit 0 when ready, 1 when not. With --block it re-checks every
//   60 seconds until ready (exit 0) or until the time limit passes (exit 2; default 25 minutes).

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORDER = [
  '01-page-format',
  '03-relay-protocol',
  '02-carriers',
  '04-haunted-city',
  '06-retro-os-shell',
  '05-editor-and-operator',
];

function git(args) {
  try {
    execFileSync('git', args, { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function setupCommitted() {
  return (
    git(['cat-file', '-e', 'HEAD:package.json']) &&
    git(['cat-file', '-e', 'HEAD:docs/kiro-log.md']) &&
    existsSync(join(ROOT, 'node_modules', 'vitest'))
  );
}

function gateApproved(spec) {
  const dir = join(ROOT, '.cache', 'gates');
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((name) => {
    if (!name.includes(spec) || !name.endsWith('.json')) return false;
    try {
      return /"verdict"\s*:\s*"APPROVED"/i.test(readFileSync(join(dir, name), 'utf8'));
    } catch {
      return false;
    }
  });
}

function refinementDone(spec) {
  const index = ORDER.indexOf(spec);
  const docs = ['requirements.md', 'design.md', 'tasks.md'].map((file) => join(ROOT, '.kiro', 'specs', spec, file));
  if (!docs.every((file) => existsSync(file))) return false;
  if (gateApproved(spec)) return true;
  const next = ORDER[index + 1];
  if (next && existsSync(join(ROOT, '.kiro', 'specs', next, 'requirements.md'))) return true;
  return git(['cat-file', '-e', `HEAD:.kiro/specs/${spec}/tasks.md`]);
}

function status(spec) {
  if (!ORDER.includes(spec)) {
    return { spec, error: `Unknown spec "${spec}". Expected one of: ${ORDER.join(', ')}`, ready: false };
  }
  const setup = setupCommitted();
  const refined = refinementDone(spec);
  return { spec, setupCommitted: setup, refinementDone: refined, ready: setup && refined };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function main() {
  const [spec, ...flags] = process.argv.slice(2);

  if (!spec) {
    // Watch-handler mode.
    let input = {};
    try {
      input = JSON.parse(readFileSync(0, 'utf8') || '{}');
    } catch {
      input = {};
    }
    const result = status(input?.config?.spec ?? '');
    process.stdout.write(
      JSON.stringify({
        outcome: result.ready ? 'terminal-state' : 'idle',
        cursor: JSON.stringify(result),
        payload: result,
      }),
    );
    return 0;
  }

  const block = flags.includes('--block');
  const limitIndex = flags.indexOf('--max-minutes');
  const maxMinutes = limitIndex >= 0 ? Number(flags[limitIndex + 1]) || 25 : 25;
  const deadline = Date.now() + maxMinutes * 60_000;

  let result = status(spec);
  console.log(JSON.stringify(result));
  if (result.error) return 1;
  if (!block) return result.ready ? 0 : 1;

  while (!result.ready) {
    if (Date.now() > deadline) return 2;
    await sleep(60_000);
    result = status(spec);
    console.log(JSON.stringify({ at: new Date().toISOString(), ...result }));
  }
  return 0;
}

process.exitCode = await main();
