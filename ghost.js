// The ghost. When somebody comes into the room it leans in, says one line and leaves.
// It knows from the front camera, by comparing tiny grey pictures (64 by 48 dots) a couple of times a second.
// Each one is thrown away as soon as the next arrives. Nothing is saved or sent, and it can't tell who anyone is.
// This setting belongs to one device, so it's kept apart from the notes and never synced.
'use strict';

const GHOST_KEY = 'homebase-ghost';
const GHOST_STAYS = 8000;
const EYE_W = 64,
  EYE_H = 48;
let ghost = { on: false, mins: 10 }; // mins: how long the room has to be still before it counts as empty
try {
  ghost = { ...ghost, ...JSON.parse(localStorage.getItem(GHOST_KEY)) };
} catch (e) {
  /* first run, or storage is blocked */
}
function saveGhost() {
  try {
    localStorage.setItem(GHOST_KEY, JSON.stringify(ghost));
  } catch (e) {
    /* works until the page is closed */
  }
}

/* ----- Has anything moved? ----- */
// How much of the picture changed, from 0 to 1, or null if it can't say
function changed(a, b) {
  let sumA = 0,
    sumB = 0;
  for (let i = 0; i < a.length; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const gain = (sumA + a.length) / (sumB + b.length);
  if (gain > 1.25 || gain < 0.8) return null; // a light went on or off
  const diff = new Uint8Array(a.length),
    count = new Uint16Array(256);
  for (let i = 0; i < a.length; i++) {
    diff[i] = Math.min(255, Math.abs(a[i] - b[i] * gain));
    count[diff[i]]++;
  }
  // The middle dot shows how grainy the camera is right now, so a dim room doesn't look like movement
  let middle = 0;
  for (let n = 0; (n += count[middle]) < a.length / 2; ) middle++;
  const least = Math.max(14, middle * 6);
  let moved = 0;
  for (const d of diff) if (d > least) moved++;
  return moved / diff.length;
}

// Decides when somebody has arrived: the room was still for a while, and now something big is moving.
// Small movements, like typing, are enough to know that you're still there.
const room = { still: Date.now(), empty: false, big: [], small: 0 };
function someoneHere() {
  Object.assign(room, { still: Date.now(), empty: false, big: [], small: 0 });
}
function noticed(amount, now) {
  if (amount === null) return 0;
  if (!room.empty) {
    if (amount > 0.004) room.still = now;
    else if (now - room.still > ghost.mins * 60000) room.empty = true;
    return 0;
  }
  room.big = [...room.big, amount > 0.02].slice(-3);
  room.small = amount > 0.004 ? room.small + 1 : Math.max(0, room.small - 0.5);
  const away = now - room.still;
  if (room.big.filter(Boolean).length > 1) {
    someoneHere();
    return away;
  }
  if (room.small > 40) someoneHere(); // came in without being noticed, so it's too late to say hello
  return 0;
}

/* ----- The camera ----- */
let eye = null, // { stream, video, at, time }
  eyeOpening = false,
  eyeProblem = '',
  lastLook = null;
const looker = document.createElement('canvas');
looker.width = EYE_W;
looker.height = EYE_H;
const lookerPen = looker.getContext('2d', { willReadFrequently: true });

async function openEye() {
  if (eye || eyeOpening || !ghost.on || document.hidden) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    eyeProblem = "This browser won't let Homebase use a camera.";
    return drawEye();
  }
  eyeOpening = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 5, max: 30 } }
    });
    // Turned off, or gone to the background, while it was asking
    if (!ghost.on || document.hidden) return stream.getTracks().forEach(t => t.stop());
    const video = h('video', { className: 'ghost-eye', muted: true, playsInline: true, srcObject: stream });
    video.setAttribute('aria-hidden', 'true');
    document.body.append(video);
    const mine = (eye = { stream, video, at: Date.now(), time: 0 });
    stream.getTracks().forEach(t => (t.onended = () => eye === mine && closeEye()));
    eyeProblem = '';
    someoneHere();
    video.play().catch(() => {});
  } catch (e) {
    eyeProblem =
      e.name === 'NotAllowedError'
        ? "Homebase isn't allowed to use the camera. On the iPad go to Settings, Safari, Camera and pick Ask or Allow, then open Homebase again."
        : e.name === 'NotFoundError'
          ? 'There is no camera on this device.'
          : "The camera wouldn't start. Something else might be using it.";
  } finally {
    eyeOpening = false;
    drawEye();
  }
}
function closeEye() {
  if (!eye) return;
  eye.stream.getTracks().forEach(t => t.stop());
  eye.video.srcObject = null;
  eye.video.remove();
  eye = lastLook = null;
  drawEye();
}

function glance() {
  lookerPen.drawImage(eye.video, 0, 0, EYE_W, EYE_H);
  const { data } = lookerPen.getImageData(0, 0, EYE_W, EYE_H),
    grey = new Uint8Array(EYE_W * EYE_H);
  for (let i = 0; i < grey.length; i++)
    grey[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8;
  const amount = lastLook && changed(grey, lastLook);
  lastLook = grey;
  return amount;
}
function eyeTick() {
  if (ghostUp && (recording || isNight())) ghostAway();
  if (!eye) return;
  const now = Date.now(),
    asleep = isNight();
  // Closed at night: the camera gives nothing, and turning over in bed doesn't wake it
  eye.stream.getVideoTracks().forEach(t => t.enabled === asleep && (t.enabled = !asleep));
  if (asleep) {
    eye.at = now;
    lastLook = null;
    someoneHere();
    return drawEye();
  }
  const { video } = eye;
  if (video.currentTime !== eye.time) {
    eye.time = video.currentTime;
    eye.at = now;
  } else {
    // The iPad can quietly freeze the picture, for a call or another app. Start again.
    if (now - eye.at > 15000) closeEye();
    return;
  }
  if (video.readyState < 2) return;
  const amount = glance(),
    away = noticed(amount, now);
  drawEye(amount);
  if (away && !cover && !busy() && !rareUp) showGhost(away);
}

/* ----- What it says ----- */
function awayText(ms) {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return plural(mins, 'minute');
  const hours = Math.round(mins / 60);
  return hours === 1 ? 'about an hour' : `about ${hours} hours`;
}
let lastLine = '';
// Two short parts, always true, and never about college because that stays off the home screen
function ghostLine(away) {
  const w = db.weather,
    hr = new Date().getHours(),
    job = homeItems()
      .filter(i => i.kind !== 'college' && i.title !== 'Gym')
      .sort((a, b) => a.rank - b.rank)[0],
    what = job && short(firstUpper(job.next || job.title), 48),
    gone = away && awayText(away);
  if (isSick()) return ['Back to bed, you.', 'It’s a sick day.'];
  const lines = [
    gone && ['Ah, you’re back.', `Nobody moved in here for ${gone}.`],
    gone && [firstUpper(gone) + '.', 'I was starting to enjoy the quiet.'],
    ['Oh, it’s you.', 'I thought it was somebody scary.'],
    ['Don’t mind me.', 'I only live here.'],
    ['I touched nothing.', 'I can’t. I go right through it.'],
    ['Boo.', 'Sorry. Force of habit.'],
    what && ['You’re just in time.', what + '.'],
    what && ['I’d do it myself, but no hands.', what + '.'],
    db.gym.last === dayKey()
      ? ['Gym done already?', 'I’ve been skipping it since I died.']
      : ['Next at the gym:', `${SPLIT[db.gym.next].toLowerCase()}. I’ll mind the room.`],
    w && w.day === dayKey() && [`${w.temp}° and ${w.sky} out there.`, 'I’m staying in.'],
    hr >= 21 && ['Late one?', 'I’m on nights myself.'],
    hr >= 5 && hr < 11 && ['Morning.', 'I’m usually gone by now.']
  ].filter(l => l && l[0] !== lastLine);
  const line = lines[Math.floor(Math.random() * lines.length)];
  lastLine = line[0];
  return line;
}

/* ----- The ghost ----- */
let ghostUp = null,
  ghostTimer = 0;
function showGhost(away) {
  if (ghostUp) ghostUp.remove();
  clearTimeout(ghostTimer);
  const [top, under] = ghostLine(away),
    el = h('div', { className: 'ghost' });
  el.setAttribute('role', 'status');
  el.innerHTML = `<svg viewBox="0 0 288 440" aria-hidden="true">
    <path d="M0 410V170C0 60 60 2 144 2s144 58 144 168v240c-28-34-50-34-72 0s-50 34-72 0-50-34-72 0-44 34-72 0Z"/>
    <g class="ghost-eyes"><ellipse cx="91" cy="151" rx="31" ry="41"/><ellipse cx="197" cy="151" rx="31" ry="41"/>
    <circle cx="79" cy="146" r="12"/><circle cx="185" cy="146" r="12"/></g>
    <ellipse cx="144" cy="242" rx="19" ry="24"/></svg>`;
  el.append(h('p', null, h('b', null, top), h('span', null, under)));
  document.body.append(el);
  ghostUp = el;
  ghostTimer = setTimeout(ghostAway, GHOST_STAYS);
}
function ghostAway() {
  const el = ghostUp;
  if (!el) return;
  ghostUp = null;
  clearTimeout(ghostTimer);
  el.classList.add('leaving');
  setTimeout(() => el.remove(), 800);
}

/* ----- On and off ----- */
function setGhost(on) {
  ghost.on = on;
  saveGhost();
  eyeProblem = '';
  if (on) openEye();
  else {
    closeEye();
    ghostAway();
  }
  drawEye();
  return on
    ? 'The ghost is on. It watches for someone coming in, and nothing it sees is saved or sent.'
    : 'The ghost is gone and the camera is off.';
}
// "ghost off", "turn the ghost on", "show me the ghost"
function ghostCommand(l) {
  const m =
    l.match(/^(?:turn |switch )?(?:the |my )?ghost (on|off)$/) ||
    l.match(/^(?:turn|switch) (on|off) (?:the |my )?ghost$/);
  if (m) return setGhost(m[1] === 'on');
  if (/^(show|see|test)( me)? (the |my )?ghost$/.test(l)) {
    showGhost(0);
    return 'There it is.';
  }
  return null;
}

// Says in Settings what the camera is doing
function drawEye(amount) {
  const line = $('ghostSees');
  if (!line) return;
  $('ghostSwitch').textContent = ghost.on ? 'Turn the ghost and camera off' : 'Turn the ghost on';
  line.textContent = !ghost.on
    ? 'The camera is off.'
    : eyeProblem ||
      (!eye
        ? 'The camera is starting. If nothing happens, tap the screen once.'
        : isNight()
          ? 'It’s night, so the camera is closed until morning.'
          : amount > 0.02
            ? 'The camera is on. I can see somebody moving.'
            : amount > 0.004
              ? 'The camera is on. I can see a small movement.'
              : 'The camera is on. Nothing is moving.');
}
function ghostSettings() {
  const wait = h(
    'select',
    { id: 'ghostMins' },
    ...[2, 5, 10, 20, 30, 60].map(n => h('option', { value: n, selected: n === ghost.mins }, plural(n, 'minute')))
  );
  wait.onchange = () => {
    ghost.mins = +wait.value;
    saveGhost();
    say(`It says hello after the room has been still for ${plural(ghost.mins, 'minute')}.`);
  };
  setTimeout(drawEye); // once it's on the page
  return h(
    'div',
    null,
    h('h2', null, 'The ghost'),
    soft(
      'When someone comes into the room, a ghost leans in, says one line and leaves. The camera stays on while Homebase is open, except at night. It only checks if something moved: no picture is saved or sent. For this device only.'
    ),
    h('div', { className: 'form' }, h('label', null, 'Say hello after the room has been still for', wait)),
    h(
      'div',
      { className: 'row' },
      h('button', { id: 'ghostSwitch', className: 'solid', onclick: () => say(setGhost(!ghost.on)) }, ''),
      h('button', { className: 'quiet', onclick: () => showGhost(0) }, 'Show me the ghost')
    ),
    h('p', { className: 'soft', id: 'ghostSees' })
  );
}

// A tap anywhere sends it away. If the camera hasn't started, a tap also gives the iPad a reason to allow it.
document.addEventListener(
  'click',
  e => {
    if (e.target.closest?.('#ghostSwitch')) return;
    ghostAway();
    if (!eye && !eyeProblem) openEye();
  },
  true
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) closeEye();
  else openEye();
});
setInterval(eyeTick, 400);
// If the camera was cut off, try again now and then
setInterval(() => !eyeProblem && openEye(), 20000);
openEye();
