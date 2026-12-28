// Service worker: rende l'app installabile, utilizzabile anche senza connessione, e mostra gli avvisi ad app chiusa.
const CACHE = "registro-presenze-v43";
const FILES = ["./", "./index.html", "./firebase-config.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon.svg", "./badge.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("registro-presenze-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // prima la rete (così vedi sempre la versione aggiornata), poi la copia salvata se sei offline
  e.respondWith(fetch(req, { cache: "no-cache" }).then(res => { if (!res.ok) return res; const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
    .catch(() => caches.match(req).then(r => r || caches.match("./index.html"))));
});
self.addEventListener("push", e => { const { titolo, corpo } = e.data.json(); e.waitUntil(self.registration.showNotification(titolo, { body: corpo, icon: "icon-192.png", badge: "badge.png" })); });
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(w => w.length ? w[0].focus() : self.clients.openWindow("./index.html")));
});
