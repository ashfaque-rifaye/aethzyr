// Loads the signed demo edition from public/pages/ and runs the seal check on every page.
import { fromBase64Url } from '../../core/bytes.ts';
import { buildTrustStore } from '../../core/seal/keys.ts';
import type { TrustStore } from '../../core/seal/keys.ts';
import { receivePage } from '../../core/seal/sign.ts';
import type { Received } from '../../core/seal/sign.ts';
import { DEMO_ISSUER_KEY_WORDS, DEMO_TRUST } from '../../demo/demo-keys.ts';

const BASE = import.meta.env.BASE_URL;

export interface EditionEntry {
  readonly number: number;
  readonly title: string;
  readonly bytes: number;
  readonly received: Received;
}

export interface Edition {
  readonly issued: number;
  readonly pages: ReadonlyMap<number, EditionEntry>;
  readonly telegram: Uint8Array | null;
  readonly forgedTelegram: Uint8Array | null;
  readonly forgedPage: Received | null;
  readonly store: TrustStore;
  readonly keyWords: readonly string[];
}

interface IndexFile {
  issued: number;
  pages: { page: number; title: string; file: string }[];
}

async function fetchBytes(path: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(`${BASE}${path}`);
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

async function fetchTelegram(path: string): Promise<Uint8Array | null> {
  const bytes = await fetchBytes(path);
  if (!bytes) return null;
  try {
    const json = JSON.parse(new TextDecoder().decode(bytes)) as { telegram?: string };
    return json.telegram ? fromBase64Url(json.telegram) : null;
  } catch {
    return null;
  }
}

async function load(): Promise<Edition> {
  const store = await buildTrustStore(DEMO_TRUST);
  const indexBytes = await fetchBytes('pages/index.json');
  const index: IndexFile = indexBytes ? (JSON.parse(new TextDecoder().decode(indexBytes)) as IndexFile) : { issued: 0, pages: [] };
  const pages = new Map<number, EditionEntry>();
  await Promise.all(
    index.pages.map(async (entry) => {
      const bytes = await fetchBytes(`pages/${entry.file}`);
      const received: Received = bytes ? await receivePage(bytes, store) : { kind: 'invalid', reason: 'missing file' };
      pages.set(entry.page, { number: entry.page, title: entry.title, bytes: bytes?.length ?? 0, received });
    }),
  );
  const forgedBytes = await fetchBytes('demo/forged/p300.json');
  return {
    issued: index.issued,
    pages,
    telegram: await fetchTelegram('pages/p300.telegram.json'),
    forgedTelegram: await fetchTelegram('demo/forged/p300.telegram.json'),
    forgedPage: forgedBytes ? await receivePage(forgedBytes, store) : null,
    store,
    keyWords: DEMO_ISSUER_KEY_WORDS,
  };
}

let loading: Promise<Edition> | null = null;

export function loadEdition(): Promise<Edition> {
  loading ??= load();
  return loading;
}
