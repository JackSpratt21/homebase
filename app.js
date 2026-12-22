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
      opinionSettings(),
      syncSettings(),
      nightSettings(),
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
  speak(text); // straight away, while it still counts as your tap, or the iPad stays silent
  heardMorning();
  db.lastMorning = dayKey();
  save();
  if (route().page !== 'home') go('home');
  const light = () => {
    if (!sky || route().page !== 'home') return setTimeout(light, 50);
    say(text);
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
  office: drawOffice,
  find: drawFind,
  settings: drawSettings,
  helper: drawHelper,
  demo: drawDemo,
  app: drawApp,
  solo: drawApp
};
function draw(keep) {
  const view = $('view'),
    r = route(),
    old = view.querySelector('.page'),
    top = keep === true && old ? old.scrollTop : 0;
  if (sky) sky.stop();
  sky = null;
  view.textContent = '';
  document.body.classList.toggle(
    'in-app',
    r.page === 'app' || r.page === 'solo' || (r.page === 'demo' && !!db.notes[r.title])
  );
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
    if (!editing && !document.body.classList.contains('in-app')) draw();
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
    else if (!['team', 'office', 'settings', 'find', 'helper', 'demo'].includes(p) && !editing) draw(true);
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
$('toTeam').onclick = () => go('office');
$('toFind').onclick = () => go('find');
$('hoover').onclick = () => say(runHoover());
$('toSettings').onclick = () => go('settings');

// Talking. Safari in a tab and Chrome can turn speech into text themselves, but an app added to
// the iPad home screen isn't allowed to. There Homebase records you itself and Gemini writes down
// what you said, using the free key from settings.
const Listen = window.SpeechRecognition || window.webkitSpeechRecognition;
const onHomeScreen =
  navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let recording = null;

function micLive(on) {
  $('mic').classList.toggle('live', on);
}
function noMic(why) {
  micLive(false);
  say(why || "I couldn't use the microphone. Tap the box and use the keyboard's mic key instead.");
  $('command').focus();
}

function listenInBrowser() {
  const l = new Listen();
  l.lang = 'en-IE';
  let heard = false;
  micLive(true);
  l.onresult = e => {
    heard = true;
    handle(e.results[0][0].transcript, true);
  };
  l.onerror = e => {
    if (heard || e.error === 'aborted') return;
    if (e.error === 'no-speech') return say("I didn't hear anything. Tap the wave and try again.");
    // The browser has speech-to-text but won't let this page use it, so record instead.
    if (keys.gemini && navigator.mediaDevices?.getUserMedia) {
      l.onend = null;
      micLive(false);
      return startRecording();
    }
    noMic();
  };
  l.onend = () => micLive(false);
  try {
    l.start();
  } catch (e) {
    noMic();
  }
}

// Plain 16 kHz WAV: every browser can make it and Gemini reads it.
function toWav(chunks, rate) {
  const want = 16000,
    all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  const step = rate / want,
    n = Math.floor(all.length / step),
    buf = new DataView(new ArrayBuffer(44 + n * 2)),
    text = (o, s) => [...s].forEach((ch, i) => buf.setUint8(o + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  buf.setUint32(4, 36 + n * 2, true);
  text(8, 'WAVEfmt ');
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true);
  buf.setUint16(22, 1, true);
  buf.setUint32(24, want, true);
  buf.setUint32(28, want * 2, true);
  buf.setUint16(32, 2, true);
  buf.setUint16(34, 16, true);
  text(36, 'data');
  buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, all[Math.floor(i * step)]));
    buf.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  let bin = '';
  const bytes = new Uint8Array(buf.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function startRecording() {
  if (!keys.gemini)
    return noMic(
      'To talk to Homebase from the home screen, add your free Gemini key in Settings. Until then, tap the box and use the keyboard\'s mic key.'
    );
  if (!navigator.mediaDevices?.getUserMedia) return noMic();
  // The audio has to be switched on during the tap, before anything is awaited, or Safari keeps it silent.
  const Ctx = window.AudioContext || window.webkitAudioContext,
    ctx = new Ctx();
  ctx.resume().catch(() => {});
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    ctx.close();
    return noMic(
      e.name === 'NotAllowedError'
        ? 'Homebase is not allowed to use the microphone. On the iPad go to Settings, Safari, Microphone and pick Ask or Allow, then try again.'
        : undefined
    );
  }
  const src = ctx.createMediaStreamSource(stream),
    tap = ctx.createScriptProcessor(4096, 1, 1),
    chunks = [],
    started = Date.now();
  let spoke = 0,
    quietSince = 0;
  tap.onaudioprocess = e => {
    const d = new Float32Array(e.inputBuffer.getChannelData(0));
    chunks.push(d);
    let loud = 0;
    for (let i = 0; i < d.length; i += 16) loud = Math.max(loud, Math.abs(d[i]));
    const now = Date.now();
    if (loud > 0.04) {
      spoke = spoke || now;
      quietSince = 0;
    } else if (spoke && !quietSince) quietSince = now;
    // Stops by itself after a second and a half of quiet, or after 30 seconds
    if ((quietSince && now - quietSince > 1500) || now - started > 30000) finish();
    else if (!spoke && now - started > 7000) finish(true);
  };
  src.connect(tap);
  tap.connect(ctx.destination);
  micLive(true);
  say('Listening. Tap the wave again when you are done.');
  let done = false;
  async function finish(silent) {
    if (done) return;
    done = true;
    recording = null;
    tap.disconnect();
    src.disconnect();
    stream.getTracks().forEach(t => t.stop());
    const rate = ctx.sampleRate;
    ctx.close();
    micLive(false);
    if (silent || !chunks.length) return say("I didn't hear anything. Tap the wave and try again.");
    say('Got it, working out what you said…');
    try {
      const text = await askGemini(
        [
          {
            text:
              'Write down exactly what is said in this recording, in plain text, with nothing added. ' +
              'The speaker is Irish. If nobody speaks, reply with just: (nothing)'
          },
          { inline_data: { mime_type: 'audio/wav', data: toWav(chunks, rate) } }
        ],
        undefined,
        // Quick models first, and 20 seconds each, so you're not left waiting
        { models: [...new Set(['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash', ...MODELS])], perModel: 20000 }
      );
      const said = text.replace(/^["']|["']$/g, '').trim();
      if (!said || /^\(?nothing\)?\.?$/i.test(said))
        return say("I didn't catch that. Tap the wave and try again.");
      $('command').value = '';
      handle(said, true);
    } catch (e) {
      say((e.message || 'Something went wrong.') + ' You can still type, or use the keyboard\'s mic key.');
    }
  }
  recording = () => finish();
}

$('mic').onclick = () => {
  if (recording) return recording();
  if (Listen && !onHomeScreen) return listenInBrowser();
  if (navigator.mediaDevices?.getUserMedia) return startRecording();
  noMic();
};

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
draw();
drawTimer();
loadWeather();
tidyKeys();
say(
  greeting() +
    (db.lastMorning !== dayKey() && new Date().getHours() < 12 ? '. Tap My day to hear what is on.' : '.')
);
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('sw.js').catch(() => {});
