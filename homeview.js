// The home screen on the iPad and the PC: a room with a big window, and what it's like outside where I live.
// The sun is where it really is for my town (jarSun), and the clouds are from the weather, so it's bright when it's
// bright and dark when it's dark. The view is made from the real shape of hills in County Cork (home/view/).
// The room is two pictures, by day and with the lamps on (home/day.webp, home/lamps.webp), mixed as the light goes.
// Both have a hole where the window is. The photo of the day from the window's list (views.js) is in a frame on the wall.
// Phones have the orbit instead.
'use strict';

// The salt flat's photo is too small to fill the screen
const HOME_PHOTOS = VIEWS.filter(v => !v.live && v.name !== 'Salar de Uyuni, Bolivia');
const HOME_FROM = Date.UTC(2026, 11, 25) - HOME_PHOTOS.findIndex(v => v.name === 'Reine, Norway') * 86400000; // starts in Norway
function homePhoto() {
  const d = new Date();
  return HOME_PHOTOS[Math.abs((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - HOME_FROM) / 86400000) % HOME_PHOTOS.length];
}
// Where things are in the room's picture, which is 1920 by 1080: left, top, width, height
const HOME_ROOM = {
  glass: [660, 349, 599, 252],
  gym: [321, 409, 217, 377],
  desk: [739, 607, 442, 144],
  board: [1362, 370, 160, 146],
  frame: [352, 303, 158, 94],
  shelf: [1372, 523, 276, 215]
};
function svgEl(tag, props, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in props) el.setAttribute(k, props[k]);
  el.append(...kids);
  return el;
}
const roomBox = ([x, y, width, height]) => ({ x, y, width, height });

// How the view looks at different heights of the sun, in degrees
const OUTSIDE = [
  [-10, 'night'],
  [-4.5, 'dusk'],
  [1, 'gold'],
  [8, 'day']
];
// How grey it is, and how much mist is in the way
const ROOM_WEATHER = {
  'partly cloudy': [0.25, 0],
  cloudy: [1, 0],
  foggy: [1, 0.6],
  showery: [0.6, 0.1],
  drizzling: [1, 0.2],
  raining: [1, 0.3],
  snowing: [1, 0.45],
  stormy: [1, 0.3]
};
const clamp01 = n => Math.max(0, Math.min(1, n));
// What the window and the room should look like at a time
function roomLight(now) {
  const high = jarSun(now),
    w = db.weather,
    [grey, mist] = (w && w.day === dayKey(now) && ROOM_WEATHER[w.sky]) || [0, 0],
    step = Math.max(0, OUTSIDE.filter(o => o[0] <= high).length - 1),
    from = OUTSIDE[step],
    to = OUTSIDE[Math.min(step + 1, OUTSIDE.length - 1)],
    mix = from === to ? 0 : clamp01((high - from[0]) / (to[0] - from[0])),
    // Clouds bring the evening in sooner
    day = clamp01((high - grey * 2 + 4) / 10);
  return { from: from[1], to: to[1], mix, grey, mist, day: day * day * (3 - 2 * day), high };
}
function paintRoom(room) {
  const l = roomLight(new Date()),
    set = (name, picture, opacity) => {
      const el = room.querySelector('.' + name);
      el.style.opacity = opacity;
      // Only fetched once it's needed
      if (opacity > 0 && el.getAttribute('href') !== picture) el.setAttribute('href', picture);
    },
    view = name => `home/view/${name}.jpg`;
  set('clear-from', view(l.from), l.grey < 1 ? 1 : 0);
  set('clear-to', view(l.to), l.grey < 1 ? l.mix : 0);
  room.querySelector('.clouds').style.opacity = l.grey;
  set('grey-from', view(l.from + '-grey'), l.grey ? 1 : 0);
  set('grey-to', view(l.to + '-grey'), l.grey ? l.mix : 0);
  const mist = Math.round(20 + 175 * l.day);
  room.querySelector('.mist').setAttribute('fill', `rgb(${mist},${mist + 5},${mist + 10})`);
  room.querySelector('.mist').style.opacity = l.mist;
  set('by-day', 'home/day.webp', l.day);
  room.querySelector('.dull').style.opacity = l.grey * l.day * 0.13;
  room.querySelector('.photo-dim').style.opacity = 0.5 * (1 - l.day);
  document.body.classList.toggle('bright', l.day > 0.5 && !document.body.classList.contains('night'));
}
let roomTick = 0,
  roomWeather = 0; // when the weather was last asked for

// The most urgent thing in each part of Homebase
function roomParts() {
  const jobs = homeItems(),
    college = inFolder('College')
      .filter(t => !db.notes[t].parent && t !== 'Study plan' && openTasksOf(t).length)
      .map(noteItem)
      .sort((a, b) => a.rank - b.rank)[0],
    project = jobs.find(i => i.kind === 'projects'),
    gymDone = db.gym.last === dayKey(),
    under = (i, none) => (i ? firstUpper(i.next || i.title) + (i.due ? ', ' + dueText(i.due) : '') : none),
    parts = [
      { name: 'College', under: under(college, 'Nothing left to do'), rank: college ? college.rank : 999, at: 'desk', open: () => go('area', 'College') },
      { name: 'Projects', under: under(project, 'Nothing left to do'), rank: project ? project.rank : 999, at: 'board', open: () => go('area', 'Projects') },
      {
        name: 'Gym',
        under: isSick() ? 'Not today, you’re sick' : gymDone ? 'Done today' : SPLIT[db.gym.next],
        rank: 999,
        at: 'gym',
        open: () => go('note', 'Gym')
      },
      { name: 'Games', under: 'City, jar, radio', rank: 999, at: 'shelf', open: () => go('games') }
    ];
  // Only something with a date, or that I've started, is worth the orange
  const first = parts.reduce((a, b) => (b.rank < a.rank ? b : a));
  first.first = first.rank < 900 && !isSick();
  return parts;
}
// Small links on the right: a sick day, the debrief when it's due, and Life with anything in the inbox for today
function roomExtras() {
  const life = homeItems().find(i => i.kind === 'life' && i.title !== 'Gym' && i.rank <= 0);
  return [
    isSick() && { text: 'Sick day. See what to do', open: () => go('sick') },
    !isSick() && debriefDue() && { text: 'Weekly debrief is ready', open: () => startDebrief() },
    life && { text: `${firstUpper(life.next)}, ${dueText(life.due)}`, open: life.open },
    { text: 'Life', open: () => go('area', 'Life') }
  ].filter(Boolean);
}
function drawHomeView(view) {
  const v = homePhoto(),
    parts = roomParts(),
    [fx, fy, fw, fh] = HOME_ROOM.frame,
    inFrame = { x: fx + 7, y: fy + 7, width: fw - 14, height: fh - 14 },
    glass = roomBox(HOME_ROOM.glass),
    photo = svgEl('image', { ...inFrame, preserveAspectRatio: 'xMidYMid slice', href: v.src }),
    frame = svgEl(
      'g',
      {},
      svgEl('rect', { x: fx + 3, y: fy + 6, width: fw, height: fh, fill: '#000', opacity: 0.28 }),
      svgEl('rect', { x: fx, y: fy, width: fw, height: fh, fill: '#17181a' }),
      photo,
      svgEl('rect', { ...inFrame, class: 'photo-dim', fill: '#140d06' })
    ),
    credit = h('a', { href: v.link, target: '_blank', rel: 'noopener' }, `${v.name}. Photo: ${v.credit}`),
    show = on => {
      frame.style.display = on ? '' : 'none';
      credit.hidden = !on;
    };
  // No internet, so the frame comes off the wall, and it looks again every minute
  photo.addEventListener('error', () => {
    show(false);
    setTimeout(() => photo.isConnected && photo.setAttribute('href', v.src), 60000);
  });
  photo.addEventListener('load', () => show(true));
  show(false);
  const pane = name => svgEl('image', { ...glass, class: name, preserveAspectRatio: 'none' }),
    whole = { width: 1920, height: 1080 },
    room = svgEl(
      'svg',
      { class: 'hv-room', viewBox: '0 0 1920 1080', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
      svgEl('rect', { ...glass, fill: '#0b1220' }),
      pane('clear-from'),
      pane('clear-to'),
      svgEl('g', { class: 'clouds' }, pane('grey-from'), pane('grey-to')),
      svgEl('rect', { ...glass, class: 'mist' }),
      svgEl('image', { ...whole, href: 'home/lamps.webp' }),
      svgEl('image', { ...whole, class: 'by-day' }),
      svgEl('rect', { ...whole, class: 'dull', fill: '#0c1420' }),
      frame
    );
  // The things in the room open too. The window and the photo open the big window
  const tap = (at, open) => {
    const spot = svgEl('rect', { ...roomBox(HOME_ROOM[at]), fill: 'transparent' });
    spot.addEventListener('click', open);
    room.append(spot);
  };
  tap('glass', () => go('window'));
  tap('frame', () => go('window'));
  parts.forEach(p => tap(p.at, p.open));
  view.append(
    h(
      'div',
      { className: 'hv' },
      room,
      h('div', { className: 'hv-shade' }),
      h(
        'div',
        { className: 'hv-top' },
        h('div', { id: 'clock', className: 'hv-clock' }),
        h('div', { className: 'hv-date' }, h('b', { id: 'date' }), h('span', { id: 'weather' }))
      ),
      h(
        'div',
        { className: 'hv-parts' },
        ...parts.map(p =>
          h('button', { className: p.first ? 'soon' : '', onclick: p.open }, h('b', null, p.name), h('span', null, p.under))
        )
      ),
      h(
        'div',
        { className: 'hv-foot' },
        credit,
        h('nav', null, ...roomExtras().map(x => h('button', { onclick: x.open }, x.text)))
      )
    )
  );
  drawClock();
  drawWeather();
  clearInterval(roomTick);
  const tick = () => {
    if (!room.isConnected) return clearInterval(roomTick);
    if (Date.now() - roomWeather > 1800000) {
      roomWeather = Date.now();
      loadWeather().then(() => room.isConnected && paintRoom(room));
    }
    paintRoom(room);
  };
  tick();
  roomTick = setInterval(tick, 60000);
}
