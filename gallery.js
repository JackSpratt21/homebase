// The portfolio as a dark room with one finished project standing in it. Swipe to bring in the next one.
// Beside it are the project's own numbers, against what's usual for the others. They come from what's
// saved, so they cost no messages.
'use strict';

let galleryAt = ''; // the id of the project standing in the middle

/* ----- What a project took ----- */
// Every version of the page. Old projects only keep the last one, but still say there was another
const EARLIER_VERSION = '(An earlier version of the page.';
const triesOf = j => j.steps.filter(s => s.out && s.kind !== 'plan' && (findPage(s.out) || s.out.includes(EARLIER_VERSION))).length;
function tookOf(j) {
  const done = j.steps.filter(s => s.out && !s.outside),
    problems = new Set((j.tests || []).flatMap(t => t.problems)),
    last = testOf(j);
  return {
    days: Math.max(1, Math.round((fromKey(dayKey(new Date(j.delivered.at))) - fromKey(j.day)) / 864e5) + 1),
    messages: done.length,
    people: new Set(done.map(s => (s.kind ? 'Boss' : s.agent))).size,
    tries: triesOf(j),
    fixed: last ? [...problems].filter(p => !last.problems.includes(p)).length : 0 // only what a later test no longer found
  };
}
const TOOK = [
  ['days', 'Days'],
  ['messages', 'Messages'],
  ['people', 'People'],
  ['tries', 'Tries'],
  ['fixed', 'Fixes']
];
function tookPanel(j, all) {
  const mine = tookOf(j),
    rest = all.filter(x => x !== j).map(tookOf),
    usual = rest.length && Object.fromEntries(TOOK.map(([k]) => [k, rest.reduce((n, x) => n + x[k], 0) / rest.length])),
    most = k => Math.max(1, mine[k], ...rest.map(x => x[k])),
    far = x => TOOK.map(([k]) => x[k] / most(k)),
    n = (x, word) => h('p', null, h('span', null, word), h('b', null, statText(x)));
  return h(
    'div',
    { className: 'took' },
    h(
      'div',
      null,
      n(mine.days, mine.days === 1 ? 'Day' : 'Days'),
      n(mine.messages, 'AI messages'),
      n(mine.people, mine.people === 1 ? 'Person on it' : 'People on it'),
      triesOf(j) ? n(mine.tries, mine.tries === 1 ? 'Version of the page' : 'Versions of the page') : null,
      testOf(j) ? n(mine.fixed, mine.fixed === 1 ? 'Problem fixed' : 'Problems fixed') : null
    ),
    usual
      ? h(
          'figure',
          { 'aria-label': `Against your other projects: ${TOOK.map(([k, word]) => `${word.toLowerCase()} ${mine[k]}, usually ${statText(Math.round(usual[k] * 10) / 10)}`).join('. ')}` },
          h('div', { innerHTML: radarOf(TOOK.map(x => x[1]), [[far(usual), '#9aa9ba'], [far(mine), DATA_BLUE]], 280) }),
          h('figcaption', null, keySpot(DATA_BLUE, 'This one'), keySpot('#9aa9ba', 'Your usual'))
        )
      : soft('Finish another project and it is compared with this one here.')
  );
}

/* ----- The room ----- */
// What stands in the room: the page itself, or the first words if it's written work
const standingWork = j => thumb(j) || h('span', { className: 'thumb words' }, short(plain(verdictOf((j.steps.filter(s => s.out).pop() || { out: '' }).out)), 420));
function drawGallery(view, all) {
  wasInOffice = true;
  let at = Math.max(0, all.findIndex(j => j.id === galleryAt)),
    from = null,
    moved = 0;
  const others = [db.job, ...(db.jobs || [])].filter(j => j && !openStep(j) && !j.delivered && j.stage !== 'dropped' && opensUp(j)).length,
    works = all.map((j, i) =>
      h('button', { className: 'work', onclick: () => (Math.abs(moved) > 8 ? null : i === at ? go('office', 'portfolio/' + j.id) : show(i)), 'aria-label': `${j.delivered.name}${i ? '' : ', the newest'}` })
    ),
    room = h('div', { className: 'gallery-room' }, h('i', { className: 'gallery-light' }), ...works),
    arrow = (way, word) => h('button', { className: 'gallery-arrow ' + way, 'aria-label': word, onclick: () => show(at + (way === 'on' ? 1 : -1)) }, way === 'on' ? '›' : '‹'),
    back = arrow('back', 'The one before'),
    on = arrow('on', 'The next one'),
    count = h('span', { className: 'soft', 'aria-live': 'polite' }),
    about = h('div', { className: 'gallery-about' });
  function show(i) {
    if (i < 0 || i >= all.length) return;
    at = i;
    const j = all[at],
      d = j.delivered,
      made = new Set(j.steps.filter(s => s.out && !s.kind && !s.outside).map(s => s.agent));
    galleryAt = j.id;
    works.forEach((w, n) => {
      const away = n - at;
      w.className = `work ${away ? (away < 0 ? 'left' : 'right') : 'middle'}${Math.abs(away) > 1 ? ' far' : ''}`;
      w.tabIndex = away ? -1 : 0;
      // Only what can be seen is drawn, so a long list stays quick on the iPad
      if (Math.abs(away) < 2 && !w.firstChild) w.append(standingWork(all[n]), h('span', { className: 'mirror', 'aria-hidden': 'true' }, standingWork(all[n])));
    });
    back.hidden = !at;
    on.hidden = at === all.length - 1;
    count.textContent = `${at + 1} of ${all.length}`;
    about.replaceChildren(
      h(
        'div',
        null,
        h('h1', null, d.name),
        h('p', null, short(d.about || j.goal, 150)),
        soft(`Finished ${shortDate(dayKey(new Date(d.at)))}${made.size ? ` by ${listWords([...made].slice(0, 4).map(nameOfRole))}${made.size > 4 ? ' and others' : ''}` : ''}${d.live ? ', and live' : ''}`),
        h(
          'div',
          { className: 'row' },
          jobPage(j).html ? h('button', { className: 'solid', onclick: () => openFinished(j) }, 'Open it') : null,
          h('button', { className: 'quiet', onclick: () => go('office', 'portfolio/' + j.id) }, 'Look through its folder'),
          deleteButton(j)
        )
      ),
      tookPanel(j, all)
    );
  }
  room.append(back, on);
  room.onpointerdown = e => {
    from = e.clientX;
    moved = 0;
  };
  room.onpointermove = e => {
    if (from !== null) moved = e.clientX - from;
  };
  room.onpointerup = () => {
    if (from !== null && Math.abs(moved) > 40) show(at + (moved < 0 ? 1 : -1));
    from = null;
  };
  room.onpointercancel = () => (from = null);
  const page = h(
    'div',
    { className: 'page hq-page gallery' },
    officeTop('portfolio'),
    room,
    about,
    h('p', { className: 'gallery-foot' }, count, h('button', { className: 'quiet', onclick: () => go('office', 'portfolio/list') }, others ? `See them as a list, and ${plural(others, 'project')} not finished off` : 'See them as a list'), ownLink(), writtenLink())
  );
  page.onkeydown = e => {
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'ArrowLeft') show(at - 1);
  };
  view.append(page);
  show(at);
}
function openFinished(j) {
  openProject(j.id);
  if (db.job && db.job.id === j.id) go('app');
}
