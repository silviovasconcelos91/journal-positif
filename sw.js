// Change VERSION with every release, otherwise phones keep the old files.
const VERSION = '5';
const PREFIX = 'journal-positif-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/backup-ui.js',
  'js/cloud.js',
  'js/dates.js',
  'js/entries.js',
  'js/goals-ui.js',
  'js/goals.js',
  'js/player.js',
  'js/store.js',
  'js/theme-start.js',
  'js/theme.js',
  'img/ciel.svg',
  'img/plage.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
    await Promise.all(old.map((key) => caches.delete(key)));
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(event.request, { ignoreSearch: true }) ?? fetch(event.request);
  })());
});
