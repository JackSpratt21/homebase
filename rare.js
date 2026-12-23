// The rare ghost. He comes twice a year, never on the same day, and nothing sets him off.
// He isn't the ghost in ghost.js: this one has no camera and knows nothing about the room.
// His days are worked out from the year, so every device agrees on them without asking each other.
// Don't print them, not even while testing. The whole point is that nobody knows.
'use strict';

const RARE_FROM = new Date(2026, 11, 24).getTime(); // when he moved in, so he never turns up for a day before it
const RARE_LATE = 14; // if Homebase was closed on his day, he can still come this many days after
const RARE_APART = 60; // days between two visits, at least
const RARE_IDLE = 2 * 60000; // the screen has to be left alone this long
const RARE_NEAR = 30 * 60000; // but not longer than this, because then nobody may be there to see him
const RARE_STAYS = 20 * 60000;

/* ----- When he comes ----- */
// The same numbers from 0 to 1 every time for the same seed
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rareYears = {};
// The two moments he's due in a year. Each year has to know the one before, to keep away from its days.
function rareDays(year) {
  if (rareYears[year]) return rareYears[year];
  const roll = dice(year * 7919 + 106),
    past = year > 2026 ? rareDays(year - 1) : [],
    used = [];
  for (let y = Math.max(2026, year - 20); y < year; y++) used.push(...rareDays(y).map(d => dayKey(d).slice(5)));
  const days = [];
  while (days.length < 2) {
    // Stops early enough in December that coming late is still the same year. Always between 10:00 and 21:00.
    const d = new Date(year, 0, 1 + Math.floor(roll() * 350), 10 + Math.floor(roll() * 11), Math.floor(roll() * 60)),
      close = [...past, ...days].some(o => Math.abs(d - o) < (RARE_APART + 1) * 86400000);
    if (!close && !used.includes(dayKey(d).slice(5))) days.push(d);
  }
  return (rareYears[year] = days.sort((a, b) => a - b));
}
// Is there a visit he still has to make?
function rareDue(now, visits) {
  return rareDays(now.getFullYear()).some(
    d => d >= RARE_FROM && now >= d && now - d < RARE_LATE * 86400000 && !visits.some(v => v >= d)
  );
}

/* ----- What the card says ----- */
const rareVisits = () => (Array.isArray(db.visits) ? db.visits : []);
function rareWhen(ms) {
  const d = new Date(ms),
    year = d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year} at ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function rareCount() {
  const n = rareVisits().filter(v => new Date(v).getFullYear() === new Date().getFullYear()).length;
  return n === 1 ? 'once' : n === 2 ? 'twice' : n ? `${n} times` : 'not yet';
}
function rareHistory() {
  const last = rareVisits().at(-1);
  if (!last) return 'He hasn’t come yet.';
  const n = rareCount();
  return `He was last here on ${rareWhen(last)}. ${n === 'not yet' ? 'He hasn’t come yet this year.' : `That’s ${n} this year.`}`;
}

/* ----- The ghost ----- */
const RARE_PIXELS = ['..###..', '.#####.', '##.#.##', '#######', '##...##', '#######', '#.#.#.#'];
let rareUp = null; // { el, at, real } while he's here
function showRare(real) {
  if (rareUp) rareUp.el.remove();
  let lines = ['Only a rehearsal.', 'This one doesn’t count. Tap and he goes.'];
  if (real) {
    const last = rareVisits().at(-1);
    db.visits = [...rareVisits(), Date.now()].slice(-40);
    save();
    lines = [`He came. That’s ${rareCount()} this year.`, last ? `Last seen ${rareWhen(last)}` : 'Nobody has ever seen him before'];
  }
  const el = h('div', { className: 'rare' }),
    dots = RARE_PIXELS.map((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  el.setAttribute('role', 'status');
  el.innerHTML = `<svg viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true"><path d="${dots}"/></svg>`;
  el.append(h('p', null, h('b', null, lines[0]), h('span', null, lines[1])));
  document.body.append(el);
  rareUp = { el, at: Date.now(), real };
}
function rareAway() {
  if (!rareUp) return;
  const { el } = rareUp;
  rareUp = null;
  el.classList.add('leaving');
  setTimeout(() => el.remove(), 900);
}

function rareTick() {
  const now = Date.now(),
    stop = document.hidden || cover || isNight() || busy() || call || ghostUp;
  if (rareUp) {
    if (stop || lastTouch > rareUp.at) return rareAway();
    if (now - rareUp.at < RARE_STAYS) return;
    // Nobody touched the screen, so he may have been missed. Leave word.
    if (rareUp.real) say(`The rare ghost was here at ${rareWhen(rareUp.at).split(' at ')[1]}. That’s ${rareCount()} this year.`);
    return rareAway();
  }
  const idle = now - lastTouch;
  if (stop || route().page !== 'home' || idle < RARE_IDLE || idle > RARE_NEAR || $('command').value) return;
  if (rareDue(new Date(now), rareVisits())) showRare(true);
}

/* ----- Checking on him, without finding out when ----- */
// Says he's fine for every year, so it gives nothing away about this one
function rareCheck() {
  const year = new Date().getFullYear();
  for (let y = year; y < year + 5; y++) {
    const [a, b] = rareDays(y);
    if (!rareDue(new Date(+b + 60000), [+a + 60000]) && b >= RARE_FROM) return 'Something is wrong: he wouldn’t come on his day.';
    if (rareDue(new Date(+b + 120000), [+b + 60000])) return 'Something is wrong: he would come more than twice.';
  }
  try {
    localStorage.setItem('homebase-rare-test', '1');
    localStorage.removeItem('homebase-rare-test');
  } catch (e) {
    return 'Something is wrong: this device can’t save, so he’d forget he had been.';
  }
  return 'Checked just now: his days are picked, and he’s ready to come.';
}
function rareSettings() {
  return h(
    'div',
    null,
    h('h2', null, 'The rare ghost'),
    soft(
      'He comes twice a year, never on the same day, and nobody knows when. He only shows up on the home screen when it’s been left alone for a couple of minutes, and he goes as soon as you touch it. No camera.'
    ),
    soft(`${rareCheck()} ${rareHistory()}`),
    h('button', { className: 'quiet', onclick: () => showRare(false) }, 'Rehearse him now')
  );
}
// "show me the rare ghost", "when was the rare ghost here", "when is the rare ghost coming"
function rareCommand(l) {
  if (!/\b(rare|twice[- ]a[- ]year) ghost\b/.test(l)) return null;
  if (/^(show|see|test|rehearse)\b/.test(l)) {
    showRare(false);
    return 'Just a rehearsal. The real one comes when he likes.';
  }
  if (/\b(coming|next|will|due)\b/.test(l)) return 'Nobody knows. That’s the point of him.';
  if (/^(when|has|did|was|is|rare|the)\b/.test(l)) return rareHistory();
  return null;
}

document.addEventListener('pointerdown', rareAway, true);
document.addEventListener('keydown', rareAway, true);
setInterval(rareTick, 1000);
