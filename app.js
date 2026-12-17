// Draws each page and handles taps. The current page is kept in the address, like #note/Gym
'use strict';

let editing = false,
  wasDay = dayKey();
const cleanTitle = t =>
  t
    .replace(/[\[\]|#\\/*`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
const soft = t => h('p', { className: 'soft' }, t);
function say(text) {
  $('reply').textContent = text;
  $('offer').textContent = '';
}

function go(page, title, edit = false) {
  say('');
  editing = edit;
  const to = '#' + page + (title ? '/' + encodeURIComponent(title) : '');
  if (location.hash === to) draw();
  else location.hash = to;
}
function route() {
  const [page, ...rest] = location.hash.slice(1).split('/');
  let title = '';
  try {
    title = decodeURIComponent(rest.join('/'));
  } catch (e) {
    /* bad link */
  }
  return { page: page || 'home', title };
}
function todayNote() {
  const t = dayKey();
  if (!db.notes[t]) {
    db.notes[t] = { folder: 'Daily', text: '## Today\n', stage: 'Idea' };
    save();
  }
  return db.notes[t];
}

function gymPanel() {
  const w = db.weights,
    goal = db.settings.goal,
    out = [
      h(
        'section',
        null,
        h('h2', null, SPLIT[db.gym.next]),
        soft(db.gym.last ? `Last session ${dueAgo(db.gym.last)}` : 'No sessions logged yet'),
        h(
          'button',
          {
            className: 'quiet',
            onclick: () => {
              remember();
              say(gymDone());
              draw(true);
            }
          },
          'Mark session done'
        )
      )
    ];
  const s = h(
    'section',
    null,
    h('h2', null, w.length ? w[w.length - 1].kg.toFixed(1) + ' kg' : 'No weigh-ins yet')
  );
  if (w.length && goal) {
    // Average of the last three, because weight jumps around from day to day
    const avg = w.slice(-3).reduce((a, x) => a + x.kg, 0) / Math.min(w.length, 3),
      gap = Math.abs(goal - avg),
      weeks = db.settings.goalDate ? daysUntil(db.settings.goalDate) / 7 : 0;
    s.append(
      soft(
        gap < 0.3
          ? `At your ${goal} kg goal`
          : `${gap.toFixed(1)} kg to ${goal} kg${weeks >= 1 ? `, about ${(gap / weeks).toFixed(2)} kg a week` : ''}`
      )
    );
  } else s.append(soft(w.length ? 'Set a goal in settings.' : 'Type "weight" and your number below.'));
  if (w.length > 1) {
    const p = w.slice(-30),
      v = p.map(x => x.kg).concat(goal || []),
      lo = Math.min(...v) - 0.3,
      hi = Math.max(...v) + 0.3,
      t0 = fromKey(p[0].day),
      span = fromKey(p[p.length - 1].day) - t0 || 1;
    const y = k => (62 - ((k - lo) / (hi - lo)) * 60).toFixed(1),
      pts = p.map(x => (((fromKey(x.day) - t0) / span) * 200).toFixed(1) + ',' + y(x.kg)).join(' ');
    s.insertAdjacentHTML(
      'beforeend',
      `<svg class="trend" viewBox="0 0 200 64" preserveAspectRatio="none" role="img" aria-label="Weight over time">${goal ? `<line x1="0" x2="200" y1="${y(goal)}" y2="${y(goal)}"/>` : ''}<polyline points="${pts}"/></svg>`
    );
  }
  return [...out, s];
}
const dueAgo = k => {
  const n = -daysUntil(k);
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
};

const field = (label, props) => h('label', null, label, h('input', props));
function drawSettings(view) {
  const s = db.settings;
  view.append(
    h(
      'div',
      { className: 'page' },
      h('button', { className: 'quiet', onclick: () => go('home') }, '‹ Home'),
      h('h1', null, 'Settings'),
      soft('Saved on this device only.'),
      h(
        'form',
        { onsubmit: saveSettings },
        h(
          'div',
          { className: 'form' },
          field('Your name', { id: 'sName', value: s.name }),
          field('Town, for the weather', { id: 'sTown', value: s.town }),
          field('Goal weight in kg', { id: 'sGoal', value: s.goal || '', inputMode: 'decimal' }),
          field('Goal date', { id: 'sDate', type: 'date', value: s.goalDate }),
          field('Name of your hoover shortcut', { id: 'sHoover', value: s.hoover })
        ),
        h('button', { className: 'solid' }, 'Save settings')
      ),
      brainSettings(),
      h('h2', null, 'Backup'),
      soft('Save a copy now and then. If the app is deleted from this device, your notes go with it.'),
      h(
        'div',
        { className: 'row' },
        h('button', { className: 'solid', onclick: backup }, 'Save a backup'),
        h('button', { className: 'quiet', onclick: () => $('restore').click() }, 'Restore a backup'),
        h('input', {
          type: 'file',
          id: 'restore',
          accept: '.json,application/json',
          hidden: true,
          onchange: restore
        })
      )
    )
  );
}
async function saveSettings(e) {
  e.preventDefault();
  const s = db.settings,
    town = $('sTown').value.trim();
  s.name = $('sName').value.trim();
  s.goal = parseFloat($('sGoal').value.replace(',', '.')) || null;
  s.goalDate = $('sDate').value;
  s.hoover = $('sHoover').value.trim() || 'Start hoover';
  save();
  say('Settings saved.');
  if (!town || town === s.town) return;
  try {
    const j = await (
        await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(town))
      ).json(),
      r = j.results && j.results[0];
    if (!r) return say(`Could not find "${town}", so the weather is still for ${s.town}.`);
    s.town = r.name;
    s.lat = r.latitude;
    s.lon = r.longitude;
    db.weather = null;
    save();
    loadWeather();
  } catch (err) {
    say(`Could not look up "${town}". Check the Wi-Fi and try again.`);
  }
}
async function backup() {
  const file = new File([JSON.stringify(db, null, 1)], `homebase-${dayKey()}.json`, {
    type: 'application/json'
  });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function restore(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d.notes || !d.settings) throw new Error('wrong file');
    if (!confirm('Replace everything on this device with this backup?')) return;
    db = upgrade(d);
    save();
    go('home');
    say('Backup restored.');
  } catch (err) {
    say('That file is not a Homebase backup.');
  }
}

// ----- Clock, weather and timer -----
function drawClock() {
  const d = new Date(),
    t = d.getHours() + d.getMinutes() / 60,
    now = pad(d.getHours()) + ':' + pad(d.getMinutes());
  document.body.classList.toggle('night', t >= 22.5 || t < 6.5);
  if ($('clock')) {
    $('clock').textContent = now;
    $('date').textContent = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }
  $('smallClock').textContent = $('clock') ? '' : now;
}
const skyName = c =>
  c === 0
    ? 'clear'
    : c <= 2
      ? 'partly cloudy'
      : c === 3
        ? 'cloudy'
        : c <= 48
          ? 'foggy'
          : c <= 57
            ? 'drizzling'
            : c <= 67
              ? 'raining'
              : c <= 77
                ? 'snowing'
                : c <= 82
                  ? 'showery'
                  : c <= 86
                    ? 'snowing'
                    : 'stormy';
function drawWeather() {
  const w = db.weather;
  if ($('weather'))
    $('weather').textContent =
      w && w.day === dayKey() ? `${w.temp}° and ${w.sky} in ${db.settings.town}` : 'No weather yet';
}
async function loadWeather() {
  const s = db.settings;
  try {
    const j = await (
      await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&current=temperature_2m,weather_code&timezone=auto`
      )
    ).json();
    db.weather = {
      day: dayKey(),
      temp: Math.round(j.current.temperature_2m),
      sky: skyName(j.current.weather_code)
    };
    save();
  } catch (e) {
    /* offline, keep the last reading */
  }
  drawWeather();
}
let timerEnd = 0;
function startTimer(mins) {
  timerEnd = Date.now() + mins * 60000;
  drawTimer();
}
function stopTimer() {
  timerEnd = 0;
  drawTimer();
}
function drawTimer() {
  const left = Math.ceil((timerEnd - Date.now()) / 1000);
  if (timerEnd && left <= 0) {
    timerEnd = 0;
    say('Time is up. Take five minutes.');
    speak('Time is up. Take five minutes.');
  }
  $('timer').textContent = timerEnd ? `Stop ${Math.floor(left / 60)}:${pad(left % 60)}` : 'Focus 25';
}

// Lights the dots up from the middle out while the day is read aloud
function morning() {
  const text = briefing();
  db.lastMorning = dayKey();
  save();
  if (route().page !== 'home') go('home');
  const light = () => {
    if (!sky || route().page !== 'home') return setTimeout(light, 50);
    say(text);
    speak(text);
    sky.items
      .slice()
      .sort((a, b) => !!b.first - !!a.first || a.ring - b.ring)
      .forEach((item, i) => {
        const dot = sky.dots.get(item.key || item.title);
        dot.classList.add('asleep');
        setTimeout(() => dot.classList.remove('asleep'), 500 + i * 320);
      });
  };
  setTimeout(light, 60);
}

const PAGES = {
  area: drawArea,
  orbit: drawInside,
  note: drawNote,
  team: drawTeam,
  find: drawFind,
  settings: drawSettings,
  helper: drawHelper
};
function draw(keep) {
  const view = $('view'),
    r = route(),
    old = view.querySelector('.page'),
    top = keep === true && old ? old.scrollTop : 0;
  if (sky) sky.stop();
  sky = null;
  view.textContent = '';
  (PAGES[r.page] || drawHome)(view, r.title);
  const page = view.querySelector('.page');
  if (page) page.scrollTop = top;
  drawClock();
}
window.onhashchange = () => {
  if (!location.hash.startsWith('#note')) editing = false;
  if (!location.hash.startsWith('#team')) editingAgent = null;
  draw();
};
let wide = innerWidth > 700;
window.onresize = () => {
  if (wide !== innerWidth > 700) {
    wide = !wide;
    if (!editing) draw();
  }
};

function handle(text, aloud) {
  const from = location.hash,
    answer = runCommand(text);
  if (answer === null) {
    offer(text);
    return;
  }
  if (answer) say(answer);
  if (answer && (aloud || /^quiz/i.test(text))) speak(answer);
  if (location.hash === from) {
    const p = route().page;
    if (p === 'home') refreshHome();
    else if (!['team', 'settings', 'find', 'helper'].includes(p) && !editing) draw(true);
  }
}
$('ask').onsubmit = e => {
  e.preventDefault();
  const t = $('command').value;
  $('command').value = '';
  $('command').blur();
  if (t.trim()) handle(t, false);
};
$('timer').onclick = () => (timerEnd ? stopTimer() : startTimer(25));
$('day').onclick = morning;
$('toTeam').onclick = () => go('team');
$('toFind').onclick = () => go('find');
$('hoover').onclick = () => say(runHoover());
$('toSettings').onclick = () => go('settings');

// Safari only allows the microphone after a tap. If it is blocked, the keyboard's own mic key still works.
const Listen = window.SpeechRecognition || window.webkitSpeechRecognition;
$('mic').onclick = () => {
  if (!Listen) {
    $('command').focus();
    return;
  }
  const l = new Listen();
  l.lang = 'en-IE';
  $('mic').classList.add('live');
  l.onresult = e => handle(e.results[0][0].transcript, true);
  l.onerror = () => {
    say("I could not use the microphone here. Use the keyboard's mic key instead.");
    $('command').focus();
  };
  l.onend = () => $('mic').classList.remove('live');
  try {
    l.start();
  } catch (e) {
    l.onerror();
    l.onend();
  }
};

setInterval(() => {
  drawClock();
  if (timerEnd) drawTimer();
  if (dayKey() !== wasDay) {
    wasDay = dayKey();
    loadWeather();
    if (!editing) draw();
  }
}, 1000);
setInterval(loadWeather, 30 * 60000);
draw();
drawTimer();
loadWeather();
say(
  greeting() +
    (db.lastMorning !== dayKey() && new Date().getHours() < 12 ? '. Tap My day to hear what is on.' : '.')
);
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('sw.js').catch(() => {});
