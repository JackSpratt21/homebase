// The window. It looks out at a real place somewhere on Earth, with the real time and weather there.
// Nothing outside it is drawn. Where a live camera is free to use, it's that, and it keeps up with it. Where there
// isn't one, it's a real photo of the place, and it says so. The places are in views.js.
// The place kept here belongs to one device, so it's apart from the notes and never synced.
'use strict';

const WIN_KEY = 'homebase-window';
const WIN_MOVE = 60 * 60000, // a new place every hour, unless I asked to stay
  WIN_FRESH = 5 * 60000, // how often it looks at the camera again
  WIN_WAIT = 15000; // how long a picture gets to load
let win = { id: '', at: 0, stay: false, seen: [] },
  winNow = null, // the one on the page now
  winWeather = {}; // by place, for a quarter of an hour
try {
  win = { ...win, ...JSON.parse(localStorage.getItem(WIN_KEY)) };
} catch (e) {
  /* first run, or storage is blocked */
}
function saveWin() {
  try {
    localStorage.setItem(WIN_KEY, JSON.stringify(win));
  } catch (e) {
    /* works until the page is closed */
  }
}

/* ----- Where to look ----- */
// Prefers somewhere it's daytime, and a live camera two times out of three
function winPick(not = []) {
  const now = new Date(),
    fresh = VIEWS.filter(v => !not.includes(v.id) && !win.seen.includes(v.id)),
    left = fresh.length ? fresh : VIEWS.filter(v => !not.includes(v.id)),
    lit = left.filter(v => jarSun(now, v) > (v.live ? -2 : 4)),
    live = lit.filter(v => v.live),
    photos = lit.filter(v => !v.live),
    from = live.length && (!photos.length || Math.random() < 0.67) ? live : photos.length ? photos : left;
  return from[Math.floor(Math.random() * from.length)];
}
const winView = () => VIEWS.find(v => v.id === win.id);
function winGo(view) {
  win.id = view.id;
  win.at = Date.now();
  win.seen = [view.id, ...win.seen.filter(id => id !== view.id)].slice(0, Math.floor(VIEWS.length / 2));
  saveWin();
}
const winTime = v => new Date().toLocaleTimeString('en-IE', { timeZone: v.zone, hour: 'numeric', minute: '2-digit', hour12: false });

async function winSky(v) {
  const had = winWeather[v.id];
  if (had && Date.now() - had.at < 15 * 60000) return had;
  const r = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${v.lat}&longitude=${v.lon}&current=temperature_2m,weather_code,wind_speed_10m`
  );
  if (!r.ok) throw new Error('Open-Meteo answered ' + r.status);
  const c = (await r.json()).current;
  if (!Number.isFinite(c.temperature_2m) || !Number.isFinite(c.weather_code)) throw new Error('No reading');
  const dry = c.weather_code <= 3;
  return (winWeather[v.id] = {
    at: Date.now(),
    temp: Math.round(c.temperature_2m),
    sky: dry && c.wind_speed_10m >= 35 ? 'windy' : dry && c.wind_speed_10m < 4 ? 'still' : skyName(c.weather_code)
  });
}

/* ----- The picture ----- */
function winLoad(src) {
  return new Promise((ok, no) => {
    const img = h('img', { alt: '', draggable: false }),
      timer = setTimeout(() => no(new Error('Too slow')), WIN_WAIT);
    img.onload = () => {
      clearTimeout(timer);
      if (img.naturalWidth > 200) ok(img);
      else no(new Error('Not a picture'));
    };
    img.onerror = () => {
      clearTimeout(timer);
      no(new Error('No picture'));
    };
    img.src = src;
  });
}
// The time on the end is so a live picture isn't an old copy
const winSrc = v => (v.live ? `${v.src}?t=${Math.floor(Date.now() / 60000)}` : v.src);
function winShow(w, img) {
  const old = [...w.glass.querySelectorAll('img')];
  img.className = 'coming';
  w.glass.prepend(img);
  // Fades in on top of the old one, which goes once it's covered
  for (const o of old) w.glass.prepend(o);
  requestAnimationFrame(() => requestAnimationFrame(() => (img.className = '')));
  setTimeout(() => old.forEach(o => o.remove()), 1600);
}
function winWords(w, v) {
  const s = winWeather[v.id];
  w.where.textContent = `${v.name}. ${winTime(v)} there${s ? `, ${s.temp}° and ${s.sky}` : ''}`;
  w.kind.textContent = v.live ? 'Live camera.' : `A real photo${v.when ? ` from ${v.when}` : ''}, not live.`;
  w.credit.textContent = v.credit;
  w.credit.href = w.glass.href = v.link;
  w.glass.setAttribute('aria-label', `${v.name}. Open where the picture comes from`);
  w.stay.textContent = win.stay ? 'Stop staying here' : 'Stay here';
}
// Somewhere new, or the same place again if there's a view
async function winOpen(view) {
  const w = winNow;
  if (!w || w.busy) return;
  w.busy = true;
  w.under.classList.add('looking');
  const missed = [];
  let v = view || winPick();
  while (v && missed.length < 6) {
    try {
      const img = await winLoad(winSrc(v));
      if (w !== winNow) return;
      if (win.id !== v.id || !win.at) winGo(v);
      w.view = v;
      w.loaded = Date.now();
      winShow(w, img);
      winWords(w, v);
      winSky(v).then(
        () => w === winNow && w.view === v && winWords(w, v),
        () => {}
      );
      break;
    } catch (e) {
      if (w !== winNow) return;
      missed.push(v.id);
      // A camera that's down is no reason to leave a place I asked to stay in
      if (w.view === v) break;
      v = winPick(missed);
    }
  }
  w.busy = false;
  w.under.classList.remove('looking');
  if (missed.length && !view && w.view && !missed.includes(w.view.id) && w.view !== v) say('Nowhere else would open just now. Try again in a minute.');
  if (!w.view) {
    w.where.textContent = 'It can’t see out just now';
    w.kind.textContent = 'Check the Wi-Fi, then try somewhere else.';
  }
}
function winTick() {
  const w = winNow;
  if (!w || document.hidden || w.busy) return;
  if (!w.glass.isConnected) return (winNow = null);
  if (!w.view) return Date.now() - w.from > 60000 ? ((w.from = Date.now()), winOpen()) : null;
  winWords(w, w.view);
  if (!win.stay && Date.now() - win.at > WIN_MOVE) winOpen();
  else if (Date.now() - w.loaded > WIN_FRESH) {
    w.loaded = Date.now();
    if (w.view.live) winOpen(w.view);
    else winSky(w.view).catch(() => {});
  }
}

/* ----- The page ----- */
function drawWindow(view) {
  const w = (winNow = {
    from: Date.now(),
    glass: h('a', { className: 'win-glass', target: '_blank', rel: 'noopener' }),
    where: h('p', { className: 'win-where' }, 'Opening the curtains'),
    kind: h('span'),
    credit: h('a', { target: '_blank', rel: 'noopener' }),
    stay: h('button', { className: 'quiet', onclick: () => say(winStay(!win.stay)) }, win.stay ? 'Stop staying here' : 'Stay here')
  });
  w.under = h(
    'div',
    { className: 'win-under' },
    w.where,
    h('p', { className: 'soft win-from' }, w.kind, ' ', w.credit),
    h('div', { className: 'row' }, h('button', { className: 'quiet', onclick: () => winOpen() }, 'Somewhere else'), w.stay)
  );
  view.append(
    h(
      'div',
      { className: 'win' },
      h('button', { className: 'quiet win-home', onclick: () => go('games') }, '‹ Games'),
      h(
        'div',
        { className: 'win-wall' },
        h('div', { className: 'win-frame' }, w.glass, h('i', { className: 'win-bar down' }), h('i', { className: 'win-bar across' })),
        h('div', { className: 'win-sill' }),
        h('div', { className: 'win-curtain left' }),
        h('div', { className: 'win-curtain right' })
      ),
      w.under
    )
  );
  const last = winView();
  winOpen(last && (win.stay || Date.now() - win.at < WIN_MOVE) ? last : null);
}
function winStay(on) {
  win.stay = on;
  if (!on) win.at = Date.now();
  saveWin();
  const v = winView();
  if (winNow && winNow.view) winWords(winNow, winNow.view);
  return on ? `The window will stay in ${v ? v.name : 'one place'}.` : 'The window will move on every hour.';
}
function winCommand(l) {
  const name = '(?:the |my )?(?:real |real-view |real view )?window';
  if (new RegExp(`^(?:(?:open|show|go to|look (?:out|at|through)|see)(?: me| of)? )?${name}$`).test(l)) {
    go('window');
    return '';
  }
  if (new RegExp(`^(?:close|shut) ${name}$`).test(l)) {
    if (route().page === 'window') go('home');
    return '';
  }
  if (
    /^(?:new|another|move|change|next) (?:the )?window(?: view)?$|^window somewhere else$/.test(l) ||
    (route().page === 'window' && /^(?:go |look |take me |bring me )?(?:somewhere|someplace) (?:else|new)$|^(?:another|next)(?: one| place)?$/.test(l))
  ) {
    if (route().page === 'window') winOpen();
    else {
      win.at = 0;
      win.stay = false;
      go('window');
    }
    return '';
  }
  if (/^stay at this window$|^window stay$/.test(l) || (route().page === 'window' && /^stay (?:here|there)$/.test(l))) return winStay(true);
  return null;
}
setInterval(winTick, 10000);
document.addEventListener('visibilitychange', winTick);
