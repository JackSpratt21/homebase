// The dig. A little soil goes every day until there's a skeleton, and then a new dig starts.
// It all comes from the date, so nothing has to be done and every device shows the same thing.
// You can guess what it is, by typing, tapping or saying it. The guess and its date are kept,
// and nothing here says if it's right until the last of the soil is gone.
'use strict';

const DIG_START = '2026-12-23',
  DIG_DAYS = 28, // days of digging
  DIG_EVERY = 30, // then two days to look at it before the next one
  DIG_SEEN = 'homebase-dig'; // the last day this device showed, so it can brush off what went since
const DIG_ORDER = [
  'parasaurolophus', 'sabretooth', 'ichthyosaur', 'stegosaurus', 'deer', 'pteranodon',
  'spinosaurus', 'triceratops', 'mammoth', 'plesiosaur', 'trex', 'diplodocus'
];
// Other things somebody might guess, so "I think it's a crocodile" is understood on any page
const OTHER_GUESSES =
  /\b(?:\w*saur(?:us|s)?|\w*raptors?|\w*odon|\w*ceratops|dinosaurs?|dragons?|birds?|chicken|ostrich|dodo|crocodile|alligator|lizard|snake|turtle|tortoise|fish|shark|whale|dolphin|seal|horse|pony|cow|bull|bison|pig|dog|wolf|bear|rhino\w*|hippo\w*|giraffe|camel|sloth|monkey|human|person|unicorn)\b/i;

/* ----- Which day it is ----- */
function digNow() {
  const since = Math.max(0, -daysUntil(DIG_START)),
    i = Math.floor(since / DIG_EVERY);
  return digAt(i, Math.min(DIG_DAYS, (since % DIG_EVERY) + 1));
}
function digAt(i, day = DIG_DAYS) {
  const later = n => {
    const d = fromKey(DIG_START);
    d.setDate(d.getDate() + i * DIG_EVERY + n);
    return dayKey(d);
  };
  return {
    i,
    day,
    done: day >= DIG_DAYS,
    key: later(0),
    out: later(DIG_DAYS - 1),
    next: later(DIG_EVERY),
    animal: ANIMALS[DIG_ORDER[i % DIG_ORDER.length]],
    flip: i % 2 === 1
  };
}
const digGuesses = dig => ((db.digs || {})[dig.key] || {}).guesses || [];
const digDate = k => `${fromKey(k).getDate()} ${MONTHS[fromKey(k).getMonth()]}`;
const digDayOf = (dig, k) => DIG_DAYS - Math.round((fromKey(dig.out) - fromKey(k)) / 86400000);

/* ----- Guessing ----- */
// right, close or wrong. Only ever used once the skeleton is out.
function digMark({ animal }, said) {
  if (!animal.right.test(said)) return 'wrong';
  return !animal.exact || animal.exact.test(said) ? 'right' : 'close';
}
function digResult(dig) {
  const list = digGuesses(dig),
    last = list[list.length - 1],
    when = g => `${digDate(g.day)}, day ${digDayOf(dig, g.day)}`;
  if (!last) return "You didn't guess this one.";
  const mark = digMark(dig, last.said);
  if (mark === 'wrong') {
    const had = list.find(g => digMark(dig, g.said) !== 'wrong');
    return had
      ? `You said "${had.said}" on ${when(had)}, and you had it. Then you changed it to "${last.said}".`
      : `You said "${last.said}" on ${when(last)}. Not this time.`;
  }
  let i = list.length - 1;
  while (i && digMark(dig, list[i - 1].said) !== 'wrong') i--; // when you first had it
  return `You said "${last.said}", and you had it on ${when(list[i])}. ${mark === 'right' ? 'You were right.' : `That counts: ${dig.animal.close}.`}`;
}
function digGuess(text) {
  const dig = digNow(),
    said = firstUpper(text.replace(/[\s"]+/g, ' ').trim()).slice(0, 60);
  if (!said) return 'What do you think it is?';
  if (dig.done) return `It's already out. It was ${dig.animal.a}. The next dig starts on ${digDate(dig.next)}.`;
  const list = digGuesses(dig),
    last = list[list.length - 1];
  if (last && last.said.toLowerCase() === said.toLowerCase()) return `That's still your guess, since ${digDate(last.day)}.`;
  remember();
  db.digs = { ...db.digs, [dig.key]: { guesses: [...list, { said, day: dayKey() }].slice(-40) } };
  save();
  return `${last ? `Changed from "${last.said}" to "${said}"` : `Your guess is "${said}"`}, on day ${dig.day} of the dig. I'll tell you on ${digDate(dig.out)}.`;
}
function digStatus() {
  const dig = digNow(),
    list = digGuesses(dig),
    last = list[list.length - 1];
  if (dig.done) return `The dig is finished. It was ${dig.animal.a}. ${digResult(dig)}`;
  return `It's day ${dig.day} of the dig, with ${plural(DIG_DAYS - dig.day, 'day')} to go. ${last ? `Your guess is "${last.said}", from ${digDate(last.day)}.` : "You haven't guessed yet."}`;
}
// Read out with the day, on the day it's finished
function digNews() {
  const dig = digNow();
  return dig.done && dig.out === dayKey() ? digStatus().replace(/\.$/, '') : '';
}
// What Gemini gets told. It never gets the answer, so it can't let it slip.
function digFacts() {
  return `The dig (a fossil on my dashboard that loses a little soil each day): ${digStatus().replace('Your guess', 'My guess').replace("You haven't", "I haven't").replace('You said', 'I said')}${digNow().done ? '' : " You don't know what it is either. If I ask, say so, and never guess or hint."}`;
}

function digCommand(c) {
  const l = c.toLowerCase(),
    here = route().page === 'dig';
  if (/\bcity\b/.test(l)) return null; // that has guesses of its own
  if (/^(?:open |show |go to |see )?(?:me )?(?:the |my )?(?:daily |fossil )*dig$/.test(l)) {
    go('dig');
    return '';
  }
  if (/^how(?:'s| is) (?:the |my )?(?:fossil )?dig(?: going| getting on| doing)?$/.test(l) || /^what(?:'s| is| was| did i) (?:my )?guess(?: for the dig| in the dig)?$/.test(l)) return digStatus();
  let m = c.match(/^(?:my )?dig guess(?: is)?\s*:?\s+(.+)$/i);
  if (!m) {
    const about = /\b(?:dig|skeleton|fossil|bones)\b/.test(l);
    m = c.match(
      /^(?:(?:well|okay|ok|so|hmm|actually),? )?(?:(i (?:still |now )?(?:think|reckon|guess|bet|say)|i'd say|i'm guessing|my guess is|guess)(?: that)?:? )?(?:(?:it|that|this|the (?:dig|skeleton|fossil|bones|dinosaur|thing in the dig))(?:'s| is| are| might be| could be| will be| must be)? |its )?(?:(?:probably|definitely|maybe|actually|going to be|gonna be) )*(?:an? |the )?(.+)$/i
    );
    if (!m || /\b(?:not|isn't|don't)\b/.test(l)) return null;
    const what = m[2],
      animal = what.split(' ').length < 6 && !/\b(?:allerg\w*|bites?|bit|scratch\w*|flu|hair|food|race|show|sale|app)\b/i.test(what) && (OTHER_GUESSES.test(what) || Object.values(ANIMALS).some(a => a.right.test(what)));
    const its = /\b(?:it's|its|it is|that's|this is)\b/.test(l);
    // A bare "it's a horse" is only a guess while you're looking at the dig
    if (route().page === 'city' && !about) return null;
    if (!(m[1] ? animal || about || here : its && here && animal)) return null;
    m = [0, what];
  }
  const what = m[1].replace(/^(?:an? |the )/i, '').replace(/,? (?:in|for|at|under) (?:the |my )?(?:dig|there|soil|fossil)$/i, '');
  return digGuess(what);
}

/* ----- Drawing it ----- */
const DIG_BOX = { x: -30, y: -30, w: 1060, h: 620 }; // the hole, on the same sheet as the bones
const DIG_CELLS = [212, 124];
// Bumpy numbers from 0 to 1 that are always the same in the same place
function digNoise(x, y, seed) {
  const spot = (a, b) => {
      const n = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
      return n - Math.floor(n);
    },
    ix = Math.floor(x),
    iy = Math.floor(y),
    ease = t => t * t * (3 - 2 * t),
    fx = ease(x - ix),
    fy = ease(y - iy),
    top = spot(ix, iy) * (1 - fx) + spot(ix + 1, iy) * fx,
    low = spot(ix, iy + 1) * (1 - fx) + spot(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + low * fy;
}
// When each bit of soil goes, from 0 to 1. The same amount goes every day.
let digMap = null;
function digField(dig) {
  if (digMap && digMap.i === dig.i) return digMap;
  const [cw, ch] = DIG_CELLS,
    { x, y, w, h } = DIG_BOX,
    raw = new Float32Array(cw * ch),
    rim = new Float32Array(cw * ch);
  for (let r = 0; r < ch; r++)
    for (let c = 0; c < cw; c++) {
      const px = x + ((c + 0.5) / cw) * w,
        py = y + ((r + 0.5) / ch) * h,
        sx = dig.flip ? 1000 - px : px,
        at = r * cw + c;
      rim[at] = Math.abs((px - 500) / 530) ** 6 + Math.abs((py - 280) / 310) ** 6 + digNoise(px / 60, py / 60, dig.i) * 0.35 - 1.2; // above 0 is outside the hole
      let soon = 1e9;
      dig.animal.spots.forEach(([ax, ay], i) => (soon = Math.min(soon, i * 95 + Math.hypot(sx - ax, (py - ay) * 1.15))));
      raw[at] = soon + digNoise(px / 70, py / 70, dig.i + 5) * 90 + digNoise(px / 22, py / 22, dig.i + 9) * 26;
    }
  const field = new Float32Array(cw * ch),
    order = [...raw.keys()].sort((a, b) => raw[a] - raw[b]),
    all = rim.filter(e => e < 0).length;
  let n = 0;
  for (const at of order) field[at] = (rim[at] < 0 ? n++ : n) / all;
  return (digMap = { i: dig.i, field, rim });
}
const sheet = (w, ht) => h('canvas', { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(ht)) });

function drawSoil(pen, w, ht, unit) {
  const layers = ['#8a6a43', '#745338', '#5e4230', '#4b3427'];
  layers.forEach((colour, i) => {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.moveTo(0, ht);
    for (let x = 0; x <= w + 8; x += 8) pen.lineTo(x, i ? (ht * i) / 4 + Math.sin(x / (w * 0.17) + i * 1.7) * ht * 0.022 + Math.sin(x / (w * 0.05) + i) * ht * 0.006 : 0);
    pen.lineTo(w, ht);
    pen.fill();
  });
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    many = Math.min(900, (w * ht) / (unit * unit * 900));
  for (let i = 0; i < many; i++) {
    const x = rand() * w,
      y = rand() * ht,
      r = (0.8 + rand() ** 3 * 6) * unit;
    pen.fillStyle = rand() > 0.35 ? 'rgba(30,18,10,.3)' : 'rgba(230,200,160,.16)';
    pen.beginPath();
    pen.ellipse(x, y, r * 1.2, r, rand() * 3, 0, 7);
    pen.fill();
  }
}
// top and bottom are kept clear for the writing
function paintDig(canvas, dig, { top = 0, bottom = 0 } = {}) {
  const size = Math.min(2, devicePixelRatio || 1),
    w = Math.round(canvas.clientWidth * size),
    ht = Math.round(canvas.clientHeight * size);
  if (!w || !ht) return;
  const room = ht - (top + bottom) * size,
    k = Math.min(w / DIG_BOX.w, room / DIG_BOX.h),
    left = w / 2 - 500 * k,
    up = top * size + room / 2 - 280 * k,
    { field, rim } = digField(dig),
    [cw, ch] = DIG_CELLS,
    gone = dig.done ? 1.02 : dig.day / DIG_DAYS,
    before = (dig.day - 1) / DIG_DAYS;
  canvas.width = w;
  canvas.height = ht;
  const pen = canvas.getContext('2d');
  // The bottom of the hole
  pen.fillStyle = '#35251b';
  pen.fillRect(0, 0, w, ht);
  pen.globalAlpha = 0.35;
  drawSoil(pen, w, ht, k);
  pen.globalAlpha = 1;
  pen.fillStyle = 'rgba(38,26,18,.62)';
  pen.fillRect(0, 0, w, ht);

  // The bones, lit from above
  const bones = sheet(w, ht),
    b = bones.getContext('2d');
  b.setTransform(dig.flip ? -k : k, 0, 0, k, dig.flip ? left + 1000 * k : left, up);
  dig.animal.draw(new Bones(b));
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'source-atop';
  const light = b.createLinearGradient(0, up, 0, up + 560 * k);
  light.addColorStop(0, 'rgba(255,248,225,.16)');
  light.addColorStop(1, 'rgba(70,40,15,.34)');
  b.fillStyle = light;
  b.fillRect(0, 0, w, ht);
  pen.shadowColor = 'rgba(0,0,0,.65)';
  pen.shadowBlur = 9 * k;
  pen.shadowOffsetY = 6 * k;
  pen.drawImage(bones, 0, 0);
  pen.shadowColor = 'transparent';

  // Where the soil still is, and a dusting over what came off today
  const mw = Math.round(Math.min(w, 640)),
    mh = Math.round((mw * ht) / w),
    mask = sheet(mw, mh),
    dust = sheet(mw, mh),
    mp = mask.getContext('2d'),
    dp = dust.getContext('2d'),
    soilBits = mp.createImageData(mw, mh),
    dustBits = dp.createImageData(mw, mh),
    step = w / mw;
  for (let y = 0; y < mh; y++)
    for (let x = 0; x < mw; x++) {
      const gx = (((x * step - left) / k - DIG_BOX.x) / DIG_BOX.w) * cw - 0.5,
        gy = (((y * step - up) / k - DIG_BOX.y) / DIG_BOX.h) * ch - 0.5,
        x0 = Math.floor(gx),
        y0 = Math.floor(gy);
      let v = 2,
        e = 1;
      if (x0 >= 0 && y0 >= 0 && x0 < cw - 1 && y0 < ch - 1) {
        const at = y0 * cw + x0,
          fx = gx - x0,
          fy = gy - y0,
          mix = f => (f[at] * (1 - fx) + f[at + 1] * fx) * (1 - fy) + (f[at + cw] * (1 - fx) + f[at + cw + 1] * fx) * fy;
        v = mix(field);
        e = mix(rim);
      }
      const o = (y * mw + x) * 4 + 3;
      soilBits.data[o] = Math.max(0, Math.min(1, Math.max((v - gone) * 110, e * 30) + 0.5)) * 255;
      if (!dig.done) {
        dustBits.data[o - 3] = 150;
        dustBits.data[o - 2] = 112;
        dustBits.data[o - 1] = 74;
        dustBits.data[o] = Math.max(0, Math.min(1, (v - before) * 40)) * 70;
      }
    }
  mp.putImageData(soilBits, 0, 0);
  dp.putImageData(dustBits, 0, 0);
  pen.drawImage(dust, 0, 0, w, ht);

  const soil = sheet(w, ht),
    sp = soil.getContext('2d');
  drawSoil(sp, w, ht, k);
  sp.globalCompositeOperation = 'destination-in';
  sp.drawImage(mask, 0, 0, w, ht);
  // The cut side of the soil: a darker copy, a little lower
  const side = sheet(w, ht),
    dk = side.getContext('2d');
  dk.drawImage(soil, 0, 0);
  dk.globalCompositeOperation = 'source-atop';
  dk.fillStyle = 'rgba(24,14,8,.62)';
  dk.fillRect(0, 0, w, ht);
  pen.shadowColor = 'rgba(0,0,0,.7)';
  pen.shadowBlur = 20 * k;
  pen.shadowOffsetY = 8 * k;
  pen.drawImage(side, 0, 9 * k);
  pen.shadowColor = 'transparent';
  pen.drawImage(soil, 0, 0);
}
// Paints it once it has a size, and again if that changes
function digCanvas(dig, room, className = '') {
  const c = h('canvas', { className });
  let was = '';
  const paint = () => {
    if (!c.isConnected) return watch.disconnect();
    const now = c.clientWidth + 'x' + c.clientHeight;
    if (now === was) return;
    was = now;
    paintDig(c, dig, typeof room === 'function' ? room() : room);
  };
  const watch = new ResizeObserver(paint);
  requestAnimationFrame(() => c.isConnected && watch.observe(c));
  return c;
}

/* ----- The page ----- */
function drawDig(view, asked) {
  const now = digNow(),
    past = [];
  for (let i = now.i - (now.done ? 0 : 1); i >= 0; i--) past.push(digAt(i));
  const dig = past.find(d => d.key === asked) || now,
    list = digGuesses(dig),
    last = list[list.length - 1],
    room = () => (innerWidth > 700 ? { top: dig.done ? 126 : 104, bottom: 92 } : { top: dig.done ? 190 : 130, bottom: 150 });
  const box = h('div', { className: 'dig' }, digCanvas(dig, room));
  box.firstChild.setAttribute('role', 'img');
  box.firstChild.setAttribute('aria-label', dig.done ? `The skeleton of ${dig.animal.a}` : `Bones partly covered in soil, day ${dig.day} of ${DIG_DAYS}`);

  let seen = '';
  try {
    seen = localStorage.getItem(DIG_SEEN) || '';
    if (dig === now) localStorage.setItem(DIG_SEEN, `${dig.key} ${dig.day}`);
  } catch (e) {
    /* then nothing gets brushed off */
  }
  const [key, day] = seen.split(' ');
  if (dig === now && key === dig.key && +day < dig.day) {
    const old = digCanvas({ ...dig, day: +day, done: false }, room, 'dig-old');
    old.setAttribute('aria-hidden', 'true');
    old.onanimationend = () => old.remove();
    box.append(old);
  }

  const left = DIG_DAYS - dig.day;
  box.append(
    h(
      'div',
      { className: 'dig-top' },
      h('button', { onclick: () => go('home') }, '‹ Home'),
      h('h1', null, dig.done ? firstUpper(dig.animal.name) : `Day ${dig.day} of the dig`),
      h('p', null, dig.done ? `${dig.animal.when}. ${dig.animal.fact}` : left === 1 ? 'The last of the soil goes tomorrow' : `A little soil goes each day, with ${left} days to go`)
    )
  );
  const low = h('div', { className: 'dig-low' });
  if (dig.done) low.append(h('p', null, h('b', null, digResult(dig)), dig === now ? h('span', null, `A new dig starts on ${digDate(dig.next)}`) : h('span', null, `Out on ${digDate(dig.out)}`)));
  else {
    const guess = h('input', { placeholder: last ? 'Changed your mind?' : 'What do you think it is?', autocomplete: 'off', maxLength: 60 });
    guess.setAttribute('aria-label', 'Your guess');
    if (last) low.append(h('p', null, h('b', null, last.said), h('span', null, `Your guess, ${digDate(last.day)}`)));
    low.append(
      h(
        'form',
        {
          onsubmit: e => {
            e.preventDefault();
            if (!guess.value.trim()) return guess.focus();
            const answer = digGuess(guess.value.trim().replace(/^(?:an? |the )/i, ''));
            draw();
            say(answer);
          }
        },
        guess,
        h('button', { className: 'solid' }, 'Guess')
      )
    );
  }
  const others = [...(dig === now ? [] : [now]), ...past.filter(d => d !== dig && d.key !== now.key && d.key !== dig.key)].slice(0, 4);
  if (others.length)
    low.append(h('nav', null, ...others.map(d => h('button', { onclick: () => go('dig', d === now ? '' : d.key) }, d === now ? 'Today’s dig' : firstUpper(d.animal.name)))));
  box.append(low);
  view.append(box);
}

// The small one on the home screen
function digCorner() {
  const dig = digNow(),
    list = digGuesses(dig);
  const b = h(
    'button',
    { className: 'corner digging', onclick: () => go('dig') },
    digCanvas(dig, {}),
    h('b', null, dig.done ? 'The dig is finished' : `Day ${dig.day} of the dig`),
    h('span', null, dig.done ? 'See what it was' : list.length ? `You think: ${short(list[list.length - 1].said, 16)}` : 'What is it?')
  );
  return b;
}
