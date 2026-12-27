// A finished project as a folder you flick through: how it was planned, what was looked up, what was said,
// what changed, what was tested and what it cost. Everything in it is already saved, so it costs no messages.
'use strict';

let folderAt = { id: '', page: 0 }; // so it opens again on the page I was on

/* ----- What's on the pages ----- */
const folderRow = (a, b, look = '') => h('div', { className: 'f-row ' + look }, h('b', null, a), b ? h('span', null, b) : null);
const folderText = text => h('div', { className: 'md', innerHTML: markdown(text) });
const stepWho = s => nameOfRole(s.kind ? 'Boss' : s.agent);
const DUG_UP = ['Researcher', 'Fact checker', 'Data analyst'];
// The project's own log, in the team's names
const logWords = text => text.replace(/^(.+?) (finished|made|wrote|sent)\b/, (all, role, did) => (role === 'Boss' || memberOf(role) ? `${nameOfRole(role)} ${did}` : all));

// Each part is a tab, with a left page and a right page. Parts with nothing in them are left out
function folderParts(job) {
  const d = job.delivered,
    page = jobPage(job).html,
    done = job.steps.filter(s => s.out && s.kind !== 'plan'),
    plan = job.steps.find(s => s.kind === 'plan' && s.out),
    checks = checksOf(job),
    test = testOf(job),
    parts = [],
    day = at => shortDate(dayKey(new Date(at)));

  const log = (job.log || []).map(x => [day(x.at), logWords(x.text)]);
  parts.push([
    'Summary',
    [
      page ? thumb(job) : null,
      h('h3', null, d.name),
      h('h4', null, `${workKind(job)}, finished ${day(d.at)}`),
      h('p', null, d.about || job.goal),
      d.live ? h('p', null, h('a', { href: d.live.url, target: '_blank', rel: 'noopener' }, d.live.url.replace('https://', ''))) : null,
      page ? h('button', { className: 'f-link', onclick: () => openFinished(job) }, 'Open it') : null,
      h('button', { className: 'f-link', onclick: () => go('office', `portfolio/${job.id}/more`) }, 'The full report, files and sharing'),
      deleteButton(job, 'f-link')
    ],
    [h('h3', null, 'How it was done'), h('h4', null, plural(tookOf(job).days, 'day') + ', start to finish'), ...(log.length ? log.map(([when, what]) => folderRow(when, short(what, 110), 'when')) : [h('p', null, 'Nothing was written down as it went.')])]
  ]);

  parts.push([
    'Plan',
    [
      h('h3', null, 'What you asked for'),
      h('p', { className: 'f-big' }, `“${short(job.goal, 400)}”`),
      ...checks.map(c => folderRow(c.what, c.is === 'yes' ? 'Done' : c.is === 'no' ? 'Missing' : 'Partly', c.is === 'yes' ? 'ok' : 'no'))
    ],
    [
      h('h3', null, 'The plan'),
      h('h4', null, `${callName(db.boss)} picked who does what`),
      ...job.steps.filter(s => !s.kind && !s.fix && !s.outside).map(s => folderRow(short(taskOf(s), 90), s.skipped ? 'Skipped' : stepWho(s))),
      plan ? h('details', null, h('summary', null, 'Read the whole plan'), folderText(plan.out)) : null
    ]
  ]);

  const dug = done.filter(s => DUG_UP.includes(s.agent));
  if (dug.length) {
    const links = dug.flatMap(linksOf),
      one = s => [h('h3', null, s.agent === 'Fact checker' ? `What ${stepWho(s)} checked` : `What ${stepWho(s)} found`), h('h4', null, short(taskOf(s), 90)), folderText(verdictOf(s.out))];
    parts.push([
      'Research',
      one(dug[0]),
      [
        ...dug.slice(1).flatMap(one),
        links.length ? h('h3', null, 'Pages they used') : dug.length > 1 ? null : h('p', null, 'No links were kept with this.'),
        ...links.map(l => h('div', { className: 'f-row ' + (l.ok ? 'ok' : 'no') }, h('a', { href: l.url, target: '_blank', rel: 'noopener' }, short(l.url.replace(/^https?:\/\/(www\.)?/, ''), 44)), h('span', null, l.ok ? 'Opened' : 'Not opened')))
      ]
    ]);
  }

  const m = job.meeting && meetingById(job.meeting);
  if (m && !m.forgotten && m.turns.length) {
    const lines = m.turns.map(t => h('div', { className: 'f-said' }, h('b', null, t.me ? 'YOU' : (t.who || t.name).split(',')[0].toUpperCase()), h('p', null, plain(t.text)))),
      half = Math.ceil(lines.length / 2);
    parts.push(['Meeting', [h('p', { className: 'f-scene' }, `THE MEETING ROOM. ${titleOf(m)}`), ...lines.slice(0, half)], [...lines.slice(half), h('button', { className: 'f-link', onclick: () => openMeeting(m) }, 'Open the meeting')]]);
  }

  const versions = done.map(s => ({ s, page: findPage(s.out) })).filter(x => x.page && !x.page.cut),
    changes = done.filter(s => s.fix);
  if (triesOf(job) > 1) {
    const v = (x, title) => [h('h3', null, title), h('h4', null, `${stepWho(x.s)}${x.s.at ? `, ${day(x.s.at)}` : ''}`), pagePicture(x.page.html), h('p', null, short(plain(verdictOf(x.s.out)), 260))],
      last = versions[versions.length - 1];
    parts.push([
      'Changes',
      versions.length > 1 ? v(versions[0], 'The first try') : [h('h3', null, 'The first try'), h('p', null, 'Only the last version is kept for older projects, to save room on this device.')],
      [...(last ? v(last, 'The finished one') : []), folderRow('Versions it took', String(triesOf(job))), ...changes.map(s => folderRow(short(taskOf(s), 90), stepWho(s)))]
    ]);
  }

  if (page || checks.length) {
    const found = [...new Set((job.tests || []).flatMap(t => t.problems))];
    parts.push([
      'Checks',
      [h('h3', null, 'Problems found'), h('h4', null, found.length ? plural(found.length, 'problem') + ' in testing' : 'None in testing'), ...found.map(p => (test && test.problems.includes(p) ? folderRow(short(p, 130), 'Still there', 'no') : folderRow(short(p, 130), test ? 'Fixed' : 'Not tested since', test ? 'ok' : 'no')))],
      [
        h('h3', null, 'The last test'),
        ...(test ? [h('p', null, `${nameOfRole('Tester')} ${test.did.join(', ')}. This really ran.`), ...test.notes.map(x => h('p', null, x))] : [h('p', null, page ? 'This version was not tested.' : 'It is written work, so there was nothing to run.')]),
        h('h3', null, 'What is left'),
        ...(d.left && d.left.length ? d.left.map(x => folderRow(short(x, 130), '')) : [h('p', null, 'Nothing known.')])
      ]
    ]);
  }

  const count = {};
  for (const s of job.steps) if (s.out && !s.outside) count[stepWho(s)] = (count[stepWho(s)] || 0) + 1;
  const people = Object.entries(count).sort((a, b) => b[1] - a[1]),
    most = Math.max(1, ...people.map(p => p[1])),
    r = job.review;
  parts.push([
    'Cost',
    [h('h3', null, 'What it cost'), h('h4', null, plural(tookOf(job).messages, 'AI message')), ...people.map(([name, n]) => h('div', { className: 'f-bar' }, h('b', null, name), h('i', null, h('i', { style: `width:${(n / most) * 100}%` })), h('span', null, String(n))))],
    [
      h('h3', null, 'How the team did'),
      ...(r
        ? [h('h4', null, `From ${callName(db.boss)}’s report`), ...r.worked.map(x => folderRow(x, 'Worked', 'ok')), ...r.failed.map(x => folderRow(x.what, 'Went wrong', 'no')), r.mine ? h('p', null, `Next time: ${r.mine}`) : null]
        : [h('p', null, `${callName(db.boss)} hasn’t written about this one.`), brain() || keys.openrouter ? h('button', { className: 'f-link', onclick: () => go('office', `portfolio/${job.id}/more`) }, 'Ask for it (1 message)') : null])
    ]
  ]);
  return parts;
}

/* ----- The folder, and turning its pages ----- */
function drawFolder(view, job) {
  wasInOffice = true;
  const parts = folderParts(job),
    pages = parts.flatMap(p => [p[1], p[2]]).map((kids, i) => h('section', { className: `f-page ${i % 2 ? 'right' : 'left'}`, 'aria-label': `${parts[i >> 1][0]}, ${i % 2 ? 'right' : 'left'} page` }, ...kids)),
    still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    // The names stick out of the top like the tabs of a real folder
    tabs = parts.map((p, i) => h('button', { onclick: () => jump(i) }, p[0])),
    book = h('div', { className: 'f-book' }, ...pages),
    prev = h('button', { className: 'f-turn back', onclick: () => turn(-1), 'aria-label': 'Back a page' }, '‹'),
    next = h('button', { className: 'f-turn on', onclick: () => turn(1), 'aria-label': 'Next page' }, '›'),
    stage = h('div', { className: 'f-stage' }, h('button', { className: 'f-close', onclick: () => (opensUp(job) ? go('office', 'portfolio') : goHome(job)) }, opensUp(job) ? '‹ Portfolio' : `‹ ${homeName(job) || 'Projects'}`), h('nav', { className: 'f-tabs', 'aria-label': 'Parts of the folder' }, ...tabs), book, prev, next),
    page = h('div', { className: 'page folder-page' }, h('h1', { className: 'f-title' }, job.delivered.name), stage);
  if (folderAt.id !== job.id) folderAt = { id: job.id, page: 0 };
  let one = null, // one page at a time, on a phone or an upright iPad
    at = 0, // which page, or which pair of pages
    busy = false,
    drag = null;
  const last = () => (one ? pages.length : parts.length) - 1,
    partOf = i => (one ? i >> 1 : i);

  // Shows where we are, with the page after `from` turned over by t, from 0 to 1
  function put(from, t) {
    const shown = new Map(); // page number: how it stands
    if (one) {
      if (t) shown.set(from + 1, '');
      shown.set(from, t ? `rotateY(${-115 * t}deg)` : '');
    } else {
      shown.set(2 * from, '');
      shown.set(2 * from + (t ? 3 : 1), '');
      if (t && t < 0.5) shown.set(2 * from + 1, `rotateY(${-180 * t}deg)`);
      if (t >= 0.5) shown.set(2 * from + 2, `rotateY(${180 * (1 - t)}deg)`);
    }
    pages.forEach((p, i) => {
      const how = shown.get(i);
      p.style.visibility = how === undefined ? 'hidden' : 'visible';
      p.style.transform = how || 'none';
      p.classList.toggle('turning', !!how);
      p.style.setProperty('--shade', how ? (0.3 * Math.sin(Math.PI * Math.min(t, one ? 0.5 : 1))).toFixed(3) : 0);
    });
    const here = partOf(t > 0.5 ? from + 1 : from);
    tabs.forEach((b, i) => {
      b.classList.toggle('on', i === here);
      b.setAttribute('aria-current', i === here ? 'true' : 'false');
    });
    prev.hidden = !t && from === 0;
    next.hidden = !t && from === last();
  }
  function rest() {
    folderAt.page = one ? at : at * 2;
    put(at, 0);
    if (one) tabs[partOf(at)].scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  // Lets the page fall the rest of the way, to 0 (back where it was) or 1 (turned)
  function fall(from, t, to) {
    busy = true;
    const start = performance.now(),
      long = still ? 0 : 90 + 480 * Math.abs(to - t),
      step = now => {
        if (!page.isConnected) return;
        const u = long ? Math.min(1, Math.max(0, (now - start) / long)) : 1;
        if (u < 1) {
          put(from, Math.max(0.001, t + (to - t) * (1 - (1 - u) ** 3)));
          return requestAnimationFrame(step);
        }
        busy = false;
        at = from + to;
        rest();
      };
    step(start);
  }
  function turn(way) {
    if (busy || at + way < 0 || at + way > last()) return;
    way > 0 ? fall(at, 0, 1) : fall(at - 1, 1, 0);
  }
  function jump(part) {
    if (busy) return;
    const to = one ? part * 2 : part;
    if (Math.abs(to - at) === 1) return turn(to - at);
    at = to;
    rest();
  }
  book.onpointerdown = e => {
    if (!busy && e.isPrimary) drag = { x: e.clientX, y: e.clientY, way: 0, t: 0 };
  };
  book.onpointermove = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.way) {
      if (Math.abs(e.clientY - drag.y) > 12) return (drag = null); // reading down the page, not turning it
      if (Math.abs(dx) < 10) return;
      drag.way = dx < 0 ? 1 : -1;
      if (at + drag.way < 0 || at + drag.way > last()) return (drag = null);
      book.setPointerCapture(e.pointerId);
    }
    const far = Math.min(0.999, Math.max(0, (-dx * drag.way) / (book.clientWidth * size * 0.75)));
    drag.t = drag.way > 0 ? Math.max(0.001, far) : 1 - Math.max(0.001, far);
    put(drag.way > 0 ? at : at - 1, drag.t);
  };
  const letGo = () => {
    if (drag && drag.way) {
      const { way, t } = drag;
      fall(way > 0 ? at : at - 1, t, way > 0 ? (t > 0.2 ? 1 : 0) : t < 0.8 ? 0 : 1);
    }
    drag = null;
  };
  book.onpointerup = letGo;
  book.onpointercancel = letGo;
  page.tabIndex = -1;
  page.onkeydown = e => {
    if (e.key === 'ArrowRight') turn(1);
    if (e.key === 'ArrowLeft') turn(-1);
  };

  // Drawn at one size and scaled, so it looks the same on every screen
  let size = 1;
  const fit = () => {
    const w = page.clientWidth,
      high = page.clientHeight,
      single = w < 860;
    size = single ? Math.min(1.7, (w - 24) / 458) : Math.min(w / 1024, high / 692);
    page.style.setProperty('--size', size);
    page.style.setProperty('--tall', `${Math.max(420, Math.min(760, (high - 128) / size))}px`);
    page.classList.toggle('single', single);
    if (single === one) return;
    one = single;
    at = one ? folderAt.page : folderAt.page >> 1;
    at = Math.min(at, last());
    drag = null;
    rest();
  };
  view.append(page);
  fit();
  if (fitting) fitting.disconnect();
  fitting = window.ResizeObserver ? new ResizeObserver(fit) : null;
  if (fitting) fitting.observe(page);
}
