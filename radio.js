// House radio. A minute of a real station from a random place in the world, on a spinning globe or in a
// strip along the bottom of whatever page is open.
// The stations come from Radio Browser, a free public list that needs no key. The time and weather over there
// come from Open-Meteo. The globe's coastline is from Natural Earth (lib/land.json).
'use strict';

const RADIO_KEY = 'homebase-radio'; // globe or strip, whichever was used last on this device
const RADIO_SERVERS = ['de1', 'fi1', 'all', 'at1', 'de2'].map(s => `https://${s}.api.radio-browser.info`);
const RADIO_MINUTE = 60;
const RADIO_TRIES = 10;

let radio = null, // what's on: { station, playing, until, stay }
  radioNext = '', // asked for out loud, so it starts when the conversation ends
  radioList = [],
  radioServer = RADIO_SERVERS[0],
  radioHeard = [], // countries already visited, so it keeps moving
  radioLast = null, // where the globe was left
  radioWay = 'globe';
const radioAudio = new Audio();
try {
  radioWay = localStorage.getItem(RADIO_KEY) === 'strip' ? 'strip' : 'globe';
} catch (e) {
  /* storage is blocked */
}
function setRadioWay(way) {
  radioWay = way;
  try {
    localStorage.setItem(RADIO_KEY, way);
  } catch (e) {
    /* works until the page is closed */
  }
}

/* ----- Finding a station ----- */
async function quickJson(url, ms = 9000) {
  const stop = new AbortController(),
    timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error('Answered ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}
// The list is written by the public, so anything that can't play here or has no real place is left out
function usableStation(s) {
  const url = s.url_resolved || s.url || '',
    lat = s.geo_lat,
    lon = s.geo_long;
  return (
    url.startsWith('https://') && // the browser blocks anything else
    /^(MP3|AAC\+?)$/i.test(s.codec || '') &&
    !s.hls &&
    !s.ssl_error &&
    s.lastcheckok !== 0 &&
    /^[A-Z]{2}$/i.test(s.countrycode || '') &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    (lat || lon)
  );
}
async function loadStations() {
  const ask = '/json/stations/search?hidebroken=true&is_https=true&has_geo_info=true&order=random&limit=300';
  for (const server of [radioServer, ...RADIO_SERVERS.filter(s => s !== radioServer)]) {
    try {
      const list = (await quickJson(server + ask)).filter(usableStation);
      if (!list.length) continue;
      radioServer = server;
      return list.map(tidyStation);
    } catch (e) {
      /* that one is down, so try the next */
    }
  }
  return [];
}
const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();
function tidyStation(s) {
  const code = s.countrycode.toUpperCase();
  let country = oneLine(s.country);
  try {
    country = new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || country;
  } catch (e) {
    /* an older browser, or a made-up code */
  }
  const area = oneLine(s.state);
  return {
    id: s.stationuuid,
    name: short(oneLine(s.name).replace(/^[^\p{L}\p{N}]+/u, '') || 'A station with no name', 44),
    place: (area && area.length < 28 && area.toLowerCase() !== country.toLowerCase() ? area + ', ' : '') + country,
    country,
    code,
    url: s.url_resolved || s.url,
    lat: s.geo_lat,
    lon: s.geo_long
  };
}
// Picks the country first. Otherwise it would nearly always be Germany or America, which have the most stations.
function pickStation() {
  let codes = [...new Set(radioList.map(s => s.code))];
  const fresh = codes.filter(c => !radioHeard.includes(c));
  if (fresh.length) codes = fresh;
  else radioHeard = [];
  const code = codes[Math.floor(Math.random() * codes.length)],
    there = radioList.filter(s => s.code === code),
    one = there[Math.floor(Math.random() * there.length)];
  radioList = radioList.filter(s => s !== one);
  return one;
}

/* ----- Playing ----- */
// A tenth of a second of nothing. The iPad only lets a sound start later if it was first started by a tap.
const SILENCE = (() => {
  const bytes = new Uint8Array(44 + 800).fill(128),
    v = new DataView(bytes.buffer);
  [...'RIFF'].forEach((c, i) => (bytes[i] = c.charCodeAt(0)));
  v.setUint32(4, 836, true);
  [...'WAVEfmt '].forEach((c, i) => (bytes[8 + i] = c.charCodeAt(0)));
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  [...'data'].forEach((c, i) => (bytes[36 + i] = c.charCodeAt(0)));
  v.setUint32(40, 800, true);
  return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...bytes));
})();
function readySound() {
  radioAudio.src = SILENCE;
  radioAudio.play().catch(() => {});
}
// Says 'on', 'dead', or 'blocked' if the browser wants a tap first
function tryStation(s) {
  return new Promise(done => {
    const end = how => {
      clearTimeout(timer);
      radioAudio.removeEventListener('timeupdate', going);
      radioAudio.removeEventListener('error', dead);
      done(how);
    };
    const going = () => radioAudio.currentTime > 0.1 && end('on'),
      dead = () => end('dead'),
      timer = setTimeout(dead, 8000);
    radioAudio.src = s.url;
    radioAudio.addEventListener('timeupdate', going);
    radioAudio.addEventListener('error', dead);
    radioAudio.play().catch(e => end(e.name === 'NotAllowedError' ? 'blocked' : 'dead'));
  });
}
const audioKind = type => {
  // So it plays at full volume and ignores the mute switch, where the iPad lets a page ask for that
  if (navigator.audioSession) navigator.audioSession.type = type;
};

async function startRadio(stay = false) {
  if (recording) hangUp();
  stopReading();
  if (window.speechSynthesis) speechSynthesis.cancel();
  readySound(); // before anything is waited for, while it still counts as your tap
  const mine = (radio = { station: null, playing: false, stay, until: 0 });
  wakeScreen();
  say('');
  showRadio();
  for (let i = 0; i < RADIO_TRIES; i++) {
    if (!radioList.length) radioList = await loadStations();
    if (radio !== mine) return;
    if (!radioList.length) return failRadio('I could not reach the list of stations. Check the Wi-Fi and try again.');
    const s = pickStation(),
      how = await tryStation(s);
    if (radio !== mine) return;
    if (how === 'blocked') return failRadio('The sound needs a tap first. Tap Radio.');
    if (how === 'on') return playing(mine, s);
  }
  failRadio('Every station I tried was off the air. Try again.');
}
function playing(mine, s) {
  Object.assign(mine, { station: s, playing: true, until: Date.now() + RADIO_MINUTE * 1000, heardAt: Date.now(), at: 0 });
  radioLast = s;
  radioHeard.push(s.code);
  quietEar(); // or the microphone would listen to the radio, and the iPad turns the sound down while it's open
  audioKind('playback');
  if (navigator.mediaSession && window.MediaMetadata)
    navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: s.place, album: 'House radio' });
  showRadio();
  // Radio Browser asks apps to count a play, which is how it knows which stations still work
  fetch(`${radioServer}/json/url/${encodeURIComponent(s.id)}`).catch(() => {});
  quickJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&current=temperature_2m,weather_code&timezone=auto`
  )
    .then(j => {
      s.offset = j.utc_offset_seconds;
      s.weather = `${Math.round(j.current.temperature_2m)}° and ${skyName(j.current.weather_code)}`;
      if (radio === mine) tickRadio();
    })
    .catch(() => {});
}
function stopRadio(why = '') {
  if (!radio) return;
  radio = null;
  radioAudio.pause();
  radioAudio.removeAttribute('src');
  radioAudio.load(); // or it carries on downloading
  audioKind('auto');
  if (navigator.mediaSession) navigator.mediaSession.metadata = null;
  if (why) say(why);
  showRadio();
  wakeEar();
}
const failRadio = why => stopRadio(why);
function stayOn() {
  if (!radio) return;
  radio.stay = true;
  showRadio();
}
// Tells night mode to leave the screen on. If you've asked it to stay on, the screen can still go black.
const radioBusy = () => !!radio && !radio.stay;

function timeThere(s) {
  if (!Number.isFinite(s.offset)) return '';
  const d = new Date(Date.now() + s.offset * 1000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} there`;
}
function radioLeft() {
  const n = Math.max(0, Math.ceil((radio.until - Date.now()) / 1000));
  return `${Math.floor(n / 60)}:${pad(n % 60)}`;
}
function tickRadio() {
  if (!radio || !radio.playing) return;
  const s = radio.station;
  if (!radio.stay && Date.now() >= radio.until) return stopRadio(`That was ${s.name}, ${s.place}.`);
  if (radioAudio.currentTime !== radio.at) {
    radio.at = radioAudio.currentTime;
    radio.heardAt = Date.now();
  } else if (radioAudio.paused && !radioAudio.ended && !radioAudio.error) return stopRadio(); // a call, or the keyboard's pause key
  else if (Date.now() - radio.heardAt > 10000 || radioAudio.ended || radioAudio.error) return startRadio(radio.stay); // it dropped out
  document.querySelectorAll('.radio-left').forEach(el => (el.textContent = radio.stay ? 'Staying on' : radioLeft() + (el.dataset.word || '')));
  document.querySelectorAll('.radio-there').forEach(el => (el.textContent = [timeThere(s), s.weather].filter(Boolean).join(', ')));
}
setInterval(tickRadio, 500);

/* ----- The strip ----- */
const radioButton = (text, onclick, solid) => h('button', { className: solid ? 'solid' : 'quiet', onclick }, text);
const radioBars = () => {
  const bars = h('span', { className: 'radio-bars' + (radio && radio.playing ? ' on' : '') });
  bars.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 16; i++) {
    const b = h('i');
    b.style.setProperty('--d', `${((i * 37) % 11) / -8}s`);
    b.style.setProperty('--t', `${0.7 + ((i * 53) % 7) / 10}s`);
    bars.append(b);
  }
  return bars;
};
function showRadio() {
  drawWake();
  const strip = $('strip'),
    here = route().page === 'radio';
  strip.hidden = !radio || here;
  if (here) globePanel();
  if (strip.hidden) return strip.replaceChildren();
  const s = radio.station;
  strip.replaceChildren(
    radioBars(),
    h(
      'div',
      { className: 'strip-text' },
      h('b', null, radio.playing ? s.name : 'Finding a station'),
      radio.playing
        ? h('span', null, s.place, ' ', h('span', { className: 'radio-there' }))
        : h('span', null, 'Somewhere in the world')
    ),
    radio.playing ? h('span', { className: 'radio-left' }) : '',
    h(
      'div',
      { className: 'strip-acts' },
      radio.playing && !radio.stay ? radioButton('Stay on', stayOn) : null,
      radio.playing ? radioButton('Another', () => startRadio(radio && radio.stay)) : null,
      radioButton('Globe', () => {
        setRadioWay('globe');
        go('radio');
      }),
      radioButton('Stop', () => stopRadio())
    )
  );
  tickRadio();
}

/* ----- The globe ----- */
const RAD = Math.PI / 180;
let land = null, // each coastline as points on a ball
  globe = null; // the one on the page now
async function loadLand() {
  if (land) return;
  const rings = await (await fetch('lib/land.json')).json();
  land = rings.map(flat => {
    const out = new Float32Array((flat.length / 2) * 3);
    for (let i = 0; i < flat.length / 2; i++) out.set(onBall(flat[i * 2 + 1], flat[i * 2]), i * 3);
    return out;
  });
}
const onBall = (lat, lon) => [
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lon * RAD)
];
const GRID = [];
for (let lon = 0; lon < 180; lon += 30)
  GRID.push(Array.from({ length: 73 }, (_, i) => onBall(i * 5, lon))); // up one side and down the other
for (let lat = -60; lat <= 60; lat += 30) GRID.push(Array.from({ length: 73 }, (_, i) => onBall(lat, i * 5)));

// The part of the page the globe has to itself. The rest is for the writing.
function globeArea() {
  const box = globe.canvas.parentElement,
    pageW = box.clientWidth,
    pageH = box.clientHeight,
    a = isWide()
      ? { x: 14, y: 22, w: pageW * 0.6 - 14, h: pageH - 22 }
      : { x: 0, y: 10, w: pageW, h: Math.max(120, pageH - globe.panel.offsetHeight - 10) };
  return { ...a, pageW, pageH, r: Math.min(a.w, a.h) / 2 - 14 };
}
function drawGlobe() {
  const { canvas, lat, lon } = globe,
    box = canvas.parentElement,
    w = box.clientWidth,
    ht = box.clientHeight,
    scale = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !ht) return;
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(ht * scale)) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(ht * scale);
  }
  const c = canvas.getContext('2d'),
    area = globeArea(),
    r = globe.grow || area.r, // the tour makes it bigger as it dives in
    cx = area.x + area.w / 2,
    cy = area.y + area.h / 2,
    [sinA, cosA, sinB, cosB] = [Math.sin(lon * RAD), Math.cos(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD)];
  // Turns a point on the ball to face you: x across, y down, z towards you
  const turn = (x, y, z) => {
    const x1 = x * cosA - z * sinA,
      z1 = x * sinA + z * cosA;
    return [x1, -(y * cosB - z1 * sinB), y * sinB + z1 * cosB];
  };
  const night = document.body.classList.contains('night');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, ht);
  c.globalAlpha = night ? 0.5 : 1;
  const sea = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  sea.addColorStop(0, '#1a4668');
  sea.addColorStop(1, '#0b1a2b');
  c.fillStyle = sea;
  c.beginPath();
  c.arc(cx, cy, r, 0, 7);
  c.fill();

  c.beginPath();
  for (const ring of land || []) {
    const pts = [];
    let seen = false;
    for (let i = 0; i < ring.length; i += 3) {
      const p = turn(ring[i], ring[i + 1], ring[i + 2]);
      if (p[2] > 0) seen = true;
      pts.push(p);
    }
    if (!seen) continue;
    pts.forEach(([x, y, z], i) => {
      // Coast round the back is pushed out to the edge
      const k = z > 0 ? r : r / Math.hypot(x, y);
      if (i) c.lineTo(cx + x * k, cy + y * k);
      else c.moveTo(cx + x * k, cy + y * k);
    });
    c.closePath();
  }
  c.fillStyle = '#2f6e57';
  c.fill('evenodd');

  c.beginPath();
  for (const line of GRID) {
    let down = false;
    for (const p of line) {
      const [x, y, z] = turn(...p);
      if (z <= 0) down = false;
      else if (down) c.lineTo(cx + x * r, cy + y * r);
      else {
        c.moveTo(cx + x * r, cy + y * r);
        down = true;
      }
    }
  }
  c.strokeStyle = 'rgba(124,196,255,.16)';
  c.lineWidth = 1;
  c.stroke();
  c.beginPath();
  c.arc(cx, cy, r, 0, 7);
  c.strokeStyle = 'rgba(124,196,255,.55)';
  c.lineWidth = 1.5;
  c.stroke();

  const pin = globe.pin,
    s = globe.landed && globe.target;
  pin.hidden = !s || (globe.grow > 0 && !radio);
  if (!s) return;
  const [x, y] = turn(...onBall(s.lat, s.lon)),
    px = cx + x * r,
    py = cy + y * r;
  pin.style.transform = `translate(${px}px, ${py}px)`;
  const name = globe.panel.querySelector('h1');
  if (!name || !isWide() || globe.grow) return;
  const a = canvas.getBoundingClientRect(),
    b = name.getBoundingClientRect();
  c.beginPath();
  c.moveTo(px, py);
  c.lineTo(b.left - a.left - 12, Math.min(ht - 4, Math.max(4, b.top + b.height / 2 - a.top)));
  c.strokeStyle = getComputedStyle(document.body).getPropertyValue('--first');
  c.lineWidth = 2;
  c.stroke();
}
// Only runs while it's turning. Once it has landed the page is still, which is easier on an old iPad.
function spinGlobe(now) {
  const g = globe;
  if (!g || !g.canvas.isConnected) return;
  if (!g.target && !radio) return void (g.frame = 0);
  const gap = Math.min(50, now - (g.last || now));
  g.last = now;
  if (g.target) {
    if (!g.from) {
      // At least one more full turn, the way it was already going
      const way = (((g.target.lon - g.lon) % 360) + 360) % 360;
      g.from = { lat: g.lat, lon: g.lon, by: way + (way < 200 ? 360 : 0), at: now };
    }
    const t = Math.min(1, (now - g.from.at) / 2600),
      ease = 1 - (1 - t) ** 3;
    g.lon = g.from.lon + g.from.by * ease;
    g.lat = g.from.lat + (g.target.lat * 0.75 - g.from.lat) * ease;
    if (t === 1) g.landed = true;
    if (g.landed && radio && radio.playing) startTour(radio.station);
  } else g.lon += gap * 0.28;
  drawGlobe();
  g.frame = g.landed ? 0 : requestAnimationFrame(spinGlobe);
}
function turnTo(target) {
  stopTour();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  Object.assign(globe, { target, from: null, landed: false });
  if (target && still) {
    Object.assign(globe, { lat: target.lat * 0.75, lon: target.lon, landed: true });
    drawGlobe();
    if (radio && radio.playing) startTour(target);
    return;
  }
  if (still) return drawGlobe();
  if (!globe.frame) {
    globe.last = 0;
    globe.frame = requestAnimationFrame(spinGlobe);
  }
}

function globePanel() {
  if (!globe || !globe.panel.isConnected) return;
  const s = radio && radio.station,
    along = radioButton('Along the bottom', () => {
      setRadioWay('strip');
      if (!radio) startRadio();
      go('home');
    });
  if (!radio)
    globe.panel.replaceChildren(
      h('span', { className: 'soft' }, radioLast ? 'That was' : 'House radio'),
      h('h1', null, radioLast ? radioLast.name : 'Somewhere in the world'),
      h('p', { className: 'soft' }, radioLast ? radioLast.place : 'A minute of a real station from a random place.'),
      h('div', { className: 'row' }, radioButton(radioLast ? 'Spin again' : 'Spin', () => startRadio(), true), along)
    );
  else if (!radio.playing)
    globe.panel.replaceChildren(
      h('span', { className: 'soft' }, 'House radio'),
      h('h1', null, 'Finding a station'),
      radioBars(),
      h('div', { className: 'row' }, radioButton('Stop', () => stopRadio()))
    );
  else {
    const left = h('b', { className: 'radio-left' });
    left.dataset.word = ' left';
    globe.panel.replaceChildren(
      h('span', { className: 'soft' }, 'Now playing'),
      h('h1', null, s.name),
      h('p', { className: 'soft' }, s.place, h('br'), h('span', { className: 'radio-there' })),
      radioBars(),
      left,
      h(
        'div',
        { className: 'row' },
        radio.stay ? radioButton('Stop', () => stopRadio(), true) : radioButton('Stay on', stayOn, true),
        radioButton('Another', () => startRadio(radio && radio.stay)),
        radio.stay ? null : radioButton('Stop', () => stopRadio()),
        along
      )
    );
  }
  tickRadio();
  // The first draw of the page, or the station changed
  const target = radio ? s : radioLast;
  if (globe.target !== target || (!target && radio && !globe.frame)) turnTo(target);
  else {
    if (!radio) stopTour(true);
    drawGlobe();
  }
}
function drawRadio(view) {
  const canvas = h('canvas'),
    pin = h('span', { className: 'radio-pin', hidden: true }),
    panel = h('div', { className: 'radio-panel' }),
    old = radio ? radio.station : radioLast;
  canvas.setAttribute('aria-hidden', 'true');
  view.append(
    h(
      'div',
      { className: 'radio' },
      h('button', { className: 'quiet radio-home', onclick: () => go('home') }, '‹ Home'),
      h('div', { className: 'radio-globe' }, canvas, pin),
      panel
    )
  );
  stopTour();
  if (globe) {
    cancelAnimationFrame(globe.frame);
    globe.watch.disconnect();
  }
  // Starts over Ireland, or where it already is
  globe = { canvas, pin, panel, lat: old ? old.lat * 0.75 : 40, lon: old ? old.lon : -8, target: old, landed: !!old, from: null, frame: 0 };
  globe.watch = new ResizeObserver(() => {
    drawGlobe();
    if (tour && tour.map) tourPadding(tour);
  });
  globe.watch.observe(canvas.parentElement);
  showRadio();
  if (radio && radio.playing && old) startTour(old); // it was already on, along the bottom
  loadLand().then(drawGlobe, () => {});
}
window.addEventListener('hashchange', () => {
  if (route().page !== 'radio') stopTour();
  showRadio();
});

/* ----- The button and what you can say ----- */
function openRadio(way) {
  if (way) setRadioWay(way);
  if (!radio) startRadio();
  if (radioWay === 'globe') {
    if (route().page !== 'radio') go('radio');
  } else if (route().page === 'radio') go('home');
}
$('toRadio').onclick = () => {
  if (radio) setRadioWay('globe'); // it's on already, so show where it is
  openRadio();
};
function radioCommand(l) {
  if (radio && /^(?:stop|turn off|switch off)(?: (?:the |this )?(?:radio|music|station))?$|^radio off$/.test(l)) {
    stopRadio();
    return 'Radio off.';
  }
  if (radio && /^(?:stay on|(?:keep|leave) (?:it|this|the radio) on)$/.test(l)) {
    stayOn();
    return '';
  }
  const m =
    l.match(
      /^(?:(?:play|start|open|show|put on|turn on)(?: me)? )?(?:the |a |some )?(?:(?:house|world|random) )?radio(?: station)?(?: (?:on|in|along|at) the)?(?: (globe|strip|bottom))?$/
    ) || l.match(/^(?:play |another |next |play another |a random )(?:random )?station$/);
  if (!m) return null;
  const way = m[1] ? (m[1] === 'globe' ? 'globe' : 'strip') : '';
  if (recording) {
    radioNext = way || radioWay; // plays when you've stopped talking to each other
    return 'Here is a minute of radio from somewhere in the world.';
  }
  if (radio) startRadio(radio.stay);
  openRadio(way);
  return '';
}
