// The tour. Once the radio's globe has landed it dives down to the place, then flies round it in 3D while the
// station plays, stopping at landmarks with a real photo of each.
// All of it is free and needs no key: satellite pictures from EOX, hills from Mapzen's terrain tiles, buildings
// from OpenFreeMap (OpenStreetMap), and landmarks and photos from Wikipedia. MapLibre draws it (lib/maplibre-gl.js).
//
// An old iPad may not keep up, so it times itself. If it's too slow it leaves out the hills, then the buildings,
// then the flying, and remembers that for next time.
'use strict';

const TOUR_KEY = 'homebase-tour';
const TOUR_DIVE = 8000,
  TOUR_LEG = 3500, // flying from one landmark to the next
  TOUR_STAY = 7500; // circling it
const TOUR_START = 4; // the zoom where the satellite pictures begin to show through the globe
// 3: everything. 2: no hills. 1: no buildings either. 0: photos only.
let tourLevel = 3,
  tour = null; // the one that's running
try {
  const saved = JSON.parse(localStorage.getItem(TOUR_KEY));
  // Tries again after a week, in case it was only a bad day
  if (saved && Date.now() - saved.at < 7 * 86400000) tourLevel = saved.level;
} catch (e) {
  /* first run, or storage is blocked */
}
function setTourLevel(level) {
  tourLevel = level;
  try {
    localStorage.setItem(TOUR_KEY, JSON.stringify({ level, at: Date.now() }));
  } catch (e) {
    /* works until the page is closed */
  }
}

/* ----- What there is to see ----- */
const DULL = /\b(school|college campus|company|station|embassy|consulate|politician|ministry|bank|broadcaster|radio|hospital|agency|organi[sz]ation|club|football team|election|battle|constituency)\b/i;
async function findSights(s) {
  const r = await wikiApi({
      generator: 'geosearch',
      ggscoord: `${s.lat}|${s.lon}`,
      ggsradius: 10000,
      ggslimit: 50,
      prop: 'pageimages|description|coordinates|info',
      piprop: 'original|thumbnail|name',
      pithumbsize: 960,
      pilimit: 50,
      colimit: 50
    }),
    good = ((r.query && r.query.pages) || []).filter(
      p =>
        p.original &&
        p.thumbnail &&
        p.coordinates &&
        freePhoto(p.original.source) &&
        p.original.width >= 640 &&
        !isLogo(p.pageimage || '') &&
        !GRIM.test(p.title + ' ' + (p.description || ''))
    ),
    // A longer article is usually about somewhere better known
    worth = p => p.length * (DULL.test(p.title + ' ' + (p.description || '')) ? 0.15 : 1),
    best = [];
  for (const p of good.sort((a, b) => worth(b) - worth(a))) {
    const at = p.coordinates[0];
    if (best.some(b => b.photo === p.thumbnail.source || metresBetween(b, at) < 120)) continue;
    best.push({
      name: p.title,
      about: p.description && p.description.length < 70 ? firstUpper(p.description) : '',
      file: p.pageimage,
      photo: p.thumbnail.source,
      lat: at.lat,
      lon: at.lon
    });
    if (best.length === 5) break;
  }
  if (!best.length) return [];
  // Who took each photo
  const files = await wikiApi({
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName',
    titles: best.map(b => 'File:' + b.file).join('|')
  }).catch(() => null);
  const tidy = f => f.replace(/_/g, ' ');
  for (const f of (files && files.query.pages) || []) {
    const i = f.imageinfo && f.imageinfo[0],
      m = (i && i.extmetadata) || {};
    for (const b of best.filter(x => i && 'File:' + tidy(x.file) === tidy(f.title))) {
      b.link = i.descriptionurl;
      b.credit = [short(noTags(m.Artist && m.Artist.value), 30), m.LicenseShortName && m.LicenseShortName.value].filter(Boolean).join(', ');
    }
  }
  // Nearest next, so it isn't flying back and forth
  const route = [];
  let from = s;
  while (best.length) {
    best.sort((a, b) => metresBetween(from, a) - metresBetween(from, b));
    route.push((from = best.shift()));
  }
  return route;
}
function metresBetween(a, b) {
  const x = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * RAD);
  return Math.hypot(x, b.lat - a.lat) * 111320;
}

/* ----- The map ----- */
let mapCode = null;
function loadMapCode() {
  return (mapCode ||= new Promise((ok, no) => {
    const s = h('script', { src: 'lib/maplibre-gl.js', onload: ok });
    s.onerror = () => {
      mapCode = null;
      s.remove();
      no(new Error('The map code did not load'));
    };
    document.head.append(s);
  }));
}
const tourStyle = level => ({
  version: 8,
  sources: {
    photo: {
      type: 'raster',
      tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'],
      tileSize: 256,
      maxzoom: 14
    },
    // Tilting uses the same pictures for the hills and the shading, so they're only fetched once
    hills: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 12
    },
    osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }
  },
  light: { anchor: 'map', position: [1.3, 220, 45], intensity: 0.45 },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#20382f' } },
    { id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-fade-duration': 200, 'raster-contrast': 0.08, 'raster-saturation': 0.12 } },
    // Close up the satellite picture goes soft, so the water and the streets are drawn over it
    {
      id: 'water',
      type: 'fill',
      source: 'osm',
      'source-layer': 'water',
      minzoom: 12,
      paint: { 'fill-color': '#1d4a66', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14.5, 0.75] }
    },
    {
      id: 'streets',
      type: 'line',
      source: 'osm',
      'source-layer': 'transportation',
      minzoom: 13,
      filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'], true, false],
      paint: {
        'line-color': '#f3e3c3',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 0.4],
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.5, 17, ['match', ['get', 'class'], 'minor', 4, 10]]
      }
    },
    ...(level > 1
      ? [
          {
            id: 'buildings',
            type: 'fill-extrusion',
            source: 'osm',
            'source-layer': 'building',
            minzoom: 14,
            filter: ['!', ['has', 'hide_3d']],
            paint: {
              'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, '#c9bda8', 40, '#d9d6cf', 150, '#b9cfe2'],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5],
              'fill-extrusion-opacity': 0.92,
              'fill-extrusion-vertical-gradient': true
            }
          }
        ]
      : [])
  ]
});
// Where on the page the place should sit: the globe's half, not under the writing
function tourPadding(t) {
  const a = globeArea();
  t.map.setPadding({ left: a.x, top: a.y, right: Math.max(0, a.pageW - a.x - a.w), bottom: Math.max(0, a.pageH - a.y - a.h) });
}
async function openTourMap(t) {
  await loadMapCode();
  if (tour !== t) return;
  const map = new maplibregl.Map({
    container: t.box,
    style: tourStyle(tourLevel),
    center: [t.place.lon, t.place.lat],
    zoom: TOUR_START - 0.5,
    maxPitch: 70,
    interactive: false,
    attributionControl: false,
    antialias: false,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25), // sharp enough, and far less work for the iPad
    fadeDuration: 0,
    maxTileCacheSize: 60,
    renderWorldCopies: true
  });
  t.map = map;
  t.box.querySelector('canvas').setAttribute('aria-hidden', 'true');
  map.on('error', () => {}); // a missing tile leaves a gap, and that's fine
  map.on('webglcontextlost', () => tour === t && tourPhotosOnly(t));
  tourPadding(t);
  map.once('style.load', () => {
    if (tour !== t) return;
    if (tourLevel > 2) map.setTerrain({ source: 'hills', exaggeration: 1.25 });
    t.styled = true;
  });
}

/* ----- Flying ----- */
const easeBoth = x => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);
const mix = (a, b, k) => a + (b - a) * k;
// How big the globe has to be to match the map at a zoom, and the other way round
const globeSize = (zoom, lat) => (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos(lat * RAD);
const globeZoom = (r, lat) => Math.log2((r * 2 * Math.PI * Math.cos(lat * RAD)) / 512);

function startTour(s) {
  stopTour();
  if (!globe || !globe.canvas.isConnected) return;
  const box = h('div', { className: 'tour-map' }),
    card = h('div', { className: 'tour-card', hidden: true }),
    credit = h('p', { className: 'tour-credit', hidden: true });
  globe.pin.before(box);
  globe.pin.after(card, credit);
  const place = { lat: Math.max(-80, Math.min(80, s.lat)), lon: s.lon, name: s.place };
  const t = (tour = { place, box, card, credit, sights: null, map: null, styled: false, at: 0, step: 'wait', stop: -1, slow: [], frame: 0, last: 0 });
  findSights(s)
    .catch(() => [])
    .then(list => (t.sights = list));
  if (tourLevel > 0) openTourMap(t).catch(() => tour === t && tourPhotosOnly(t));
  else t.flat = true;
  t.frame = requestAnimationFrame(flyTour);
}
// hold: the radio has stopped, but the last view stays up
function stopTour(hold) {
  const t = tour;
  if (!t) return;
  cancelAnimationFrame(t.frame);
  t.frame = 0;
  if (hold) return;
  tour = null;
  if (t.map) t.map.remove(); // gives the memory back
  t.box.remove();
  t.card.remove();
  t.credit.remove();
  if (globe) {
    globe.grow = 0;
    globe.canvas.style.opacity = '';
    globe.canvas.closest('.radio').classList.remove('touring');
  }
}
function tourPhotosOnly(t) {
  t.flat = true;
  t.styled = false;
  t.box.style.opacity = 0;
  if (t.map) {
    const old = t.map;
    t.map = null;
    old.remove();
  }
  globe.canvas.style.opacity = '';
  globe.grow = 0;
  globe.canvas.closest('.radio').classList.remove('touring');
  drawGlobe();
  t.step = 'wait';
  t.at = 0;
}
// If it's been below about 18 pictures a second for a while, leave something out
function tourPace(t, gap) {
  t.slow.push(gap);
  if (t.slow.length < 45) return;
  const usual = [...t.slow].sort((a, b) => a - b)[22];
  t.slow = [];
  if (usual < 55) return;
  setTourLevel(tourLevel - 1);
  if (tourLevel === 2) t.map.setTerrain(null);
  else if (tourLevel === 1 && t.map.getLayer('buildings')) t.map.removeLayer('buildings');
  else if (tourLevel === 0) tourPhotosOnly(t);
}

function flyTour(now) {
  const t = tour;
  if (!t || !globe || !globe.canvas.isConnected) return stopTour();
  t.frame = requestAnimationFrame(flyTour);
  const gap = t.last ? now - t.last : 16;
  t.last = now;
  if (!globe.landed) return;
  t.at += Math.min(gap, 100); // a stall doesn't make it jump
  if (t.step === 'wait') return tourWait(t);
  if (t.flat) return tourSlides(t);
  if (gap < 1000) tourPace(t, gap);
  if (tour !== t || t.flat) return;
  if (t.step === 'dive') tourDive(t);
  else tourRound(t, Math.min(gap, 100));
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// A moment on the globe first, so you see where in the world it is
function tourWait(t) {
  if (t.at < 1500) return;
  if (t.flat) {
    if (!t.sights) return;
    t.step = 'slides';
    t.at = 0;
    return;
  }
  if (!t.styled) {
    if (t.at > 9000) tourPhotosOnly(t);
    return;
  }
  const r = globeArea().r;
  Object.assign(t, { step: 'dive', at: calm() ? TOUR_DIVE : 0, from: { zoom: globeZoom(r, t.place.lat), lat: globe.lat }, slow: [] });
  globe.canvas.closest('.radio').classList.add('touring');
  t.credit.hidden = false;
  t.credit.replaceChildren(
    h('a', { href: 'https://cloudless.eox.at', target: '_blank', rel: 'noopener' }, 'EOxCloudless by EOX'),
    ' (contains modified Copernicus Sentinel data 2025), ',
    h('a', { href: 'https://openfreemap.org', target: '_blank', rel: 'noopener' }, 'OpenFreeMap'),
    ' © OpenMapTiles, ',
    h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap'),
    ', hills by Mapzen'
  );
}
function tourDive(t) {
  const k = Math.min(1, t.at / TOUR_DIVE),
    e = easeBoth(k),
    end = t.sights && !t.sights.length ? 12.6 : 15; // nothing listed there, so show the countryside instead
  if (!t.end || k < 0.4) t.end = end;
  const zoom = mix(t.from.zoom, t.end, e),
    seen = Math.max(0, Math.min(1, zoom - TOUR_START));
  if (seen < 1) {
    globe.lat = mix(t.from.lat, t.place.lat, Math.min(1, (zoom - t.from.zoom) / (TOUR_START - t.from.zoom)));
    globe.grow = globeSize(zoom, t.place.lat);
    drawGlobe();
  }
  globe.canvas.style.opacity = seen < 1 ? '' : 0;
  t.box.style.opacity = seen;
  t.cam = { lon: t.place.lon, lat: t.place.lat, zoom, pitch: 62 * easeBoth(Math.max(0, (k - 0.45) / 0.55)), bearing: 25 * Math.max(0, k - 0.5) };
  if (zoom > TOUR_START - 0.6) moveTour(t);
  if (k === 1) {
    t.step = 'round';
    t.at = TOUR_LEG + TOUR_STAY - 2500; // a short look before moving on
    t.stop = -1;
  }
}
function moveTour(t) {
  const c = t.cam;
  t.map.jumpTo({ center: [c.lon, c.lat], zoom: c.zoom, pitch: c.pitch, bearing: c.bearing });
}
// Always turning slowly. Every so often it flies on to the next landmark.
function tourRound(t, gap) {
  if (t.at >= TOUR_LEG + TOUR_STAY && t.sights && t.sights.length) {
    t.at = 0;
    t.stop = (t.stop + 1) % t.sights.length;
    t.leg = { ...t.cam };
    t.shown = false;
    t.card.classList.remove('up');
  }
  if (calm() && t.shown) return;
  if (t.leg) {
    const to = t.sights[t.stop],
      k = calm() ? 1 : Math.min(1, t.at / TOUR_LEG),
      e = easeBoth(k),
      // Further away means going higher on the way
      up = Math.min(2.5, Math.max(0, Math.log2(metresBetween(t.leg, to) / 700)));
    t.cam.lon = mix(t.leg.lon, to.lon, e);
    t.cam.lat = mix(t.leg.lat, to.lat, e);
    t.cam.zoom = mix(t.leg.zoom, 15.6, e) - up * Math.sin(Math.PI * e);
    if (k > 0.75 && !t.shown) {
      t.shown = true;
      tourCard(t, to);
    }
    if (k === 1) t.leg = null;
  }
  if (!calm()) t.cam.bearing += gap * 0.006;
  moveTour(t);
}
// No 3D on this device, so it's the photos alone, bigger
function tourSlides(t) {
  if (!t.sights || !t.sights.length) return;
  if (t.stop >= 0 && t.at < TOUR_STAY) return;
  t.at = 0;
  t.stop = (t.stop + 1) % t.sights.length;
  tourCard(t, t.sights[t.stop]);
}
function tourCard(t, sight) {
  const img = h('img', { alt: sight.name });
  img.onload = () => {
    if (tour !== t || t.sights[t.stop] !== sight) return;
    t.card.hidden = false;
    t.card.classList.toggle('big', !!t.flat);
    t.card.replaceChildren(
      img,
      h('b', null, sight.name),
      sight.about ? h('span', null, sight.about) : '',
      h(
        'a',
        { href: sight.link || 'https://en.wikipedia.org/wiki/' + encodeURIComponent(sight.name), target: '_blank', rel: 'noopener' },
        'Photo: ' + (sight.credit || 'Wikipedia')
      )
    );
    t.card.getBoundingClientRect(); // so it slides in
    t.card.classList.add('up');
    const next = t.sights[(t.stop + 1) % t.sights.length];
    new Image().src = next.photo;
  };
  img.src = sight.photo;
}
