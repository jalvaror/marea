// Guarda solo la app, nunca el contenido de los clientes.
const CAJA = 'marea-2';
const BASE = ['/', '/estilo.css', '/app.js', '/base.js', '/cliente.js', '/equipo.js', '/historial.js', '/vendor/preact-htm.js', '/fuentes/figtree.woff2', '/fuentes/sora.woff2', '/iconos/logo.svg', '/iconos/192.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CAJA).then((c) => c.addAll(BASE))); });
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CAJA) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok && BASE.includes(u.pathname)) (await caches.open(CAJA)).put(u.pathname, r.clone());
      return r;
    } catch (x) { const g = await caches.match(u.pathname) || (e.request.mode === 'navigate' && await caches.match('/')); if (g) return g; throw x; }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((v) => (v[0] ? v[0].focus() : self.clients.openWindow('/'))));
});
