// Saves the files so the app opens offline. Tries the network first so updates show up.
const FILES = [
  './',
  'index.html',
  'style.css',
  'summaries.js',
  'store.js',
  'notes.js',
  'router.js',
  'assistant.js',
  'orbit.js',
  'pages.js',
  'brains.js',
  'gym.js',
  'team.js',
  'helpers.js',
  'app.js',
  'saira.woff2',
  'manifest.json',
  'icon.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open('homebase').then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) {
          const copy = r.clone();
          caches.open('homebase').then(c => c.put(e.request, copy));
        }
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
