// Shared paths for the build-time scripts (run with `node --experimental-strip-types`).
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PAGES_DIR = join(ROOT, 'public', 'pages');
export const PAGE_SOURCES_DIR = join(ROOT, 'scripts', 'pages');
export const FORGED_DIR = join(ROOT, 'public', 'demo', 'forged');
