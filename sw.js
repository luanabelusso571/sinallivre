/* ==========================================================================
   ZapNick Service Worker (sw.js) — v6.5.0 (GitHub Pages PWA + Offline)
   ========================================================================== */
const CACHE = "zapnick-ghpages-vNaN";

const PRECACHE_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./ads-manager.js",
  "./manifest.json",
  "./privacidade.html",
  "./app-ads.txt",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(PRECACHE_FILES.map((file) => cache.add(file))))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Ignora domínios externos (Firebase, AdSense, etc.) e checagem de versão
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("version.json")) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const responseClone = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, responseClone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return undefined;
        })
      )
  );
});
