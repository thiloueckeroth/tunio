// Erst Netz, dann Zwischenspeicher: immer aktuell, startet aber auch offline.
const CACHE = 'beatbuster-3';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'icon-192.png', ...['app', 'local', 'spotify', 'logic', 'speech', 'tags', 'categories'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Adressen mit ?code=... (Spotify-Anmeldung) nie speichern
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && !u.search) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
