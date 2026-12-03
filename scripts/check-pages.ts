// Page budget check (agent hook 2): every page in public/pages/ is canonical, valid, at most
// 2,048 bytes and renders to exactly 40×24 with the DEMO label; every telegram is at most 140 bytes.
// Exits non-zero if anything fails.
import { parseTelegram, TELEGRAM_MAX_BYTES } from '../src/core/carriers/telegram.ts';
import { decodeSignedPage } from '../src/core/page/codec.ts';
import { cellsText, COLS, DEMO_LABEL, MAX_PAGE_BYTES, ROWS, validatePage } from '../src/core/page/model.ts';
import { render } from '../src/core/page/render.ts';
import { pageFiles, telegramFiles } from './lib/edition-files.ts';

let failures = 0;
const fail = (message: string) => {
  failures += 1;
  console.log(`FAIL ${message}`);
};

const pages = pageFiles();
if (pages.length === 0) fail('no pages found in public/pages/');

for (const { file, bytes } of pages) {
  const decoded = decodeSignedPage(bytes);
  if (!decoded.ok) {
    fail(`${file}: ${decoded.error}`);
    continue;
  }
  const page = decoded.value.page;
  const errors = validatePage(page);
  errors.forEach((e) => fail(`${file}: ${e}`));
  const grid = render(page);
  const shape = grid.length === ROWS && grid.every((row) => row.length === COLS);
  if (!shape) fail(`${file}: grid is not ${COLS}×${ROWS}`);
  if (page.header.demo && !grid.some((row) => cellsText(row).includes(DEMO_LABEL))) fail(`${file}: DEMO label missing`);
  if (bytes.length > MAX_PAGE_BYTES) fail(`${file}: ${bytes.length} B is over ${MAX_PAGE_BYTES} B`);
  if (errors.length === 0 && shape) console.log(`ok   ${file.padEnd(10)} ${String(bytes.length).padStart(4)} B  ${COLS}×${ROWS}  ${page.header.title}`);
}

for (const { file, bytes } of telegramFiles()) {
  if (!bytes) {
    fail(`${file}: telegram is not base64url`);
    continue;
  }
  const parsed = parseTelegram(bytes);
  if (!parsed.ok) fail(`${file}: ${parsed.error}`);
  else if (bytes.length > TELEGRAM_MAX_BYTES) fail(`${file}: ${bytes.length} B is over ${TELEGRAM_MAX_BYTES} B`);
  else console.log(`ok   ${file.padEnd(20)} ${String(bytes.length).padStart(4)} B  "${parsed.value.telegram.text}"`);
}

console.log(failures === 0 ? `Page budget: all ${pages.length} pages pass.` : `Page budget: ${failures} problem(s).`);
process.exitCode = failures === 0 ? 0 : 1;
