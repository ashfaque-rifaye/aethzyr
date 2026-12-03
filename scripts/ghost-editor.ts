// Ghost Editor (spec 05): turns bulletins into draft pages and telegrams, offline, with no API key.
// Every fact keeps the IDs of the sentences it came from, and a fact with no source blocks signing.
// Nothing is signed here: a person approves a draft, then scripts/sign-pages.ts signs it.
//
//   npm run editor                                   draft every bulletin in scripts/bulletins/
//   npm run editor -- scripts/bulletins/<file>.txt   draft one bulletin
//   npm run editor -- --approve LANTERN-3 301        a person approves the draft for P301
//
// Writes public/editor/drafts.json for The Station screen. Approvals are kept in
// scripts/bulletins/approvals.json, each tied to a hash of the draft it approved.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { draftMeta, parseBulletin } from '../src/core/editor/bulletin.ts';
import { draftFromBulletin } from '../src/core/editor/draft.ts';
import { visibleText } from '../src/core/page/model.ts';
import { DEMO_ISSUER, DEMO_ISSUER_KID } from '../src/demo/demo-keys.ts';
import { APPROVALS_FILE, CALLSIGN, DRAFTS_FILE, draftHash, readApprovals } from './lib/drafts.ts';
import type { DraftRecord } from './lib/drafts.ts';
import { BULLETINS_DIR, EDITOR_DIR, ROOT } from './lib/paths.ts';

const args = process.argv.slice(2);
const approveAt = args.indexOf('--approve');
const approve = approveAt >= 0 ? { by: args[approveAt + 1] ?? '', page: Number(args[approveAt + 2]) } : null;
const files = args.filter((arg, i) => !arg.startsWith('--') && (approveAt < 0 || (i !== approveAt + 1 && i !== approveAt + 2)));
const sources = files.length > 0 ? files.map((file) => join(ROOT, file)) : readdirSync(BULLETINS_DIR).filter((name) => name.endsWith('.txt')).sort().map((name) => join(BULLETINS_DIR, name));

const approvals = readApprovals();
const drafts: DraftRecord[] = [];
let inputErrors = 0;

for (const path of sources) {
  const source = relative(ROOT, path).replace(/\\/g, '/');
  const file = parseBulletin(readFileSync(path, 'utf8'));
  const meta = draftMeta(file.meta, { kid: DEMO_ISSUER_KID, issuer: DEMO_ISSUER, demo: true });
  if (!meta.ok) {
    inputErrors += 1;
    console.error(`${source}: ${meta.error.join('; ')}`);
    continue;
  }
  const draft = draftFromBulletin(file.body, meta.value, file.suggestions, file.meta.headline);
  const hash = draftHash(draft);
  const approval = approvals[String(meta.value.page)];
  drafts.push({ ...draft, source, hash, approval: approval && approval.hash === hash ? approval : null });
}

if (approve) {
  const draft = drafts.find((d) => d.page.header.page === approve.page);
  if (!CALLSIGN.test(approve.by)) {
    console.error('--approve needs an anonymous callsign such as LANTERN-3 (never a real name), then a page number.');
    process.exit(1);
  }
  if (!draft) {
    console.error(`No draft for P${approve.page}.`);
    process.exit(1);
  }
  const failed = draft.checks.filter((c) => c.blocking && !c.ok);
  if (failed.length > 0) {
    console.error(`P${approve.page} cannot be approved: ${failed.map((c) => `${c.label}: ${c.detail}`).join('; ')}`);
    process.exit(1);
  }
  const approval = { by: approve.by, at: new Date().toISOString(), hash: draft.hash };
  writeFileSync(APPROVALS_FILE, `${JSON.stringify({ ...approvals, [String(approve.page)]: approval }, null, 2)}\n`);
  drafts[drafts.indexOf(draft)] = { ...draft, approval };
  console.log(`P${approve.page} approved by ${approve.by}. It will be signed the next time the edition is signed (npm run sign:pages).`);
}

mkdirSync(EDITOR_DIR, { recursive: true });
writeFileSync(DRAFTS_FILE, `${JSON.stringify({ generatedBy: 'scripts/ghost-editor.ts', drafts }, null, 2)}\n`);

for (const d of drafts) {
  const h = d.page.header;
  console.log(`\nGhost Editor · ${d.source} → P${h.page} ${h.title} (${d.headline})`);
  for (const s of d.sentences) console.log(`  ${s.id.padEnd(4)}${s.text}`);
  for (const f of d.facts) console.log(`  ${f.id.padEnd(4)}${f.field.padEnd(9)} ← ${f.sourceIds.join(', ').padEnd(6)} ${f.text}`);
  for (const r of d.rejected) console.log(`  ✗   ${r.fact.field.padEnd(9)} ← ${(r.fact.sourceIds.join(', ') || 'none').padEnd(6)} ${r.fact.text} · REJECTED: ${r.reason}`);
  for (const row of 'rows' in d.page.body ? d.page.body.rows : []) console.log(`  │${(visibleText(row) ?? row).padEnd(40)}│`);
  console.log(`  Telegram (${d.telegram.bytes} B): ${d.telegram.text}`);
  for (const c of d.checks) console.log(`  ${c.ok ? '✓' : c.blocking ? '✗' : '·'} ${c.label}: ${c.detail}`);
  console.log(`  Status: ${d.approval ? `approved by ${d.approval.by}, ready to sign` : d.signable ? 'ready for a person to approve (npm run editor -- --approve <CALLSIGN> ' + h.page + ')' : 'BLOCKED: fix the failed checks before anyone can approve it'}`);
}
console.log(`\nWrote ${relative(ROOT, DRAFTS_FILE).replace(/\\/g, '/')} (${drafts.length} draft${drafts.length === 1 ? '' : 's'}). Nothing was signed.`);
process.exitCode = inputErrors > 0 ? 1 : 0;
