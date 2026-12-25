// The sky behind the orbit home screen. The sun is where it really is for my town, so I can see how much light
// is left without looking out. It's worked out from the date, so it needs no internet.
// Only on the orbit: the redesigned pages have their own backgrounds.
'use strict';

const DAYLIGHT_KEY = 'homebase-daylight';
let daylight = true; // this device only
try {
  daylight = localStorage.getItem(DAYLIGHT_KEY) !== 'off';
} catch (e) {
  /* storage is blocked, leave it on */
}
const HORIZON = 0.72; // how far down the screen the hills start
// The sky at different heights of the sun: top, middle, bottom, all dark enough to read white writing on
const DAY_SKIES = [
  [-12, [5, 8, 15], [7, 12, 22], [10, 17, 30]],
  [-5, [9, 16, 34], [30, 31, 60], [84, 54, 72]],
  [0, [12, 21, 42], [48, 42, 72], [140, 76, 62]],
  [8, [15, 32, 60], [44, 60, 92], [118, 88, 82]],
  [25, [16, 46, 82], [29, 72, 114], [52, 100, 136]]
];
const mixColour = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

function skyColours(high, grey) {
  let i = DAY_SKIES.findIndex(s => s[0] >= high);
  if (i < 0) i = DAY_SKIES.length - 1;
  const b = DAY_SKIES[i],
    a = DAY_SKIES[Math.max(0, i - 1)],
    k = a === b ? 0 : Math.min(1, (high - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map(n => {
    const c = mixColour(a[n], b[n], k),
      flat = (c[0] + c[1] + c[2]) / 3;
    return `rgb(${mixColour(c, [flat * 0.85, flat * 0.95, flat * 1.1], grey).map(Math.round)})`;
  });
}

// Sunrise and sunset on a day, to the minute. Null where the sun doesn't rise or set that day.
function sunTimes(date) {
  const at = m => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, m);
  let up = null,
    down = null,
    was = jarSun(at(0)) > -0.83;
  for (let m = 1; m <= 1440; m++) {
    const is = jarSun(at(m)) > -0.83;
    if (is && !was) up = at(m);
    if (!is && was) down = at(m);
    was = is;
  }
  return { up, down };
}
function lightLeft(now, { up, down }) {
  const clock = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
  if (up && now < up) return `Sun up at ${clock(up)}`;
  if (down && now < down) {
    const mins = Math.ceil((down - now) / 60000);
    if (mins < 60) return `${plural(mins, 'minute')} of light left`;
    const halves = Math.round(mins / 30);
    return halves === 2 ? '1 hour of light left' : `${Math.floor(halves / 2)}${halves % 2 ? '½' : ''} hours of light left`;
  }
  const next = sunTimes(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)).up;
  return next ? `Sun up at ${clock(next)}` : '';
}

let daylightTimes = null; // worked out once a day
function paintDaylight(box, line) {
  const now = new Date(),
    { lat, lon } = db.settings,
    key = [dayKey(now), lat, lon].join();
  if (!daylightTimes || daylightTimes.key !== key) daylightTimes = { key, ...sunTimes(now) };
  const { up, down } = daylightTimes,
    high = jarSun(now),
    w = db.weather,
    grey = !w || w.day !== dayKey() || /clear|partly/.test(w.sky) ? 0 : w.sky === 'cloudy' ? 0.5 : 0.75,
    [top, mid, low] = skyColours(high, grey);
  box.style.background = `linear-gradient(${top}, ${mid} 45%, ${low} ${HORIZON * 100 + 8}%)`;
  // Left to right between the list of jobs and the menu, and as high as it really is
  const through = up && down && down > up ? (now - up) / (down - up) : 0.5,
    sun = box.querySelector('.daylight-sun');
  let x = 28 + Math.max(-0.1, Math.min(1.1, through)) * 50,
    y = (HORIZON - (Math.max(-6, high) / 60) * 0.62) * 100;
  // Glides round the clock in the middle instead of going behind it
  const dx = (x - 50) / 14,
    dy = (y - 44) / 14,
    far = Math.hypot(dx, dy);
  if (far < 1) {
    x = 50 + (far ? dx / far : 0) * 14;
    y = 44 + (far ? dy / far : -1) * 14;
  }
  sun.style.left = x + '%';
  sun.style.top = y + '%';
  sun.style.opacity = high < -6 ? 0 : 1 - grey * 0.9;
  document.body.style.setProperty('--stars', Math.max(0, Math.min(1, (2 - high) / 10)).toFixed(2));
  line.textContent = lightLeft(now, daylightTimes);
}

let daylightTick = 0;
function drawDaylight(view) {
  clearInterval(daylightTick);
  if (!daylight) return;
  const box = h('div', { className: 'daylight-sky' }),
    line = h('span', { className: 'daylight-left' });
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML =
    '<div class="daylight-sun"></div><svg viewBox="0 0 1600 500" preserveAspectRatio="none">' +
    '<path fill="#101c2c" d="M0 240C200 170 380 180 560 210S860 250 1040 180 1360 130 1600 205V500H0Z"/>' +
    '<path fill="#0a111d" d="M0 300C260 250 560 250 820 280S1340 320 1600 260V500H0Z"/></svg>';
  view.prepend(box);
  view.querySelector('.corner.tl').append(line);
  document.body.classList.add('daylight');
  const tick = () => (box.isConnected ? paintDaylight(box, line) : clearInterval(daylightTick));
  tick();
  daylightTick = setInterval(tick, 60000);
}

function daylightSettings() {
  const on = h('input', { type: 'checkbox', checked: daylight });
  on.onchange = () => {
    daylight = on.checked;
    try {
      localStorage.setItem(DAYLIGHT_KEY, daylight ? 'on' : 'off');
    } catch (e) {
      /* works until the page is closed */
    }
    say(daylight ? 'The sky is behind the orbit.' : 'The orbit is back on plain black.');
  };
  return h(
    'div',
    null,
    h('h2', null, 'Daylight'),
    soft(`The sky behind the orbit follows the real sun in ${db.settings.town}, and says how much light is left. Only phones have the orbit as their home screen. For this device only.`),
    h('label', { className: 'tick' }, on, 'Show the sky behind the orbit')
  );
}
