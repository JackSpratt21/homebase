// Night and morning, for the iPad that stays on its stand.
// At night the page goes black, and the first time it's opened in the morning it offers to read the day out.
// These settings belong to one device, so they are kept apart from the notes and never synced.
'use strict';

const NIGHT_KEY = 'homebase-night';
const NIGHT_IDLE = 2 * 60000; // leave it alone this long at night and it goes black
let night = {
  // On from the start only for the iPad's home-screen app
  dark: navigator.standalone === true,
  brief: navigator.standalone === true,
  from: '23:00',
  to: '09:00',
  briefed: ''
};
try {
  night = { ...night, ...JSON.parse(localStorage.getItem(NIGHT_KEY)) };
} catch (e) {
  /* first run, or storage is blocked */
}
function saveNight() {
  try {
    localStorage.setItem(NIGHT_KEY, JSON.stringify(night));
  } catch (e) {
    /* works until the page is closed */
  }
}

const clockNow = () => pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
// Works for 23:00 to 09:00, which goes past midnight, and for 01:00 to 09:00, which doesn't
const between = (now, from, to) => (from <= to ? now >= from && now < to : now >= from || now < to);
const briefedToday = () => night.briefed === dayKey();
function isNight() {
  const now = clockNow();
  if (!night.dark || !between(now, night.from, night.to)) return false;
  // Once you're up and have had the briefing, it's day, even before the set time
  return !(briefedToday() && now >= '05:00' && now < '12:00');
}
const canBrief = () => night.brief && !briefedToday() && clockNow() >= '05:00' && clockNow() < '12:00';

let cover = null, // the black screen or the morning screen, whichever is up
  lastTouch = Date.now();
function uncover() {
  if (cover) cover.remove();
  cover = null;
}
// For anything that isn't a tap, like a spoken command: lights the page up and restarts the wait
function wakeScreen() {
  lastTouch = Date.now();
  if (cover && cover.classList.contains('dark')) uncover();
}
// Things that shouldn't be covered up
function busy() {
  const page = route().page;
  return (
    editing ||
    recording ||
    timerEnd ||
    radioBusy() ||
    document.body.classList.contains('in-app') ||
    (page !== 'home' && db.workoutDraft?.sets.length && Date.now() - (db.workoutDraft.at || 0) < 3 * 3600000) ||
    (window.speechSynthesis && speechSynthesis.speaking)
  );
}

function goDark() {
  uncover();
  if (document.activeElement) document.activeElement.blur();
  cover = h('button', { className: 'cover dark', onclick: uncover });
  cover.setAttribute('aria-label', 'Homebase is asleep. Tap to wake it');
  document.body.append(cover);
}

function goMorning() {
  uncover();
  const text = h('p', { className: 'cover-text' }, briefing());
  cover = h(
    'div',
    { className: 'cover dawn' },
    h(
      'button',
      { className: 'cover-main', onclick: morning },
      h('span', { className: 'cover-clock' }, clockNow()),
      text,
      h('span', { className: 'cover-hint' }, 'Tap to hear your day')
    ),
    h('button', { className: 'quiet', onclick: skipMorning }, 'Not today')
  );
  document.body.append(cover);
  const mine = cover;
  // The weather is usually yesterday's at this point
  loadWeather().then(() => {
    if (cover === mine) text.textContent = briefing();
  });
}
function skipMorning() {
  night.briefed = dayKey();
  saveNight();
  uncover();
}
// However the day gets read out, by a tap, My day or by asking, it's not offered again that morning
function heardMorning() {
  wakeScreen();
  if (canBrief()) skipMorning();
}

function nightTick() {
  if (cover && cover.classList.contains('dark')) {
    if (isNight()) return;
    uncover();
  }
  if (cover) {
    if (canBrief()) cover.querySelector('.cover-clock').textContent = clockNow();
    else uncover();
    return;
  }
  if (busy()) return;
  const idle = Date.now() - lastTouch > NIGHT_IDLE;
  if (isNight()) {
    if (idle) goDark();
  } else if (canBrief() && idle) goMorning(); // left on all night, so it's waiting for you
}
// Opened, or the iPad was unlocked
function opened() {
  if (document.hidden) return;
  lastTouch = Date.now();
  if (canBrief() && !busy()) goMorning();
  else nightTick();
}

function nightSettings() {
  const tick = (id, on, text) => h('label', { className: 'tick' }, h('input', { type: 'checkbox', id, checked: on }), text);
  return h(
    'form',
    { onsubmit: saveNightSettings },
    h('h2', null, 'Night and morning'),
    soft('For this device only. The black screen rests your eyes, but only locking the iPad really saves its battery.'),
    tick('nDark', night.dark, 'Go black at night when nobody is using it'),
    tick('nBrief', night.brief, 'Offer to read my day the first time I open it each morning'),
    h(
      'div',
      { className: 'form' },
      field('Night starts', { id: 'nFrom', type: 'time', value: night.from }),
      field('Night ends', { id: 'nTo', type: 'time', value: night.to })
    ),
    h('button', { className: 'solid' }, 'Save night and morning')
  );
}
function saveNightSettings(e) {
  e.preventDefault();
  night.dark = $('nDark').checked;
  night.brief = $('nBrief').checked;
  night.from = $('nFrom').value || '23:00';
  night.to = $('nTo').value || '09:00';
  saveNight();
  say('Night and morning saved.');
}

for (const type of ['pointerdown', 'keydown', 'input'])
  document.addEventListener(type, () => (lastTouch = Date.now()), true);
document.addEventListener('visibilitychange', opened);
setInterval(nightTick, 1000);
opened();
