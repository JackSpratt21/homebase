// The home screen on the iPad and the PC: a room with a big window, and a real photo of somewhere new in it every day.
// The room is one picture (home/room.webp) with a hole where the window is, and the photo goes behind it.
// The photos are the window's (views.js). Not its live cameras, because those have to be shown whole.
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
  shelf: [1372, 523, 276, 215]
};
function svgEl(tag, props, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in props) el.setAttribute(k, props[k]);
  el.append(...kids);
  return el;
}
const roomBox = ([x, y, width, height]) => ({ x, y, width, height });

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
    photo = svgEl('image', { ...roomBox(HOME_ROOM.glass), preserveAspectRatio: 'xMidYMid slice', href: v.src }),
    credit = h('a', { href: v.link, target: '_blank', rel: 'noopener' }, `${v.name}. Photo: ${v.credit}`),
    show = on => {
      photo.style.display = on ? '' : 'none';
      credit.hidden = !on;
    };
  // No internet, so it's dark outside, and it looks again every minute
  photo.addEventListener('error', () => {
    show(false);
    setTimeout(() => photo.isConnected && photo.setAttribute('href', v.src), 60000);
  });
  photo.addEventListener('load', () => show(true));
  const room = svgEl(
    'svg',
    { class: 'hv-room', viewBox: '0 0 1920 1080', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
    svgEl('rect', { ...roomBox(HOME_ROOM.glass), fill: '#101a2b' }),
    photo,
    svgEl('image', { width: 1920, height: 1080, href: 'home/room.webp' })
  );
  // The things in the room open too. The window opens the big window
  const tap = (at, open) => {
    const spot = svgEl('rect', { ...roomBox(HOME_ROOM[at]), fill: 'transparent' });
    spot.addEventListener('click', open);
    room.append(spot);
  };
  tap('glass', () => go('window'));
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
}
