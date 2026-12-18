// Everpine Safe Service Worker (PWA Static Shell Only)
// SECURITY INVARIANT:
// - NEVER caches /api/*, /ops-console*, private plaintext, recovery keys, or credentials.
// - Caches ONLY public immutable static assets & app shell for fast mobile startup & offline keepsakes.

const CACHE_NAME = 'everpine-static-v3-shell-9';
const PRECACHE = ['/', '/pine.svg', '/manifest.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      const shell = await fetch("/", {cache:"reload", credentials:"omit"})
      if(!shell.ok || shell.redirected || !shell.headers.get("content-type")?.includes("text/html")) throw Error("Shell unavailable")
      const html = await shell.clone().text()
      const bundles = [...new Set(html.match(/\/assets\/[A-Za-z0-9_-]+\.(?:js|css)\b/g) || [])]
      if(!bundles.length) throw Error("Missing bundle list")
      await cache.addAll([...PRECACHE.slice(1), ...bundles])
      await cache.put("/",shell)
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.startsWith('everpine-static-') && k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(caches.delete(CACHE_NAME));
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // NEVER intercept or cache API calls, admin console, or media endpoints
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ops-console')) {
    return;
  }

  // Immutable hashed assets: cache-first
  if (!url.search && ((/^\/assets\/[a-zA-Z0-9_-]+\.(js|css|woff2|webp)$/.test(url.pathname) && !url.pathname.startsWith('/assets/OpsConsole-')) || /^\/[a-z0-9-]+\.(?:png|svg|woff2|webp)$/.test(url.pathname))) {
    event.respondWith(
      caches.open(CACHE_NAME).then(c => c.match(req)).then(cached => cached || fetch(req).then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
    return;
  }

  // Navigation requests: network-first with cached shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.open(CACHE_NAME).then(c => c.match('/')))
    );
  }
});

self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('冬枝 · Everpine', {
    body: '有一条新提醒，打开冬枝查看。', icon: '/pine-192.png', tag: 'everpine-notices'
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/#notifications'))
})
