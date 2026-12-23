const CACHE_NAME = 'ultron-nexus-v12.0-shell';
const SHELL_ASSETS = [
    './',
    './index.html',
    './config.js',
    './manifest.webmanifest',
    './icons/icon.svg',
    './assets/css/app.css',
    './assets/js/core.js',
    './assets/js/gateway.js',
    './assets/js/chat.js',
    './assets/js/architect.js',
    './assets/js/optic.js',
    './assets/js/temporal.js',
    './assets/js/files-sandbox.js',
    './assets/js/hud.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Never cache live API routes
    if (url.pathname.startsWith('/api/')) return;

    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
                    }
                    return res;
                })
                .catch(async () => (await caches.match('./index.html')) || new Response('Offline', { status: 503 }))
        );
        return;
    }

    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(req).then((cached) => {
                const fetched = fetch(req).then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
                    }
                    return res;
                }).catch(() => cached || new Response('Offline', { status: 503 }));
                return cached || fetched;
            })
        );
    }
});
