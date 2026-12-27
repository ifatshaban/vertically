// Offline support. App files: network first, so updates arrive by themselves, with a saved copy as backup.
// Posters: saved copy first. Cache names are prefixed because other sites on the same github.io address share storage.
const SHELL = 'vertically-shell-2';
const IMAGES = 'vertically-images-1';
const FILES = ['./', 'styles.css', 'manifest.webmanifest', 'js/app.js', 'js/ui.js', 'js/db.js', 'js/lib.js', 'js/lookup.js',
  'fonts/gloock.woff2', 'fonts/figtree.woff2', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('vertically-') && name !== SHELL && name !== IMAGES) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function appFile(request) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(request, { ignoreSearch: true });
  const fresh = fetch(request.url, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await cache.put(request.url, response.clone());
    return response;
  });
  if (!saved) return fresh;
  fresh.catch(() => {});
  const slow = new Promise((resolve) => { setTimeout(resolve, 2500, saved); });
  return Promise.race([fresh.then((r) => (r.ok ? r : saved), () => saved), slow]);
}

async function picture(request) {
  const cache = await caches.open(IMAGES);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  let response;
  try { response = await fetch(request.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(request); }
  if (response.ok) await cache.put(request.url, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.url.startsWith(self.registration.scope)) event.respondWith(appFile(request));
  else if (request.destination === 'image' && url.protocol === 'https:') event.respondWith(picture(request));
});
