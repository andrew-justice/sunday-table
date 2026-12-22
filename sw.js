// Sunday Table service worker: works offline after the first visit.
const VERSION = '2026-12-22.3';
const CACHE = `sunday-table-${VERSION}`;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/core.js', 'js/ui.js', 'js/icons.js', 'js/recipes-view.js', 'js/pantry-view.js', 'js/settings-view.js',
  'js/sync.js', 'js/importer.js', 'js/ai.js', 'js/scanner.js', 'js/prep-view.js', 'js/receipts.js', 'js/timers.js',
  'data/catalog.json', 'data/recipes.json', 'data/deals.json',
  'fonts/zilla-slab-latin-500-normal.woff2', 'fonts/zilla-slab-latin-600-normal.woff2', 'fonts/zilla-slab-latin-700-normal.woff2',
  'fonts/atkinson-hyperlegible-next-latin-400-normal.woff2', 'fonts/atkinson-hyperlegible-next-latin-400-italic.woff2',
  'fonts/atkinson-hyperlegible-next-latin-600-normal.woff2', 'fonts/atkinson-hyperlegible-next-latin-700-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];
const FRESH = ['data/deals.json', 'data/prices.json', 'data/family.enc'];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache so a new version never precaches old files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sunday-table-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname.replace(/^.*?\/(?=(data|js|css|fonts|icons|vendor)\/|index\.html|manifest)/, '');
  if (FRESH.some((f) => path.endsWith(f))) {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
