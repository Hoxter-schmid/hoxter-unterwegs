/* HOXTER Unterwegs – Service Worker: App offline verfügbar machen, Erinnerungen anklicken */
const CACHE = 'hx-unterwegs-v74';
const FILES = ['./', './index.html', './drive.js', './manifest.webmanifest', './planer.html', './gdrive.js', './team.js', './auftrag.js', './auto-login.js', './plz-geo.js', './artikel.js', './teile.js', './artikelliste.js', './material.js', './route.js', './tour.js', './lager.js', './lager.html', './leaflet.js', './leaflet.css', './app.html', './hoxter.webmanifest',
  './bogen.html', './bogen-drive.js', './pdf-lib.min.js', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Erst Netz, immer mit Nachfrage beim Server (GitHub erlaubt sonst 10 Minuten alte Seiten), ohne Netz aus dem Speicher */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { c.postMessage({ open: id }); return c.focus(); }
    return self.clients.openWindow('./#' + (id || ''));
  }));
});
