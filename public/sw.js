/* Service worker mínimo do VittaConsult: existe pra o navegador oferecer "Instalar" e pra
   mostrar a página sem internet. NÃO guarda conversa nem dado nenhum no aparelho: só a
   navegação passa por aqui, sempre a rede primeiro. Mudou o offline.html, troque o CACHE. */
const CACHE = "vc-offline-1";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.add("/offline.html"))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
