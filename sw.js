// Saves the files so the app opens offline. Tries the network first so updates show up.
const FILES = [
  './',
  'index.html',
  'style.css',
  'house.css',
  'helping.css',
  'summaries.js',
  'store.js',
  'merge.js',
  'safe.js',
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
  'changes.js',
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
  'owntime.js',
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
  'works.js',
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
  'home/tiles/book.webp',
  'home/tiles/laptop.webp',
  'home/tiles/gym.webp',
  'home/tiles/games.webp',
  'home/tiles/life.webp',
  'home/tiles/team.webp',
  'manifest.json',
  'icon.png'
];
// The voices are 38 MB and never change, so they're kept here and not asked for again.
// If one ever does change, change the number, and it's all fetched fresh.
const VOICES = 'homebase-voices-1';
const BIG = /\/voices\/(phonemes\.js|speech-api\.js|speech\.js|speech\.data|speech\.wasm|hello\.mp3|hello-again\.mp3)$/;
const fetching = new Map(); // so two asking at once don't download it twice
async function keptVoice(url) {
  const kept = await caches.open(VOICES),
    old = await kept.match(url);
  if (old) return old;
  if (!fetching.has(url))
    fetching.set(
      url,
      fetch(url)
        .then(async r => {
          // Too full to save is fine
          if (r.status === 200) await kept.put(url, r.clone()).catch(() => {});
          return r;
        })
        .finally(() => fetching.delete(url))
    );
  return (await fetching.get(url)).clone();
}
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open('homebase').then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
  );
  self.skipWaiting();
});
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys()) if (/^homebase-voices-/.test(name) && name !== VOICES) await caches.delete(name);
      // The voices used to be kept with everything else
      const all = await caches.open('homebase');
      for (const r of await all.keys()) if (BIG.test(r.url)) await all.delete(r);
    })()
  )
);
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const url = e.request.url.split('?')[0];
  if (BIG.test(url)) return e.respondWith(keptVoice(url));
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
