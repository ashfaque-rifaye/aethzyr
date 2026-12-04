// The pages this device holds. It loads the signed demo edition from public/pages/, adds every
// page stored in IndexedDB (pages that came by QR, sound or a swap), and runs the seal check on
// all of them, every time. Apps subscribe to it, so a page that arrives later shows up in the
// Receiver, the Operator and the Mailbag at once, and it is still there after a reload with no
// network. Only genuine pages are ever kept.
import { fromBase64Url } from '../../core/bytes.ts';
import { EMPTY_MAILBAG, MAX_HOPS, MAX_VIA, evict, mergeAll, pageKey } from '../../core/relay/mailbag.ts';
import type { Envelope } from '../../core/relay/mailbag.ts';
import { buildTrustStore } from '../../core/seal/keys.ts';
import type { TrustStore } from '../../core/seal/keys.ts';
import { receivePage } from '../../core/seal/sign.ts';
import type { Received } from '../../core/seal/sign.ts';
import type { PageHeader } from '../../core/page/model.ts';
import { DEMO_ISSUER_KEY_WORDS, DEMO_TRUST } from '../../demo/demo-keys.ts';
import { tapeNow } from '../clock.ts';
import { clearStored, deleteStored, readStored, writeStored } from './store.ts';
import type { Carrier, StoredPage } from './store.ts';

const BASE = import.meta.env.BASE_URL;
/** Pages kept on the device. Past this, stale pages go first, then the oldest non-emergency ones. */
export const MAILBAG_CAPACITY = 300;

export interface EditionEntry {
  readonly number: number;
  readonly title: string;
  readonly bytes: number;
  readonly received: Received;
  /** How the page reached this device ('web' for the edition itself). */
  readonly carrier?: Carrier;
  readonly hops?: number;
  readonly via?: readonly string[];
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

/** A newer copy of the same page: a later edition, or the same edition issued later. */
export function isNewer(a: PageHeader, b: PageHeader): boolean {
  return a.edition > b.edition || (a.edition === b.edition && a.issued > b.issued);
}

function headerOf(entry: EditionEntry | undefined): PageHeader | null {
  return entry?.received.kind === 'genuine' ? entry.received.signed.page.header : null;
}

/** Keep `entry` unless the map already holds the same page at the same or a newer version. */
function keepNewest(pages: Map<number, EditionEntry>, entry: EditionEntry): boolean {
  const incoming = headerOf(entry);
  const held = headerOf(pages.get(entry.number));
  if (!incoming || (held && !isNewer(incoming, held))) return false;
  pages.set(entry.number, entry);
  return true;
}

/** The edition from the network or the offline cache. Stored pages are merged in afterwards (mergeStored). */
async function load(): Promise<{ edition: Edition; webBytes: Map<number, Uint8Array> }> {
  const store = await buildTrustStore(DEMO_TRUST);
  let index: IndexFile = { issued: 0, pages: [] };
  try {
    const indexBytes = await fetchBytes('pages/index.json');
    if (indexBytes) index = JSON.parse(new TextDecoder().decode(indexBytes)) as IndexFile;
  } catch {
    // No network and no offline copy: the stored pages below still load.
  }
  const pages = new Map<number, EditionEntry>();
  const webBytes = new Map<number, Uint8Array>();
  await Promise.all(
    index.pages.map(async (entry) => {
      const bytes = await fetchBytes(`pages/${entry.file}`);
      const received: Received = bytes ? await receivePage(bytes, store) : { kind: 'invalid', reason: 'missing file' };
      if (bytes) webBytes.set(entry.page, bytes);
      pages.set(entry.page, { number: entry.page, title: entry.title, bytes: bytes?.length ?? 0, received, carrier: 'web', hops: 0, via: [] });
    }),
  );

  const forgedBytes = await fetchBytes('demo/forged/p300.json');
  const edition: Edition = {
    issued: index.issued,
    pages,
    telegram: await fetchTelegram('pages/p300.telegram.json'),
    forgedTelegram: await fetchTelegram('demo/forged/p300.telegram.json'),
    forgedPage: forgedBytes ? await receivePage(forgedBytes, store) : null,
    store,
    keyWords: DEMO_ISSUER_KEY_WORDS,
  };
  return { edition, webBytes };
}

function earliestIssued(pages: ReadonlyMap<number, EditionEntry>): number {
  const times = [...pages.values()].flatMap((entry) => (entry.received.kind === 'genuine' ? [entry.received.signed.page.header.issued] : []));
  return times.length > 0 ? Math.min(...times) : 0;
}

let loading: Promise<Edition> | null = null;
let current: Edition | null = null;
const listeners = new Set<() => void>();

function publish(next: Edition): void {
  current = next;
  for (const listener of listeners) listener();
}

/**
 * Add the pages stored on this device. The seal is checked again, so an edited record is rejected.
 * This runs after the edition is shown, so a slow or blocked IndexedDB never holds up the screen.
 * It also stores the edition's own pages, so they survive even if the offline cache is cleared.
 */
async function mergeStored(webBytes: ReadonlyMap<number, Uint8Array>): Promise<void> {
  const stored = await readStored();
  const first = current;
  if (!first) return;
  const checked = await Promise.all(stored.map(async (record) => ({ record, received: await receivePage(record.bytes, first.store) })));
  const latest = current ?? first;
  const pages = new Map(latest.pages);
  let changed = false;
  for (const { record, received } of checked) {
    if (received.kind !== 'genuine') continue;
    const h = received.signed.page.header;
    changed = keepNewest(pages, { number: h.page, title: h.title, bytes: record.bytes.length, received, carrier: record.carrier, hops: record.hops, via: record.via }) || changed;
  }
  if (changed) publish({ ...latest, pages, issued: latest.issued || earliestIssued(pages) });

  const storedKeys = new Set(stored.map((record) => record.key));
  const now = Math.floor(Date.now() / 1000);
  const webRecords: StoredPage[] = [...pages.values()].flatMap((entry) => {
    const bytes = webBytes.get(entry.number);
    if (entry.carrier !== 'web' || entry.received.kind !== 'genuine' || !bytes || storedKeys.has(pageKey(entry.received.signed))) return [];
    return [{ key: pageKey(entry.received.signed), bytes, hops: 0, via: [], carrier: 'web' as const, receivedAt: now }];
  });
  await writeStored(webRecords);
}

export function loadEdition(): Promise<Edition> {
  loading ??= load().then(({ edition, webBytes }) => {
    if (!current) publish(edition);
    void mergeStored(webBytes);
    return current ?? edition;
  });
  return loading;
}

export function currentEdition(): Edition | null {
  return current;
}

export function subscribeEdition(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const arrivalListeners = new Set<(headers: readonly PageHeader[]) => void>();

/**
 * Hear about pages newly kept from QR, sound or a swap (never the edition loaded at start, or pages
 * read back from storage). Clear Channel uses this to take over for an emergency page that arrives.
 */
export function subscribeArrivals(listener: (headers: readonly PageHeader[]) => void): () => void {
  arrivalListeners.add(listener);
  return () => {
    arrivalListeners.delete(listener);
  };
}

export interface Arrival {
  /** The serialised signed page, exactly as it arrived. */
  readonly bytes: Uint8Array;
  readonly carrier: Exclude<Carrier, 'web'>;
  readonly hops?: number;
  readonly via?: readonly string[];
}

export interface Outcome {
  readonly received: Received;
  /** True when this copy was new to the device and is now kept. */
  readonly added: boolean;
}

function envelopeOf(entry: EditionEntry): Envelope | null {
  return entry.received.kind === 'genuine' ? { signed: entry.received.signed, hops: entry.hops ?? 0, maxHops: MAX_HOPS, via: entry.via ?? [] } : null;
}

/**
 * Check, keep and show pages that arrived by QR, sound or a swap. Forged, unknown-key and
 * unreadable pages are never kept or passed on; a copy that is not newer than the one held is
 * ignored. Kept pages go to IndexedDB, so they survive a reload with no network.
 */
export async function receivePages(arrivals: readonly Arrival[]): Promise<Outcome[]> {
  const first = current ?? (await loadEdition());
  const checked = await Promise.all(arrivals.map(async (arrival) => ({ arrival, received: await receivePage(arrival.bytes, first.store) })));
  // From here on nothing awaits, so two arrivals can never overwrite each other's pages.
  const base = current ?? first;
  const pages = new Map(base.pages);
  const records: StoredPage[] = [];
  const now = Math.floor(Date.now() / 1000);
  const outcomes = checked.map(({ arrival, received }): Outcome => {
    if (received.kind !== 'genuine') return { received, added: false };
    const h = received.signed.page.header;
    const hops = Math.min(MAX_HOPS, Math.max(0, Math.floor(arrival.hops ?? 0)));
    const via = (arrival.via ?? []).slice(-MAX_VIA);
    const added = keepNewest(pages, { number: h.page, title: h.title, bytes: arrival.bytes.length, received, carrier: arrival.carrier, hops, via });
    if (added) records.push({ key: pageKey(received.signed), bytes: arrival.bytes, hops, via, carrier: arrival.carrier, receivedAt: now });
    return { received, added };
  });
  if (records.length === 0) return outcomes;

  // Full device: the core eviction rule picks what goes.
  if (pages.size > MAILBAG_CAPACITY) {
    const all = mergeAll(EMPTY_MAILBAG, [...pages.values()].flatMap((entry) => envelopeOf(entry) ?? []));
    const kept = evict(all, MAILBAG_CAPACITY, tapeNow(base.issued));
    const gone = [...all.keys()].filter((key) => !kept.has(key));
    for (const [n, entry] of pages) if (entry.received.kind === 'genuine' && gone.includes(pageKey(entry.received.signed))) pages.delete(n);
    void deleteStored(gone);
  }
  publish({ ...base, pages });
  // Only copies that are kept now (not evicted straight away) count as arrivals.
  const arrived = outcomes.flatMap((o) => {
    if (!o.added || o.received.kind !== 'genuine') return [];
    const h = o.received.signed.page.header;
    return headerOf(pages.get(h.page)) === h ? [h] : [];
  });
  if (arrived.length > 0) for (const listener of arrivalListeners) listener(arrived);
  await writeStored(records.filter((record) => [...pages.values()].some((entry) => entry.received.kind === 'genuine' && pageKey(entry.received.signed) === record.key)));
  return outcomes;
}

/**
 * Forget every page on this device, for trying a swap between two phones. The edition itself comes
 * back from the offline cache on the next reload; pages that came by QR, sound or swap do not.
 */
export async function forgetPages(): Promise<void> {
  const base = current ?? (await loadEdition());
  await clearStored();
  publish({ ...base, pages: new Map() });
}
