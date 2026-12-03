// Sign the demo edition into public/pages/, plus the P300 telegram and the forged samples.
// Run: npm run sign:pages   (this is the "Sign edition" step: a person approves it by running it)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { toBase64Url } from '../src/core/bytes.ts';
import { packTelegram } from '../src/core/carriers/telegram.ts';
import { encodeSignedPage } from '../src/core/page/codec.ts';
import type { Page, PageHeader } from '../src/core/page/model.ts';
import { sealRows } from '../src/core/seal/family.ts';
import { generateIssuerKeys, importPrivateKey } from '../src/core/seal/keys.ts';
import { publish, signPage } from '../src/core/seal/sign.ts';
import { DEMO_FAMILY_KEY, DEMO_ISSUER, DEMO_ISSUER_KID, DEMO_ISSUER_PRIVATE_JWK } from '../src/demo/demo-keys.ts';
import { draftHash, readApprovals, readDrafts } from './lib/drafts.ts';
import { FORGED_DIR, PAGES_DIR } from './lib/paths.ts';
import { EDITION, EDITION_NUMBER, EDITION_TIME, FORGED_P300_ROWS, FORGED_TELEGRAM_TEXT, P300_TELEGRAM_TEXT } from './pages/edition.ts';

const issuerKey = await importPrivateKey(DEMO_ISSUER_PRIVATE_JWK);

function header(source: (typeof EDITION)[number]): PageHeader {
  const issued = EDITION_TIME + source.offsetMinutes * 60;
  return {
    page: source.page,
    title: source.title,
    area: source.area,
    event: source.event,
    issued,
    expires: issued + source.lifeMinutes * 60,
    issuer: DEMO_ISSUER,
    kid: DEMO_ISSUER_KID,
    lang: 'en',
    edition: EDITION_NUMBER,
    demo: true,
    fastext: source.fastext,
  };
}

mkdirSync(PAGES_DIR, { recursive: true });
mkdirSync(FORGED_DIR, { recursive: true });

const index: { page: number; title: string; event: string; file: string; bytes: number; sealed: boolean }[] = [];
for (const source of EDITION) {
  const h = header(source);
  const page: Page = source.sealed
    ? { header: h, body: { sealed: await sealRows(source.rows, DEMO_FAMILY_KEY, { page: source.page }) } }
    : { header: h, body: { rows: source.rows } };
  const result = await publish(page, issuerKey);
  if (!result.ok) {
    console.error(`P${source.page} refused:`, result.error);
    process.exit(1);
  }
  const file = `p${source.page}.json`;
  writeFileSync(join(PAGES_DIR, file), result.value.bytes);
  index.push({ page: source.page, title: source.title, event: source.event, file, bytes: result.value.bytes.length, sealed: !!source.sealed });
  console.log(`P${source.page}  ${String(result.value.bytes.length).padStart(4)} B  ${source.title}${source.sealed ? ' (sealed)' : ''}`);
}

const p300 = header(EDITION.find((s) => s.page === 300)!);
const telegram = await packTelegram(
  { page: 300, issued: p300.issued, expires: p300.expires, kid: DEMO_ISSUER_KID, event: 'FLW', area: 'RIVERSIDE', text: P300_TELEGRAM_TEXT, demo: true },
  issuerKey,
);
if (!telegram.ok) {
  console.error('P300 telegram refused:', telegram.error);
  process.exit(1);
}
writeFileSync(join(PAGES_DIR, 'p300.telegram.json'), JSON.stringify({ page: 300, telegram: toBase64Url(telegram.value), bytes: telegram.value.length }));

// Ghost Editor drafts (public/editor/drafts.json): signed only when a person approved this exact
// draft (scripts/bulletins/approvals.json holds its hash) and every blocking check passes.
const approvals = readApprovals();
/** A draft that is not signed this time must not leave an older signed copy behind. */
const withdraw = (n: number) => {
  if (EDITION.some((source) => source.page === n)) return;
  rmSync(join(PAGES_DIR, `p${n}.json`), { force: true });
  rmSync(join(PAGES_DIR, `p${n}.telegram.json`), { force: true });
};
for (const draft of readDrafts()) {
  const n = draft.page.header.page;
  const approval = approvals[String(n)];
  const label = `P${n} draft (${draft.source})`;
  if (!draft.signable) {
    const failed = draft.checks.filter((c) => c.blocking && !c.ok).map((c) => c.label);
    console.log(`${label}: blocked (${failed.join(', ')}) · not signed`);
    withdraw(n);
    continue;
  }
  if (!approval) {
    console.log(`${label}: waiting for a person to approve it · not signed`);
    withdraw(n);
    continue;
  }
  if (approval.hash !== draftHash(draft)) {
    console.log(`${label}: changed after ${approval.by} approved it · not signed until it is approved again`);
    withdraw(n);
    continue;
  }
  if (index.some((entry) => entry.page === n)) {
    console.error(`${label}: P${n} is already in the edition. Give the bulletin another page number.`);
    process.exit(1);
  }
  const result = await publish(draft.page, issuerKey);
  if (!result.ok) {
    console.error(`${label} refused:`, result.error);
    process.exit(1);
  }
  const file = `p${n}.json`;
  writeFileSync(join(PAGES_DIR, file), result.value.bytes);
  index.push({ page: n, title: draft.page.header.title, event: draft.page.header.event, file, bytes: result.value.bytes.length, sealed: false });
  const h = draft.page.header;
  const flash = await packTelegram({ page: n, issued: h.issued, expires: h.expires, kid: h.kid, event: h.event, area: h.area, text: draft.telegram.text, demo: h.demo }, issuerKey);
  if (flash.ok) writeFileSync(join(PAGES_DIR, `p${n}.telegram.json`), JSON.stringify({ page: n, telegram: toBase64Url(flash.value), bytes: flash.value.length }));
  console.log(`${label}: approved by ${approval.by} · signed, ${result.value.bytes.length} B, telegram ${flash.ok ? flash.value.length : '?'} B`);
}

writeFileSync(join(PAGES_DIR, 'index.json'), JSON.stringify({ edition: EDITION_NUMBER, issued: EDITION_TIME, issuer: DEMO_ISSUER, pages: index }, null, 2));
console.log(`P300 telegram ${telegram.value.length} B: ${P300_TELEGRAM_TEXT}`);

// Forged samples: the real issuer name and key id, but signed by a forger's throwaway key.
const forger = (await generateIssuerKeys()).privateKey;
const forgedHeader: PageHeader = { ...p300, issued: p300.issued + 29 * 60, edition: EDITION_NUMBER + 1, title: 'All clear' };
const forgedPage = await signPage({ header: forgedHeader, body: { rows: FORGED_P300_ROWS } }, forger);
writeFileSync(join(FORGED_DIR, 'p300.json'), encodeSignedPage(forgedPage));
const forgedTelegram = await packTelegram(
  { page: 300, issued: forgedHeader.issued, expires: forgedHeader.expires, kid: DEMO_ISSUER_KID, event: 'FLW', area: 'RIVERSIDE', text: FORGED_TELEGRAM_TEXT, demo: true },
  forger,
);
if (forgedTelegram.ok) {
  writeFileSync(join(FORGED_DIR, 'p300.telegram.json'), JSON.stringify({ page: 300, telegram: toBase64Url(forgedTelegram.value), bytes: forgedTelegram.value.length }));
}
console.log('Forged samples written to public/demo/forged/ (they must FAIL verification).');
