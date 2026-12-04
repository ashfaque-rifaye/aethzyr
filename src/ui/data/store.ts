// The device's page store in IndexedDB (spec 03, task 2): every page that passed the seal check,
// from any carrier, survives a reload with no network. Hand-written, no library. The pages are
// stored as their signed bytes and checked again on every load, so a page edited inside the
// browser's storage is rejected like any other forgery. If IndexedDB is missing (some private
// windows), everything still works for the session and nothing is stored.

export type Carrier = 'web' | 'qr' | 'sound' | 'swap';

export interface StoredPage {
  /** One slot per issuer and page number (pageKey). */
  readonly key: string;
  /** The serialised signed page. */
  readonly bytes: Uint8Array;
  readonly hops: number;
  readonly via: readonly string[];
  readonly carrier: Carrier;
  /** Device clock, unix seconds. Shown only; freshness always uses the page's own times. */
  readonly receivedAt: number;
}

const DB_NAME = 'ghost-signal';
const DB_VERSION = 1;
const PAGES = 'pages';
const CARRIERS: readonly string[] = ['web', 'qr', 'sound', 'swap'];
/** Give up on a database that does not open (blocked by another tab, or a broken profile). */
const OPEN_TIMEOUT_MS = 3000;
let opening: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    setTimeout(() => resolve(null), OPEN_TIMEOUT_MS);
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(PAGES)) request.result.createObjectStore(PAGES, { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

function isStoredPage(value: unknown): value is StoredPage {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === 'string' &&
    v.bytes instanceof Uint8Array &&
    typeof v.hops === 'number' &&
    Array.isArray(v.via) &&
    v.via.every((c) => typeof c === 'string') &&
    typeof v.carrier === 'string' &&
    CARRIERS.includes(v.carrier) &&
    typeof v.receivedAt === 'number'
  );
}

function finished(tx: IDBTransaction): Promise<boolean> {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

/** Every stored page record. Malformed records are skipped. */
export async function readStored(): Promise<StoredPage[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const request = db.transaction(PAGES, 'readonly').objectStore(PAGES).getAll();
      request.onsuccess = () => resolve((request.result as unknown[]).filter(isStoredPage));
      request.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/** Store or replace page records. Resolves false if nothing could be written. */
export async function writeStored(pages: readonly StoredPage[]): Promise<boolean> {
  const db = await openDb();
  if (!db || pages.length === 0) return false;
  try {
    const tx = db.transaction(PAGES, 'readwrite');
    const store = tx.objectStore(PAGES);
    for (const page of pages) store.put(page);
    return await finished(tx);
  } catch {
    return false;
  }
}

/** Remove page records, for example after eviction. */
export async function deleteStored(keys: readonly string[]): Promise<boolean> {
  const db = await openDb();
  if (!db || keys.length === 0) return false;
  try {
    const tx = db.transaction(PAGES, 'readwrite');
    const store = tx.objectStore(PAGES);
    for (const key of keys) store.delete(key);
    return await finished(tx);
  } catch {
    return false;
  }
}

/** Forget every stored page (the Mailbag's "Forget pages on this device"). */
export async function clearStored(): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(PAGES, 'readwrite');
    tx.objectStore(PAGES).clear();
    return await finished(tx);
  } catch {
    return false;
  }
}
