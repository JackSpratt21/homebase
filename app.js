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

const field = (label, props) => h('label', null, label, h('input', props));
// Settings, in groups. The name of the group is in the address, like #settings/AI team
const SETTINGS = {
  You: () => {
    const s = db.settings;
    return [
      h('h2', null, 'You'),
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
      soft('Saved on this device only.')
    ];
  },
  Voice: () => [assistantSettings()],
  'Night and morning': () => [nightSettings()],
  'AI team': () => [brainSettings(), opinionSettings(), interviewSettings(), teamAppSettings()],
  Publishing: () => [siteSettings()],
  'Sync and backup': () => [
    syncSettings(),
    h('h2', null, 'Backup'),
    soft('Save a copy now and then. If the app is deleted from this device, your notes go with it.'),
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid', onclick: backup }, 'Save a backup'),
      h('button', { className: 'quiet', onclick: () => $('restore').click() }, 'Restore a backup'),
      h('input', { type: 'file', id: 'restore', accept: '.json,application/json', hidden: true, onchange: restore })
    )
  ],
  'For fun': () => [ghostSettings(), rareSettings(), citySettings(), lookSettings()]
};
function drawSettings(view, group) {
  if (document.readyState === 'loading') return addEventListener('DOMContentLoaded', () => draw(), { once: true }); // some of these load after this file
  const now = Object.hasOwn(SETTINGS, group) ? group : 'You';
  view.append(
    h(
      'div',
      { className: 'settings-page' },
      h(
        'nav',
        { 'aria-label': 'Settings' },
        backButton('Home', () => go('home')),
        h('h1', null, 'Settings'),
        ...Object.keys(SETTINGS).map(x => h('button', { className: x === now ? 'on' : '', 'aria-current': x === now ? 'page' : 'false', onclick: () => go('settings', x) }, x))
      ),
      h('div', { className: 'page' }, ...SETTINGS[now]())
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
  const file = new File([JSON.stringify({ ...db, exported: dayKey() }, null, 1)], `homebase-${dayKey()}.json`, {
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
// Checks a backup is really Homebase's, and in one piece, before anything is replaced
function checkBackup(d) {
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(d) || !obj(d.notes) || !obj(d.settings)) return 'That file is not a Homebase backup.';
  for (const [t, n] of Object.entries(d.notes))
    if (!obj(n) || typeof n.text !== 'string' || typeof n.folder !== 'string') return `The note "${short(t, 40)}" in that backup is broken.`;
  if (d.weights !== undefined && (!Array.isArray(d.weights) || d.weights.some(w => !obj(w) || typeof w.day !== 'string' || !(+w.kg > 0))))
    return 'The weigh-ins in that backup are broken.';
  if (
    d.workouts !== undefined &&
    (!Array.isArray(d.workouts) ||
      d.workouts.some(w => !obj(w) || typeof w.day !== 'string' || !Array.isArray(w.sets) || w.sets.some(s => !obj(s) || typeof s.ex !== 'string' || !(+s.reps > 0))))
  )
    return 'The workouts in that backup are broken.';
  return '';
}
async function restore(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let d;
  try {
    d = JSON.parse(await f.text());
  } catch (err) {
    return say('That file is not a Homebase backup.');
  }
  const wrong = checkBackup(d);
  if (wrong) return say(wrong + ' Nothing was changed.');
  const what = [
    plural(Object.keys(d.notes).length, 'note'),
    plural((d.weights || []).length, 'weigh-in'),
    d.workouts === undefined ? 'no workout log' : plural(d.workouts.length, 'workout')
  ].join(', ');
  const older = d.workouts === undefined && (db.workouts || []).length;
  if (
    !confirm(
      `This backup${d.exported ? ' from ' + longDate(d.exported) : ''} has ${what}. Replace everything on this device with it?` +
        (older ? ` It was made before workouts were added, so your ${plural(db.workouts.length, 'workout')} here will be kept.` : '')
    )
  )
    return;
  try {
    localStorage.setItem('homebase-before-restore', JSON.stringify(db)); // a way back, just in case
  } catch (err) {
    /* not enough room for a spare copy */
  }
  // A backup from before workouts existed has none, so keep the ones already on this device
  const keepWorkouts = d.workouts === undefined && (db.workouts || []).length ? db.workouts : null;
  db = upgrade(d);
  if (keepWorkouts) db.workouts = keepWorkouts;
  save();
  go('home');
  say(`Backup restored: ${what}.`);
}

// ----- Clock, weather and timer -----
function drawClock() {
  const d = new Date(),
    t = d.getHours() + d.getMinutes() / 60,
    now = pad(d.getHours()) + ':' + pad(d.getMinutes());
  // Visitors always get the bright colours
  document.body.classList.toggle('night', (t >= 22.5 || t < 6.5) && !document.querySelector('.demo'));
  if ($('clock')) {
    $('clock').textContent = now;
    $('date').textContent = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }
  $('smallClock').textContent = now;
  $('photoCredit').hidden = route().page !== 'home';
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
  const time = `${Math.floor(left / 60)}:${pad(left % 60)}`;
  $('timer').textContent = timerEnd ? `Stop ${time}` : 'Focus 25';
  $('more').textContent = timerEnd ? time : 'More'; // always in sight while it's counting
}

// Reads the day out
function morning() {
  const text = briefing();
  speak(text); // straight away, while it still counts as your tap, or the iPad stays silent
  heardMorning();
  db.lastMorning = dayKey();
  save();
  if (route().page !== 'home') go('home');
  setTimeout(() => say(text), 60);
}

const PAGES = {
  area: drawArea,
  orbit: drawInside,
  note: drawNote,
  team: drawTeam,
  office: drawOffice,
  person: drawPerson,
  vote: drawVote,
  bets: drawBets,
  find: drawFind,
  settings: drawSettings,
  helper: drawHelper,
  demo: drawDemo,
  sick: drawSick,
  match: drawMatch,
  error: drawError,
  grade: drawGrade,
  beside: drawBeside,
  app: drawApp,
  solo: drawApp,
  radio: drawRadio,
  games: drawGames,
  dig: drawDig,
  jar: drawJar,
  window: drawWindow,
  city: v => typeof drawCity === 'function' && drawCity(v), // these two load after this file
  iceberg: v => typeof drawIceberg === 'function' && drawIceberg(v)
};
function draw(keep) {
  const view = $('view'),
    r = route(),
    old = view.querySelector('.page'),
    top = keep === true && old ? old.scrollTop : 0;
  view.textContent = '';
  document.body.className = document.body.className.replace(/\blook\S*/g, '').trim();
  document.body.classList.remove('paper');
  document.body.classList.toggle(
    'in-app',
    r.page === 'app' || r.page === 'solo' || (r.page === 'demo' && !!db.notes[r.title])
  );
  (PAGES[r.page] || drawHome)(view, r.title);
  const page = view.querySelector('.page');
  if (page) page.scrollTop = top;
  besideStrip();
  drawClock();
}
window.onhashchange = () => {
  if (!location.hash.startsWith('#note')) editing = false;
  if (!location.hash.startsWith('#team')) editingAgent = cameFrom = null;
  draw();
};
let wide = innerWidth > 700;
window.onresize = () => {
  if (wide !== innerWidth > 700) {
    wide = !wide;
    checkLook();
    if (!editing && !document.body.classList.contains('in-app')) draw();
  }
};

// Does a command and brings the page up to date. Gives back what to say, or null if it isn't a command.
function act(text) {
  const from = location.hash,
    answer = runCommand(text);
  if (answer !== null && location.hash === from) {
    const p = route().page;
    if (p === 'home') refreshHome();
    else if (!['team', 'office', 'person', 'vote', 'bets', 'settings', 'find', 'helper', 'demo', 'radio', 'games', 'jar', 'window', 'iceberg', 'error', 'grade', 'beside'].includes(p) && !editing) draw(true);
  }
  return answer;
}
function handle(text, aloud) {
  const answer = act(text);
  if (answer === null) return offer(text);
  if (answer) say(answer);
  if (answer && (aloud || /^quiz/i.test(text))) speak(answer);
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
$('toFind').onclick = () => go('find');
$('hoover').onclick = () => say(runHoover());
$('toSettings').onclick = () => go('settings');
$('toBeside').onclick = () => go('beside');
$('toGrade').onclick = () => go('grade');
$('toError').onclick = () => go('error');

setInterval(() => {
  drawClock();
  if (timerEnd) drawTimer();
  if (dayKey() !== wasDay) {
    wasDay = dayKey();
    loadWeather();
    if (!editing && !document.body.classList.contains('in-app')) draw();
  }
}, 1000);
setInterval(loadWeather, 30 * 60000);
setInterval(() => checkLook(), 60000);
draw();
openLook();
drawTimer();
loadWeather();
tidyKeys();
say(
  greeting() +
    (db.lastMorning !== dayKey() && new Date().getHours() < 12 ? '. Tap More, then My day, to hear what is on.' : '.')
);
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('sw.js').catch(() => {});
