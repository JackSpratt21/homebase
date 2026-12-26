// Saves the files so the app opens offline. Tries the network first so updates show up.
const FILES = [
  './',
  'index.html',
  'style.css',
  'house.css',
  'helping.css',
  'summaries.js',
  'store.js',
  'notes.js',
  'router.js',
  'assistant.js',
  'house.js',
  'pages.js',
  'brains.js',
  'gym.js',
  'workout.js',
  'sets.js',
  'horse.js',
  'apps.js',
  'demo.js',
  'sick.js',
  'match.js',
  'redesign.js',
  'bones.js',
  'dig.js',
  'team.js',
  'projects.js',
  'quality.js',
  'delivery.js',
  'gallery.js',
  'folder.js',
  'learn.js',
  'discover.js',
  'team.html',
  'teamapp.js',
  'teamlink.js',
  'team-manifest.json',
  'team-icon.png',
  'helpers.js',
  'reading.js',
  'error.js',
  'grade.js',
  'beside.js',
  'home/beside.jpg',
  'office.js',
  'tvroom.js',
  'hq.js',
  'command.js',
  'hq/off.jpg',
  'hq/on.jpg',
  'hq/tv7.jpg',
  'hq/tv15.jpg',
  'hq/tv7-lit.webp',
  'hq/tv15-lit.webp',
  'hq/folder.jpg',
  'pictures.js',
  'call.js',
  'stranger.js',
  'notetaker.js',
  'memory.js',
  'teamfiles.js',
  'filepage.js',
  'fixing.js',
  'interview.js',
  'vote.js',
  'bets.js',
  'data.js',
  'stats.js',
  'numbers.js',
  'sync.js',
  'lookup.js',
  'voice.js',
  'radio.js',
  'tour.js',
  'jar.js',
  'views.js',
  'homeview.js',
  'home/day.webp',
  'home/lamps.webp',
  'home/view/day.jpg',
  'home/view/day-grey.jpg',
  'home/view/gold.jpg',
  'home/view/gold-grey.jpg',
  'home/view/dusk.jpg',
  'home/view/dusk-grey.jpg',
  'home/view/night.jpg',
  'home/view/night-grey.jpg',
  'window.js',
  'games.js',
  'app.js',
  'night.js',
  'ghost.js',
  'rare.js',
  'cityart.js',
  'creatures.js',
  'city.js',
  'iceberg.js',
  'hanken.woff2',
  'home/lamps.webp',
  'home/day.webp',
  'home/tiles/book.webp',
  'home/tiles/laptop.webp',
  'home/tiles/gym.webp',
  'home/tiles/games.webp',
  'home/tiles/life.webp',
  'home/tiles/team.webp',
  'manifest.json',
  'icon.png'
];
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open('homebase').then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
  );
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache asks GitHub if the file changed, so an update never mixes old and new files
    fetch(e.request.url, { cache: 'no-cache' })
      .then(r => {
        if (r.ok) {
          const copy = r.clone();
          caches.open('homebase').then(c => c.put(e.request.url.split('?')[0], copy));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
