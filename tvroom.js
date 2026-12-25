// The meeting room: a table, a chair for everyone, and a TV on the wall. Iris's drawings come up
// on the TV, and in between it shows who's talking and what they said. Everything else about a
// meeting (the buttons, the answers in full) is still in office.js, under the picture.
// The room is two pictures made in Blender, one with 7 chairs and one with 15. Each has a strip
// of the same chairs lit up, and the one who's talking gets theirs put on top.

const WHOLE_ROOM = { w: 1024, h: 692 };
// Each chair: the middle of its name, the bottom of its name, then the lit chair (x, y, width, height, and where it is along the strip)
const CHAIRS = [
  {
    off: 'hq/tv7.jpg',
    on: 'hq/tv7-lit.webp',
    strip: 888.3,
    at: [
      [64, 517, [0.0, 522.0, 134.2, 135.7, 0.0]],
      [203, 463, [137.1, 467.7, 128.5, 103.5, 137.1]],
      [357, 435, [297.8, 439.9, 115.0, 70.0, 268.5]],
      [512, 426, [455.6, 431.3, 112.8, 58.6, 386.3]],
      [667, 435, [611.3, 439.9, 115.0, 70.7, 502.0]],
      [821, 463, [758.4, 467.7, 128.5, 103.5, 619.8]],
      [960, 517, [889.8, 522.0, 134.2, 135.7, 751.2]]
    ]
  },
  {
    off: 'hq/tv15.jpg',
    on: 'hq/tv15-lit.webp',
    strip: 1262.5,
    at: [
      [51, 502, [0.0, 507.0, 98.5, 97.1, 0.0]],
      [105, 476, [58.6, 480.6, 88.5, 88.5, 101.4]],
      [171, 456, [127.8, 461.3, 84.3, 62.1, 192.8]],
      [240, 443, [199.2, 447.7, 80.7, 50.7, 279.9]],
      [310, 433, [270.6, 437.7, 76.4, 45.0, 363.5]],
      [378, 426, [340.6, 431.3, 73.6, 41.4, 442.7]],
      [445, 424, [409.2, 428.5, 72.1, 38.6, 519.1]],
      [512, 422, [476.3, 427.0, 71.4, 37.8, 594.1]],
      [579, 424, [543.4, 428.5, 72.1, 38.6, 668.4]],
      [646, 426, [609.8, 431.3, 73.6, 42.1, 743.4]],
      [715, 433, [677.0, 437.7, 76.4, 45.7, 819.8]],
      [784, 443, [744.8, 447.7, 80.0, 51.4, 899.0]],
      [853, 456, [811.9, 461.3, 85.0, 62.1, 981.9]],
      [919, 476, [876.9, 481.3, 88.5, 87.8, 1069.7]],
      [973, 502, [925.5, 507.0, 98.5, 97.1, 1161.1]]
    ]
  }
];

let tvPick = null; // what you turned the TV to: { m, turns, at }, until something new is said

// What the TV can show: the last thing said, then every drawing
function onTv(m) {
  const said = [...m.turns].reverse().find(t => !t.me && !t.ideas),
    pics = m.turns.flatMap(t => (t.ideas || []).filter(i => i.svg || sketches.get(i.id || i)).map(idea => ({ t, idea })));
  return [{ t: said || null }, ...pics];
}
function tvNow(m) {
  const all = onTv(m);
  if (reading) {
    const at = reading.turn.ideas ? all.findIndex(s => s.idea && s.t === reading.turn) : -1;
    return { all, at: Math.max(0, at), read: at < 0 ? reading.turn : null };
  }
  if (tvPick && tvPick.m === m && tvPick.turns === m.turns.length && tvPick.at < all.length) return { all, at: tvPick.at };
  const last = all.length - 1;
  // While she draws it's the one she's on. Once everyone's done, it's this round's first drawing
  if (tvDrawing(m)) return { all, at: Math.max(0, all.findIndex(s => s.idea && !s.idea.svg)) || last };
  const mine = m.turns.reduce((n, t, i) => (t.me ? i : n), 0),
    first = all.findIndex(s => s.idea && m.turns.indexOf(s.t) > mine);
  return { all, at: !m.queue.length && !meetingBusy && first > 0 ? first : 0 };
}
const tvDrawing = m => !!meetingBusy && (m.queue[0] === VISUALISER.name || busyNote.startsWith(personOf(VISUALISER)));

// Who sits where: the boss in the middle with Iris beside them, everyone else spread out from there
function roomSeats(people) {
  const plan = CHAIRS[people.length > 7 ? 1 : 0],
    mid = (plan.at.length - 1) / 2,
    rest = people.filter(a => a !== db.boss && a !== VISUALISER),
    here = rest.slice(0, plan.at.length - (people.includes(VISUALISER) ? 2 : 1)),
    left = Math.floor((here.length + (people.includes(VISUALISER) ? 1 : 0)) / 2),
    row = people.includes(VISUALISER)
      ? [...here.slice(0, Math.max(0, left - 1)), VISUALISER, db.boss, ...here.slice(Math.max(0, left - 1))]
      : [...here.slice(0, left), db.boss, ...here.slice(left)],
    from = mid - row.indexOf(db.boss);
  return { plan, seats: row.map((a, i) => ({ a, n: from + i })), standing: rest.slice(here.length) };
}

function chairs(people, lit) {
  const { plan, seats, standing } = roomSeats(people);
  return {
    plan,
    standing,
    els: seats.flatMap(({ a, n }) => {
      const s = plan.at[n],
        on = lit === a.name,
        name = h('span', { className: 'tv-name' + (on ? ' on' : '') }, callName(a));
      name.style.left = s[0] + 'px';
      name.style.top = s[1] + 'px';
      if (!on) return [name];
      const [x, y, w, hi, from] = s[2],
        chair = h('i', { className: 'tv-chair' });
      chair.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${hi}px;background-image:url(${plan.on});background-size:${plan.strip}px auto;background-position:-${from}px 0`;
      return [chair, name];
    })
  };
}
const wordsOnTv = (who, text, now, more, most = 190) =>
  h(
    'div',
    { className: 'tv-words' },
    who ? h('b', null, who) : null,
    h('p', { className: text.length > 260 ? 'long longer' : text.length > 150 ? 'long' : '' }, text.length > most ? text.slice(0, most).replace(/[\s.,;:]+\S*$/, '') + '…' : text),
    now || more ? h('div', null, now ? h('span', null, now) : null, more || null) : null
  );

// Fills in the TV, the lit chair and the words beside it. Used again on its own when something
// changes, so the page doesn't jump while you're reading further down.
function tvShow() {
  const room = document.querySelector('.tv-room'),
    m = db.meeting;
  if (!room || !m) return;
  const { all, at, read } = tvNow(m),
    slide = all[at],
    said = read || slide.t,
    idea = !read && slide.idea,
    a = nextUp(m),
    drawing = tvDrawing(m),
    now = meetingBusy ? (drawing ? `${personOf(VISUALISER)} is drawing…` : busyNote || (a ? `${callName(a)} is writing…` : '')) : a ? (isPaused(m, a) ? `${callName(a)} is paused` : canAuto(a, m) ? `${callName(a)} is next` : `Waiting for you to ask ${callName(a)}`) : '',
    lit = reading ? reading.turn.name : idea || drawing ? VISUALISER.name : meetingBusy && a ? a.name : said && said.name,
    turn = by => {
      tvPick = { m, turns: m.turns.length, at: (at + by + all.length) % all.length };
      if (reading) stopReading();
      tvShow();
    };
  const people = inMeeting(m),
    seats = chairs(people, lit);
  room.querySelector('.tv-people').replaceChildren(...seats.els);
  const tv = room.querySelector('.tv');
  if (idea) {
    const src = idea.svg ? pictureSrc(idea.svg) : sketches.get(idea.id || idea),
      img = tv.querySelector('img');
    if (img) {
      img.src = src;
      img.alt = idea.title;
    } else tv.replaceChildren(h('img', { src, alt: idea.title, draggable: false }));
  } else if (said) {
    const card = m.turns.indexOf(said);
    tv.replaceChildren(
      wordsOnTv(
        said.me ? 'You' : callName(memberOf(said.name) || { name: said.who.split(',')[0] }) + (said.second ? `, on what ${said.second.split(',')[0]} said` : ''),
        sayable(said.text).trim(),
        now,
        said.text.length > 150 && !said.me ? h('button', { onclick: () => toPart(`.turn[data-turn="${card}"]`) }, 'Read it all') : null
      )
    );
  } else tv.replaceChildren(wordsOnTv('', now || 'Nobody has spoken yet.', ''));
  tv.classList.toggle('drawing', !!idea);
  tv.onclick = () => idea && idea.svg && !tv.swiped && openPicture(m, slide.t, idea);
  room.turnTv = all.length > 1 ? turn : null;
  room.querySelectorAll('.tv-turn').forEach(b => (b.hidden = all.length < 2));
  const agreed = (m.notes && m.notes.agreed) || [];
  room.querySelector('.tv-side').replaceChildren(
    ...(idea
      ? [
          h('b', null, `${personOf(VISUALISER)}, ${at} of ${all.length - 1}`),
          h('p', null, `${idea.n}. ${idea.title}`),
          idea.svg ? h('button', { className: 'hq-button', onclick: () => openPicture(m, slide.t, idea) }, 'Open it bigger') : h('p', { className: 'soft' }, 'Still being drawn…'),
          all[0].t && !drawing
            ? h('button', { className: 'hq-button', onclick: () => turn(-at) }, `What ${callName(memberOf(all[0].t.name) || { name: all[0].t.who.split(',')[0] })} said`)
            : null
        ].filter(Boolean)
      : [
          ...(agreed.length ? [h('b', { className: 'good' }, 'Agreed'), ...agreed.slice(0, 2).map(x => h('p', null, short(x, 70)))] : []),
          ...(all.length > 1 ? [h('button', { className: 'hq-button', onclick: () => turn(1 - at) }, `See ${personOf(VISUALISER)}’s ${all.length === 2 ? 'drawing' : plural(all.length - 1, 'drawing')}`)] : []),
          ...(seats.standing.length ? [h('p', { className: 'soft' }, `Also here: ${seats.standing.map(callName).join(', ')}`)] : [])
        ])
  );
}
// The few buttons that belong in the room. The rest are further down
function roomButtons(m) {
  const a = nextUp(m),
    button = (word, does, main) => h('button', { className: main ? 'solid' : 'hq-button', onclick: does }, word),
    again = a && (canAuto(a, m) || (isPaused(m, a) && m.paused.inPlace && !!brain()));
  return h(
    'div',
    { className: 'tv-buttons' },
    m.turns.some(t => !t.me) ? h('button', { className: 'hq-button tv-read', onclick: () => toPart('.room-body') }, 'Read what was said') : null,
    h('span'),
    meetingBusy ? null : button('End it', endMeeting),
    meetingBusy
      ? button(busyNote ? 'Stop' : 'Pause', () => meetingBusy && meetingBusy.abort())
      : !a
        ? button('Say something', () => toPart('#teamReply'), true)
        : again
          ? button(isPaused(m, a) ? `Unpause ${callName(a)}` : `Let ${callName(a)} ${a === VISUALISER ? 'draw' : 'answer'}`, () => unpause(m, a), true)
          : a === VISUALISER
            ? button(`${callName(a)} needs a key`, () => go('settings'), true)
            : button(`Ask ${callName(a)}`, () => toPart('#theirTurn'), true)
  );
}
// Everyone in this meeting, once each
const inMeeting = m => [...m.people.map(memberOf), m.pictures || m.queue.includes(VISUALISER.name) || ideasIn(m).length ? VISUALISER : null, db.boss].filter((a, i, all) => a && all.indexOf(a) === i);
// Goes down to a part of the page, opening it if it's folded away
function toPart(sel) {
  const el = document.querySelector('.page.office ' + sel);
  if (!el) return;
  const fold = el.closest('details');
  if (fold) fold.open = true;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (el.matches('textarea')) el.focus({ preventScroll: true });
}

// Swiping the TV goes to the next thing on it
function swipeTv(tv, turn) {
  let from = null;
  tv.addEventListener('pointerdown', e => {
    from = [e.clientX, e.clientY];
    tv.swiped = false;
  });
  tv.addEventListener('pointerup', e => {
    if (!from) return;
    const x = e.clientX - from[0];
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(e.clientY - from[1])) {
      tv.swiped = true;
      turn(x < 0 ? 1 : -1);
    }
    from = null;
  });
}
// The room itself. Before a meeting it's the same room with the question on the TV
function tvRoom(m, people, buttons) {
  const plan = CHAIRS[people.length > 7 ? 1 : 0],
    img = h('img', { src: plan.off, alt: '', draggable: false }),
    tv = h('div', { className: 'tv' }),
    way = (by, sign, word) => h('button', { className: 'tv-turn ' + (by > 0 ? 'on' : 'back'), hidden: true, 'aria-label': word, onclick: () => room.turnTv && room.turnTv(by) }, sign),
    scene = h('div', { className: 'tv-scene' }, img, h('div', { className: 'tv-people' }), tv, way(-1, '‹', 'The one before, on the TV'), way(1, '›', 'The next one, on the TV'), h('div', { className: 'tv-side' })),
    room = h('section', { className: 'tv-room' + (m || call ? '' : ' before'), 'aria-label': 'The meeting room' }, scene, buttons || null);
  if (!m && !call) {
    tv.append(wordsOnTv('', 'What should they talk about?', ''));
    room.sit = now => {
      const s = chairs(now, null);
      img.src = s.plan.off;
      scene.querySelector('.tv-people').replaceChildren(...s.els);
    };
    room.sit(people);
  }
  swipeTv(tv, by => room.turnTv && room.turnTv(by));
  return room;
}
// Sizes the room so it fills the top of the page, and on a phone so the TV can be read
let fittingRoom = null;
function fitRoom(page, room) {
  const scene = room.querySelector('.tv-scene'),
    fit = () => {
      const w = room.clientWidth,
        phone = w < 700,
        before = room.classList.contains('before');
      const s0 = phone ? w / 474 : w / WHOLE_ROOM.w,
        tall = Math.round(phone ? s0 * (before ? 440 : 450) + (before ? 0 : 52) : Math.min(page.clientHeight, s0 * (before ? 480 : WHOLE_ROOM.h)));
      const size = s0,
        // When the picture is taller than the page, more is cut off the floor than the ceiling
        up = phone ? 50 : before ? 84 : Math.max(0, (WHOLE_ROOM.h - tall / size) * 0.4);
      room.classList.toggle('phone', phone);
      room.style.height = tall + 'px';
      scene.style.transform = `translate(${(w - WHOLE_ROOM.w * size) / 2}px, ${-up * size}px) scale(${size})`;
    };
  fit();
  if (fittingRoom) fittingRoom.disconnect();
  fittingRoom = window.ResizeObserver ? new ResizeObserver(fit) : null;
  if (fittingRoom) fittingRoom.observe(page);
}

/* ----- On a call (call.js): the same room, filling the screen ----- */
const callTv = () => tvRoom(null, callRoom(), null);
function showCallTv() {
  const el = document.querySelector('.call.at-table');
  if (!el || !call) return;
  const room = el.querySelector('.tv-room'),
    tv = room.querySelector('.tv'),
    side = room.querySelector('.tv-side'),
    now = call.pictures.find(p => p.idea === call.looking),
    all = [null, ...call.pictures],
    look = p => {
      call.looking = p && p.idea;
      showCallTv();
    },
    seats = chairs(callRoom(), mode === 'talk' && call.speaker);
  room.querySelector('.tv-scene > img').src = seats.plan.off;
  room.querySelector('.tv-people').replaceChildren(...seats.els);
  room.turnTv = all.length > 1 ? by => look(all[(all.indexOf(now || null) + by + all.length) % all.length]) : null;
  room.querySelectorAll('.tv-turn').forEach(b => (b.hidden = all.length < 2));
  el.classList.toggle('tv-picture', !!now); // what's said moves under the TV
  tv.classList.toggle('drawing', !!now);
  const open = now && now.idea.svg ? () => openPicture(db.meeting, now.t, now.idea) : null;
  tv.onclick = () => open && !tv.swiped && open();
  if (now) {
    const { idea } = now,
      src = idea.svg ? pictureSrc(idea.svg) : sketches.get(idea.id),
      img = tv.querySelector('img');
    // While it's being drawn only the image changes, so it doesn't flicker
    if (src && img) Object.assign(img, { src, alt: idea.title });
    else tv.replaceChildren(src ? h('img', { src, alt: idea.title, draggable: false }) : wordsOnTv(personOf(VISUALISER), idea.why || `Drawing ${idea.title}…`));
  } else tv.replaceChildren(wordsOnTv(el.querySelector('.call-who').textContent, el.querySelector('.call-line').textContent, '', null, 420));
  const g = call.guest;
  side.replaceChildren(
    ...(now
      ? [
          h('b', null, `${personOf(VISUALISER)}, ${call.pictures.indexOf(now) + 1} of ${call.pictures.length}`),
          h('p', null, `${now.idea.n}. ${now.idea.title}`),
          open ? h('button', { className: 'hq-button', onclick: open }, 'Open it bigger') : null,
          h('button', { className: 'hq-button', onclick: () => look(null) }, 'Back to the team')
        ].filter(Boolean)
      : [
          ...(g ? [h('b', { className: 'good' }, g.person), h('p', { className: 'soft' }, `${strangerTitle(g).slice(g.person.length).replace(/^[, ·]+/, '')}`)] : []),
          ...(all.length > 1 ? [h('button', { className: 'hq-button', onclick: () => look(all[all.length - 1]) }, `See ${personOf(VISUALISER)}’s ${all.length === 2 ? 'drawing' : plural(all.length - 1, 'drawing')}`)] : []),
          ...(seats.standing.length ? [h('p', { className: 'soft' }, `Also here: ${seats.standing.map(callName).join(', ')}`)] : [])
        ])
  );
}
// Fills the screen. Held upright, it moves in on the TV so the words are big enough to read
let fittingCall = null;
function fitCall(el) {
  const room = el.querySelector('.tv-room'),
    scene = room.querySelector('.tv-scene'),
    fit = () => {
      if (!el.isConnected) return fittingCall && fittingCall.disconnect();
      const w = room.clientWidth,
        tall = room.clientHeight,
        close = w < 700 || tall > w,
        size = w / (w < 700 ? 474 : close ? 860 : WHOLE_ROOM.w),
        up = close ? (w < 700 ? 50 : 40) : Math.max(0, (WHOLE_ROOM.h - tall / size) * 0.4);
      room.classList.toggle('phone', close);
      scene.style.transform = `translate(${(w - WHOLE_ROOM.w * size) / 2}px, ${-up * size}px) scale(${size})`;
    };
  fit();
  if (fittingCall) fittingCall.disconnect();
  fittingCall = window.ResizeObserver ? new ResizeObserver(fit) : null;
  if (fittingCall) fittingCall.observe(room);
}
