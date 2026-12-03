// Shared paths for the build-time scripts (run with `node --experimental-strip-types`).
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PAGES_DIR = join(ROOT, 'public', 'pages');
export const PAGE_SOURCES_DIR = join(ROOT, 'scripts', 'pages');
export const FORGED_DIR = join(ROOT, 'public', 'demo', 'forged');
/** Ghost Editor input (bulletin text files) and the approvals a person has given. */
export const BULLETINS_DIR = join(ROOT, 'scripts', 'bulletins');
/** Ghost Editor output for The Station: public/editor/drafts.json. Drafts are never signed here. */
export const EDITOR_DIR = join(ROOT, 'public', 'editor');
