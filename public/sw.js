/* Local-first app shell worker. Never intercept API, OAuth, or non-GET traffic. */
const CACHE_PREFIX = 'personal-finance-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const OFFLINE_URL = '/offline';
const APP_ROUTES = ['/dashboard', '/transactions', '/investments', '/analytics', '/budget'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([
      OFFLINE_URL,
      '/manifest.webmanifest',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
      '/icons/icon-512-maskable.png',
      '/icons/apple-touch-icon.png',
      ...APP_ROUTES,
    ]);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/data/')) return;
  if (url.pathname === '/api/gmail/callback' || url.pathname.startsWith('/api/gmail/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          const pathname = new URL(request.url).pathname;
          const requestUrl = new URL(request.url);
          const hasSensitiveQuery = ['code', 'state', 'gmail'].some((key) => requestUrl.searchParams.has(key));
          if (pathname !== '/api/gmail/callback' && !hasSensitiveQuery) {
            await cache.put(new Request(`${requestUrl.origin}${pathname}`), response.clone());
          }
        }
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match(new URL(request.url).pathname)) || (await cache.match(OFFLINE_URL));
      }
    })());
    return;
  }

  // App Router route payloads contain shell data; financial records are read
  // from IndexedDB in the browser, and API routes above are never cached.
  if (url.searchParams.has('_rsc')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest' || url.pathname === '/offline') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
        return response;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
  }
});
