// Read the signed edition files from public/pages/.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromBase64Url } from '../../src/core/bytes.ts';
import { PAGES_DIR } from './paths.ts';

export function pageFiles(dir = PAGES_DIR): { file: string; bytes: Uint8Array }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^p\d{3}\.json$/.test(name))
    .sort()
    .map((file) => ({ file, bytes: new Uint8Array(readFileSync(join(dir, file))) }));
}

export function telegramFiles(dir = PAGES_DIR): { file: string; bytes: Uint8Array | null }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^p\d{3}\.telegram\.json$/.test(name))
    .sort()
    .map((file) => {
      const json = JSON.parse(readFileSync(join(dir, file), 'utf8')) as { telegram?: string };
      return { file, bytes: json.telegram ? fromBase64Url(json.telegram) : null };
    });
}
