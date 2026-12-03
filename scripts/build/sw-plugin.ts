// Build-time Vite plugin: writes dist/sw.js, a hand-written service worker (tech.md: "Offline: a
// service worker") that precaches the whole app: JS, CSS, the lazy ggwave chunk, fonts and the
// signed pages. The version is a hash of every file, so each new build or edition updates it.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

function publicFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (!/\.md$/i.test(name)) out.push(relative(dir, path).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

const WORKER = (version: string, files: readonly string[]) => `// Ghost Signal service worker (generated at build time; do not edit).
const VERSION = ${JSON.stringify(version)};
const CACHE = 'ghost-signal-' + VERSION;
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => {
      // First install: take over now, so a phone that goes offline straight away still works.
      // Updates wait until every tab has closed, so a running page never loses its files.
      if (!self.registration.active) return self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ghost-signal-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // ignoreVary: hosts may send "Vary: Origin", and module scripts carry an Origin header that the
  // precache requests did not, so a strict match would miss every script while offline.
  if (request.mode === 'navigate') {
    // Deep links (?screen=...) all load the same page: serve it from the cache, offline or not.
    event.respondWith(caches.match('index.html', { cacheName: CACHE, ignoreVary: true }).then((hit) => hit || fetch(request)));
    return;
  }
  event.respondWith(
    caches.match(request, { cacheName: CACHE, ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
`;

export function serviceWorker(publicDir = 'public'): Plugin {
  return {
    name: 'ghost-signal-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.map') && file !== 'sw.js');
      const statics = publicFiles(publicDir);
      const files = [...new Set(['./', 'index.html', ...built, ...statics])];
      const hash = createHash('sha256');
      for (const file of built) {
        const chunk = bundle[file]!;
        hash.update(file).update(chunk.type === 'chunk' ? chunk.code : typeof chunk.source === 'string' ? chunk.source : Buffer.from(chunk.source));
      }
      for (const file of statics) hash.update(file).update(readFileSync(join(publicDir, file)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: WORKER(hash.digest('hex').slice(0, 12), files) });
    },
  };
}
