/*
 * Service worker: opens the app from this device, because the server that sends
 * the pages may be asleep and need a minute to start.
 *
 * It stores only the built files, never API responses: those are personal. The
 * build puts `self.BUILD = { version, files }` above this code (see
 * serviceWorkerBuild.js), so every changed build is a new worker with its own cache.
 * A new worker waits until the visitor chooses Reload or closes the app.
 */
const { version, files } = self.BUILD;
const CACHE_PREFIX = 'learnhub-app-';
const CACHE = CACHE_PREFIX + version;
/** Used by the first version of this file. */
const OLD_CACHE = 'offline-v1';
const FILES = new Set(files);

self.addEventListener('install', (event) => {
  // Names in /assets contain a content hash, so the browser's own copy is right.
  const requests = files.map((file) =>
    file.startsWith('/assets/') ? file : new Request(file, { cache: 'reload' }),
  );
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener('message', (event) => {
  if (event.data === 'use-new-version') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const isOld = (key) => key === OLD_CACHE || (key.startsWith(CACHE_PREFIX) && key !== CACHE);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(isOld).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const stored = async (file) => (await caches.open(CACHE)).match(file);

async function openPage(request) {
  const page = await stored('/index.html');
  if (page) return page;
  return fetch(request).catch(async () => (await stored('/offline.html')) ?? Response.error());
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (/^\/api(\/|$)/i.test(pathname)) return;

  if (FILES.has(pathname)) {
    event.respondWith(stored(pathname).then((file) => file ?? fetch(request)));
  } else if (request.mode === 'navigate' && !pathname.includes('.')) {
    // Page addresses never contain a dot; the server uses the same rule.
    event.respondWith(openPage(request));
  }
});
