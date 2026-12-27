// The home screen: a room with a big window, what it's like outside where I live, and a picture for each part of Homebase.
// The sun is where it really is for my town (jarSun), and the clouds are from the weather, so it's bright when it's
// bright and dark when it's dark. The view is made from the real shape of hills in County Cork (home/view/).
// The room is two pictures, by day and with the lamps on (home/day.webp, home/lamps.webp), mixed as the light goes.
// Both have holes where the window and the photo on the wall are. The photo of the day is from the window's list (views.js).
'use strict';

// The salt flat's photo is too small to fill the screen
const HOME_PHOTOS = VIEWS.filter(v => !v.live && v.name !== 'Salar de Uyuni, Bolivia');
const HOME_FROM = Date.UTC(2026, 11, 25) - HOME_PHOTOS.findIndex(v => v.name === 'Reine, Norway') * 86400000; // starts in Norway
function homePhoto() {
  const d = new Date();
  return HOME_PHOTOS[Math.abs((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - HOME_FROM) / 86400000) % HOME_PHOTOS.length];
}
// Where the holes are in the room's picture, which is 1920 by 1440: left, top, width, height
const HOME_ROOM = {
  glass: [558, 138, 888, 506],
  frame: [202, 260, 131, 127]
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
}
let roomTick = 0,
  roomWeather = 0; // when the weather was last asked for

// A picture for each part of Homebase, with the most urgent thing in it
function homeTiles() {
  const jobs = homeItems(),
    college = inFolder('College')
      .filter(t => !db.notes[t].parent && t !== 'Study plan' && openTasksOf(t).length)
      .map(noteItem)
      .sort((a, b) => a.rank - b.rank)[0],
    project = jobs.find(i => i.kind === 'projects'),
    life = jobs.find(i => i.kind === 'life' && i.title !== 'Gym'),
    dig = digNow(),
    team = needsMe(),
    working = openProjects().filter(isWorkingOn),
    item = (name, picture, i, none, area) => ({
      name,
      picture,
      under: i ? firstUpper(i.next || i.title) : none,
      when: i && i.due ? dueWord(i.due) : '',
      rank: i ? i.rank : 999,
      open: () => go('area', area || name)
    }),
    tiles = [
      item('College', 'book', college, 'Nothing left to do'),
      item('Projects', 'laptop', project, 'Nothing left to do'),
      {
        name: 'Gym',
        picture: 'gym',
        under: isSick() ? 'Not today, you’re sick' : db.gym.last === dayKey() ? 'Done today' : SPLIT[db.gym.next],
        rank: 999,
        open: () => go('note', 'Gym')
      },
      { name: 'Games', picture: 'games', under: dig.done ? 'City, jar, dig' : `The dig, day ${dig.day}`, rank: 999, open: () => go('games') },
      item('Life', 'life', life, 'Inbox clear'),
      {
        name: 'AI team',
        picture: 'team',
        under: meetingBusy ? 'In a meeting' : working.length ? `Working on ${working.length > 1 ? `${working.length} projects` : projectName(working[0], 26)}` : team.length ? `${plural(team.length, 'thing')} need${team.length === 1 ? 's' : ''} you` : 'All free',
        rank: 999,
        open: () => go('office')
      }
    ];
  // Only something with a date, or that I've started, is worth the orange
  const first = tiles.reduce((a, b) => (b.rank < a.rank ? b : a));
  first.first = first.rank < 900 && !isSick();
  return tiles;
}
// Above the pictures, and only there when it matters: a sick day, and the debrief when it's due
function homeExtras() {
  return [isSick() && { text: 'Sick day. See what to do', open: () => go('sick') }, !isSick() && debriefDue() && { text: 'Weekly debrief is ready', open: () => startDebrief() }].filter(Boolean);
}
function drawHomeView(view) {
  const v = homePhoto(),
    tiles = homeTiles(),
    extras = homeExtras(),
    glass = roomBox(HOME_ROOM.glass),
    frame = roomBox(HOME_ROOM.frame),
    pane = name => svgEl('image', { ...glass, class: name, preserveAspectRatio: 'xMidYMid slice' }),
    whole = { width: 1920, height: 1440 },
    photo = svgEl('image', { ...frame, preserveAspectRatio: 'xMidYMid slice', href: v.src }),
    credit = $('photoCredit'),
    room = svgEl(
      'svg',
      { class: 'hv-room', viewBox: '0 0 1920 1440', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
      svgEl('rect', { ...glass, fill: '#0b1220' }),
      pane('clear-from'),
      pane('clear-to'),
      svgEl('g', { class: 'clouds' }, pane('grey-from'), pane('grey-to')),
      svgEl('rect', { ...glass, class: 'mist' }),
      svgEl('rect', { ...frame, fill: '#cfc8ba' }),
      photo,
      svgEl('rect', { ...frame, class: 'photo-dim', fill: '#140d06' }),
      svgEl('image', { ...whole, href: 'home/lamps.webp' }),
      svgEl('image', { ...whole, class: 'by-day' }),
      svgEl('rect', { ...whole, class: 'dull', fill: '#0c1420' })
    );
  // No internet, so the frame is empty, and it looks again every minute
  photo.style.display = 'none';
  photo.addEventListener('load', () => (photo.style.display = ''));
  photo.addEventListener('error', () => {
    photo.style.display = 'none';
    setTimeout(() => photo.isConnected && photo.setAttribute('href', v.src), 60000);
  });
  credit.textContent = `On the wall: ${v.name}. Photo: ${v.credit}`;
  credit.href = v.link;
  // The window and the photo open the big window
  for (const at of ['glass', 'frame']) {
    const spot = svgEl('rect', { ...roomBox(HOME_ROOM[at]), fill: 'transparent' });
    spot.addEventListener('click', () => go('window'));
    room.append(spot);
  }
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
      extras.length ? h('nav', { className: 'hv-extras' }, ...extras.map(x => h('button', { onclick: x.open }, x.text))) : null,
      h(
        'nav',
        { className: 'hv-tiles' + (tiles.some(t => t.first) ? '' : ' even'), 'aria-label': 'Homebase' },
        ...tiles.map(t =>
          h(
            'button',
            { className: t.first ? 'now' : '', onclick: t.open },
            h('img', { src: tilePicture(t.picture), alt: '' }),
            h('span', null, h('b', null, t.name), h('i', null, t.under), t.when ? h('em', null, t.when) : null)
          )
        )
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
