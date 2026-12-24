const CACHE = 'zapnick-v12.1-nexus-cache-v14';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './supabase-client.js', './livekit-e2ee-worker.js', './vendor/livekit-client.esm.mjs', './vendor/livekit-client.e2ee.worker.mjs'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('zapnick-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin || e.request.cache === 'no-store') return;
  e.respondWith(
    caches.match(e.request).then(async (cached) => {
      if (cached) return cached;
      try {
        const response = await fetch(e.request);
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE);
            await cache.put(e.request, response.clone());
          } catch (error) {
            console.warn('Não foi possível atualizar o cache offline.', error);
          }
        }
        return response;
      } catch (error) {
        if (e.request.mode === 'navigate') {
          const fallback = await caches.match('./index.html');
          if (fallback) return fallback;
        }
        throw error;
      }
    })
  );
});