// The tour. Once the radio's globe has landed it dives down to the place, then flies round it in 3D while the
// station plays, stopping at landmarks with a real photo of each.
// All of it is free and needs no key: satellite pictures from Esri close up and EOX from high up, hills from
// Mapzen's terrain tiles, buildings from OpenFreeMap (OpenStreetMap), and landmarks and photos from Wikipedia.
// MapLibre draws it (lib/maplibre-gl.js). Esri's pictures are free for personal use only, not for a business.
//
// An old iPad may not keep up, so it times itself. If it's too slow it leaves out the hills, then draws less
// finely, then leaves out the buildings, then the flying, and remembers that for next time.
'use strict';

const TOUR_KEY = 'homebase-tour-level';
const TOUR_DIVE = 8000,
  TOUR_LEG = 3500, // flying from one landmark to the next
  TOUR_STAY = 7500; // circling it
const TOUR_START = 3; // the zoom where the satellite pictures begin to show through the globe
// 4: everything. 3: no hills. 2: not as finely drawn either. 1: no buildings either. 0: photos only.
let tourLevel = 4,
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
// Goes down to about half a metre in most towns. Where it has nothing that close it answers "not found", because
// of blankTile, and the map keeps the next best picture.
const SHARP = 'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false';
const SHARP_FROM = 10;
const tourRatio = () => Math.min(window.devicePixelRatio || 1, tourLevel > 2 ? 2 : 1.25);
// On a sharp screen, each picture is drawn at half the size, so there are four times as many dots in it
const tourTile = () => (tourRatio() > 1.4 ? 128 : 256);
const tourStyle = level => ({
  version: 8,
  sources: {
    photo: {
      type: 'raster',
      tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'],
      tileSize: tourTile(),
      maxzoom: 14
    },
    sharp: { type: 'raster', tiles: [SHARP], tileSize: tourTile(), minzoom: SHARP_FROM, maxzoom: 18 },
    homes: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, maxzoom: 15, tolerance: 0.1, buffer: 32 },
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
    {
      id: 'sharp',
      type: 'raster',
      source: 'sharp',
      minzoom: SHARP_FROM,
      paint: { 'raster-fade-duration': 200, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], SHARP_FROM, 0, SHARP_FROM + 1.5, 1] }
    },
    // Only shown if the sharp pictures don't come, because the others go soft close up
    {
      id: 'water',
      type: 'fill',
      source: 'osm',
      'source-layer': 'water',
      minzoom: 12,
      layout: { visibility: 'none' },
      paint: { 'fill-color': '#1d4a66', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14.5, 0.75] }
    },
    {
      id: 'streets',
      type: 'line',
      source: 'osm',
      'source-layer': 'transportation',
      minzoom: 13,
      layout: { visibility: 'none' },
      filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'], true, false],
      paint: {
        'line-color': '#f3e3c3',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 0.4],
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.5, 17, ['match', ['get', 'class'], 'minor', 4, 10]]
      }
    },
    ...(level > 1
      ? [
          // Never seen. It's here so the outlines get loaded, and paintHomes colours them in.
          { id: 'outlines', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 14, paint: { 'fill-opacity': 0 } },
          {
            id: 'homes',
            type: 'fill-extrusion',
            source: 'homes',
            minzoom: 13.5,
            paint: {
              'fill-extrusion-color': ['get', 'colour'],
              'fill-extrusion-base': ['get', 'base'],
              'fill-extrusion-height': ['get', 'top'],
              'fill-extrusion-vertical-gradient': true
            }
          }
        ]
      : [])
  ]
});

/* ----- Buildings, each in the colour of its own roof in the satellite picture ----- */
const HOMES_ZOOM = 16, // the pictures the colours are read from, about 2 metres a dot
  HOMES_MOST = 3500;
const tileAt = (lon, lat, z) => [
  ((lon + 180) / 360) * 2 ** z,
  ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * 2 ** z
];
const sharpUrl = (z, x, y) => SHARP.replace('{z}', z).replace('{x}', x).replace('{y}', y);
function loadPicture(url) {
  return new Promise(done => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    setTimeout(() => done(null), 6000);
    img.src = url;
  });
}
// The dots of one picture, or null if there isn't one
function roofPicture(t, x, y) {
  const key = x + '/' + y;
  if (!t.roofs.has(key))
    t.roofs.set(
      key,
      loadPicture(sharpUrl(HOMES_ZOOM, x, y)).then(img => {
        if (!img) return null;
        const c = h('canvas', { width: 256, height: 256 }),
          pen = c.getContext('2d', { willReadFrequently: true });
        pen.drawImage(img, 0, 0, 256, 256);
        const { data } = pen.getImageData(0, 0, 256, 256);
        c.width = 0; // the iPad only allows so much canvas at once
        return data;
      })
    );
  return t.roofs.get(key);
}
// The middle of the roof and part of the way to each corner, so one chimney or shadow doesn't decide it
async function roofColour(t, ring, mid) {
  const sum = [0, 0, 0],
    every = Math.max(1, Math.floor(ring.length / 6));
  let n = 0;
  const spots = [mid];
  for (let i = 0; i < ring.length; i += every) spots.push([mix(mid[0], ring[i][0], 0.5), mix(mid[1], ring[i][1], 0.5)]);
  for (const [lon, lat] of spots) {
    const [x, y] = tileAt(lon, lat, HOMES_ZOOM),
      data = await roofPicture(t, Math.floor(x), Math.floor(y));
    if (!data) continue;
    const at = (Math.floor((y % 1) * 256) * 256 + Math.floor((x % 1) * 256)) * 4;
    for (let c = 0; c < 3; c++) sum[c] += data[at + c];
    n++;
  }
  // A bit lighter, since the light on the 3D shape darkens it again
  return n ? `rgb(${sum.map(c => Math.min(255, Math.round((c / n) * 1.12 + 12))).join(',')})` : '#c4bbab';
}
// Runs now and then while it flies, for the buildings that have come into view since last time
async function paintHomes(t) {
  if (t.painting || !t.map.getLayer('homes') || t.cam.zoom < 13.8) return;
  t.painting = true;
  if (t.roofs.size > 80) t.roofs.clear();
  try {
    const here = [t.cam.lon, t.cam.lat],
      far = b => Math.hypot((b.mid[0] - here[0]) * Math.cos(here[1] * RAD), b.mid[1] - here[1]),
      fresh = [];
    for (const f of t.map.querySourceFeatures('osm', { sourceLayer: 'building', filter: ['!', ['has', 'hide_3d']] })) {
      const shapes = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [],
        top = f.properties.render_height || 5,
        base = f.properties.render_min_height || 0;
      for (const rings of shapes) {
        const ring = rings[0],
          key = [ring.length, top, base, ring[0][0].toFixed(5), ring[0][1].toFixed(5)].join();
        if (t.homes.has(key)) continue;
        const mid = [0, 1].map(i => ring.reduce((sum, p) => sum + p[i], 0) / ring.length),
          one = { key, rings, top, base, mid };
        if (far(one) < 0.025) fresh.push(one); // about 3 km
      }
    }
    if (!fresh.length) return;
    fresh.sort((a, b) => far(a) - far(b)).splice(HOMES_MOST);
    const colours = await Promise.all(fresh.map(b => roofColour(t, b.rings[0], b.mid)));
    if (tour !== t || !t.map || !t.map.getSource('homes')) return;
    fresh.forEach((b, i) =>
      t.homes.set(b.key, {
        mid: b.mid,
        shape: {
          type: 'Feature',
          properties: { colour: colours[i], top: b.top, base: b.base },
          geometry: { type: 'Polygon', coordinates: b.rings }
        }
      })
    );
    if (t.homes.size > HOMES_MOST) {
      const near = [...t.homes].sort((a, b) => far(a[1]) - far(b[1]));
      t.homes = new Map(near.slice(0, HOMES_MOST));
    }
    t.map.getSource('homes').setData({ type: 'FeatureCollection', features: [...t.homes.values()].map(b => b.shape) });
  } catch (e) {
    /* the map was taken down in the middle of it */
  } finally {
    t.painting = false;
  }
}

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
    pixelRatio: tourRatio(),
    fadeDuration: 0,
    maxTileCacheSize: 60,
    renderWorldCopies: true
  });
  t.map = map;
  t.box.querySelector('canvas').setAttribute('aria-hidden', 'true');
  map.on('error', () => {}); // a missing tile leaves a gap, and that's fine
  map.on('data', e => e.sourceId === 'sharp' && e.tile && e.tile.state === 'loaded' && (t.sharp = true));
  map.on('webglcontextlost', () => tour === t && tourPhotosOnly(t));
  tourPadding(t);
  map.once('style.load', () => {
    if (tour !== t) return;
    if (tourLevel > 3) map.setTerrain({ source: 'hills', exaggeration: 1.25 });
    t.styled = true;
  });
}

/* ----- Flying ----- */
const easeBoth = x => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);
const mix = (a, b, k) => a + (b - a) * k;
// How big the globe has to be to match the map at a zoom, and the other way round
const globeSize = (zoom, lat) => (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos(lat * RAD);
const globeZoom = (r, lat) => Math.log2((r * 2 * Math.PI * Math.cos(lat * RAD)) / 512);

// Gets the pictures of where it's going before it's there, so it lands on something sharp
function fetchAhead(at, from, to) {
  for (let z = from; z <= to; z++) {
    const [x, y] = tileAt(at.lon, at.lat, z).map(n => Math.round(n)); // the four that meet nearest to it
    for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) loadPicture(sharpUrl(z, x + i, y + j));
  }
}
function startTour(s) {
  stopTour();
  if (!globe || !globe.canvas.isConnected) return;
  const box = h('div', { className: 'tour-map' }),
    card = h('div', { className: 'tour-card', hidden: true }),
    credit = h('p', { className: 'tour-credit', hidden: true });
  globe.pin.before(box);
  globe.pin.after(card, credit);
  const place = { lat: Math.max(-80, Math.min(80, s.lat)), lon: s.lon, name: s.place };
  const t = (tour = { place, box, card, credit, sights: null, map: null, styled: false, at: 0, step: 'wait', stop: -1, slow: [], frame: 0, last: 0, sharp: false, homes: new Map(), roofs: new Map(), painted: 0 });
  findSights(s)
    .catch(() => [])
    .then(list => {
      t.sights = list;
      if (tour === t && !t.flat && list.length) fetchAhead(list[0], 16, 18);
    });
  if (tourLevel > 0) fetchAhead(place, SHARP_FROM, 17);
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
  if (tourLevel === 3) t.map.setTerrain(null);
  else if (tourLevel === 2) t.map.setPixelRatio(tourRatio());
  else if (tourLevel === 1 && t.map.getLayer('homes')) {
    t.map.removeLayer('homes');
    t.map.removeLayer('outlines');
  }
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
  if (now - t.painted > 1200) {
    t.painted = now;
    paintHomes(t);
  }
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
    'Powered by ',
    h('a', { href: 'https://www.esri.com', target: '_blank', rel: 'noopener' }, 'Esri'),
    ' (Esri, Vantor, Earthstar Geographics and the GIS User Community), ',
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
    end = t.sights && !t.sights.length ? 12.6 : 15.4; // nothing listed there, so show the countryside instead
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
  if (k > 0.9 && !t.sharp) for (const id of ['water', 'streets']) t.map.setLayoutProperty(id, 'visibility', 'visible');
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
    if (t.sights.length > 1) fetchAhead(t.sights[(t.stop + 1) % t.sights.length], 16, 18);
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
    t.cam.zoom = mix(t.leg.zoom, t.sharp ? 16.3 : 15.6, e) - up * Math.sin(Math.PI * e);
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
