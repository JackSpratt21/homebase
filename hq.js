// The team's headquarters, which is the front page of the office. The floor is a still picture (made in
// Blender), once with everything off and once with everything on. Desks light up by showing a small piece
// of the second picture over the first, so an old iPad has nothing to work out.
// Projects, the diary and each person's page are here too. Everything shown comes from what's saved.
'use strict';

/* ----- The floor. Places are in pixels on a picture 1024 wide and 692 high ----- */
const FLOOR = { w: 1024, h: 692, picture: 1500 };
const SEATS = {
  boss: [221, 295],
  r1: [118, 372],
  r2: [222, 372],
  r3: [83, 413],
  r4: [196, 413],
  s1: [401, 335],
  s2: [475, 335],
  s3: [549, 335],
  s4: [623, 335],
  w1: [760, 372],
  w2: [844, 372],
  w3: [928, 372],
  w4: [783, 413],
  w5: [874, 413],
  w6: [965, 413]
};
const ROOM = [802, 294];
const OWN_SEAT = {
  Boss: 'boss',
  Researcher: 'r1',
  'Fact checker': 'r2',
  Planner: 'r3',
  Writer: 'r4',
  Designer: 's1',
  Artist: 's2',
  Visualiser: 's3',
  Coder: 'w1',
  'Second coder': 'w2',
  Tester: 'w3',
  Reviewer: 'w4',
  'Security checker': 'w5',
  'Systems architect': 'w6',
  'Data analyst': 's4'
};
const everyone = () => [db.boss, ...db.agents, VISUALISER];
// People you add get a free desk near the ones who do the same sort of work
function seating() {
  const seats = new Map(),
    free = new Set(Object.keys(SEATS));
  for (const a of everyone())
    if (free.has(OWN_SEAT[a.name])) {
      seats.set(a.name, OWN_SEAT[a.name]);
      free.delete(OWN_SEAT[a.name]);
    }
  for (const a of everyone())
    if (!seats.has(a.name)) {
      const near = stageOf(a.name) === 1 ? 'r' : 'w',
        seat = [...free].find(s => s[0] === near) || [...free][0];
      if (!seat) continue; // more people than desks. They're still in the list on small screens
      seats.set(a.name, seat);
      free.delete(seat);
    }
  return seats;
}

/* ----- Where a project is ----- */
const LINE = ['Plan', 'Research', 'Build', 'Check', 'Finish'];
const LINE_OF = {
  Planner: 1,
  'Systems architect': 1,
  'Data analyst': 1,
  Researcher: 1,
  'Fact checker': 1,
  Designer: 2,
  Artist: 2,
  Coder: 2,
  Writer: 2,
  'Second coder': 3,
  Reviewer: 3,
  'Security checker': 3,
  Tester: 3
};
function stageOf(name) {
  if (LINE_OF[name]) return LINE_OF[name];
  const a = db.agents.find(x => x.name === name),
    about = `${name} ${a ? a.brief : ''}`;
  return /\b(test|check|review|debug)/i.test(about) ? 3 : /\b(research|find|facts?)\b/i.test(about) ? 1 : 2;
}
// Like currentSteps, but for any project
function turnsNow(j) {
  const round = s => s.round ?? j.steps.indexOf(s),
    first = openStep(j);
  return first ? j.steps.filter(s => !s.out && !s.skipped && round(s) === round(first)) : [];
}
function placeOf(j) {
  const s = openStep(j);
  return !s ? 4 : s.kind === 'plan' ? 0 : waitsForMe(j) ? 0 : s.kind ? 4 : stageOf(s.agent);
}
// a long name is cut between words, not in the middle of one
const projectName = (j, n = 42) => {
  const name = j.goal.split('\n')[0].trim();
  return name.length > n ? name.slice(0, n).replace(/\s+\S*$/, '') + '…' : name;
};
const nameOfRole = role => callName(memberOf(role) || { name: role });
const taskOf = s => s.task || s.ask || (s.kind === 'plan' ? 'The plan' : 'Putting it all together');
const isWorkingOn = j => !!j && runs.has(j.id);
const isLinedUp = j => !!j && linedUp.includes(j.id);

/* ----- What everyone is doing ----- */
function doingNow(a) {
  if (a.name === 'Tester' && testing && anyJob(testing)) return { on: true, text: 'Testing', job: anyJob(testing), step: { task: 'Opening it and pressing everything' } };
  const m = db.meeting;
  if (m && meetingBusy && !busyNote && nextUp(m) === a) return { on: true, text: a === VISUALISER ? 'Drawing' : m.combing && a !== db.boss ? 'Reading the files' : 'Talking', meeting: true };
  if (call && (a === db.boss || call.people.includes(a.name))) return { on: true, text: 'On the call', meeting: true };
  const theirs = openProjects()
      .filter(j => !isHeld(j))
      .map(j => ({ job: j, step: turnsNow(j).find(s => (s.kind ? 'Boss' : s.agent) === a.name) }))
      .filter(x => x.step),
    on = theirs.filter(x => isWorkingOn(x.job) && jobDoes(x.step.ai, x.job));
  if (on.length) {
    const { job, step } = on[0];
    return { on: true, text: on.length > 1 ? `On ${on.length} projects` : step.kind === 'plan' ? 'Planning' : step.kind ? 'Finishing it' : 'Working', job, step, others: on.slice(1).map(x => x.job) };
  }
  const own = ownRuns.get(a.name);
  if (own && !own.held) return { on: true, text: own.text, own: true };
  const stuck = theirs.find(x => !isLinedUp(x.job) || !jobDoes(x.step.ai, x.job));
  if (stuck) return { text: 'Waiting for you', ...stuck };
  if (m && !meetingBusy && nextUp(m) === a) return { text: 'Waiting for you', meeting: true };
  if (m && meetingBusy && m.queue.includes(a.name)) return { on: true, text: 'In the meeting', meeting: true };
  return null;
}
// What they did last, newest first: meetings, calls and files they went through, as well as projects
const meetingsOf = a =>
  [db.meeting, ...(db.meetings || [])]
    .filter(m => m && !m.forgotten)
    .map(m => ({ m, turns: m.turns.filter(t => t.name === a.name && !t.ideas) }))
    .filter(x => x.turns.length);
const partsRead = turns => turns.reduce((n, t) => n + (t.read || []).length, 0);
function meetingWord({ m, turns }) {
  const n = partsRead(turns),
    f = n && fileById(m.comb);
  return n ? `Read ${plural(n, 'part')} of ${f ? fileTitle(f) : titleOf(m)}` : `${m.call ? 'On a call' : m.kind === 'debrief' ? 'In' : 'In a meeting'}${m.kind === 'debrief' ? ' the weekly debrief' : ` about ${titleOf(m, 50)}`}`;
}
function lastDid(a) {
  const met = meetingsOf(a).sort((x, y) => (y.m.day || '').localeCompare(x.m.day || ''))[0],
    job = [db.job, ...(db.jobs || [])]
      .filter(j => j && j.steps.some(s => s.out && (a === db.boss ? !!s.kind : !s.kind && s.agent === a.name)))
      .sort((x, y) => lastMoved(y) - lastMoved(x))[0],
    own = ownBy(a.name)[0],
    jobDay = job && lastMoved(job) ? dayKey(new Date(lastMoved(job))) : '';
  if (own && own.day > jobDay && own.day > ((met && met.m.day) || '')) return { text: `Made ${own.title}, a project of their own`, day: own.day };
  if (met && (met.m.day || '') >= jobDay) return { text: meetingWord(met), day: met.m.day };
  return job ? { text: `Worked on ${projectName(job, 50)}`, day: jobDay } : null;
}
const dayWord = d => (!d ? '' : d === dayKey() ? 'today' : daysUntil(d) === -1 ? 'yesterday' : shortDate(d));
// Everything that can't move until I do something
function needsMe() {
  const list = [],
    add = (text, about, open, button, id) => list.push({ text, about, open, button, id });
  for (const j of openProjects()) {
    if (j.stage) continue; // paused, so it can wait
    const open = () => openProject(j.id);
    if (waitsForMe(j)) {
      add('Say yes to the plan', projectName(j), open, 'See the plan', j.id);
      continue;
    }
    const turns = turnsNow(j),
      hand = turns.filter(s => !jobDoes(s.ai, j));
    for (const s of hand) add(`Get ${nameOfRole(s.agent)}'s answer from ${s.ai}`, projectName(j), open, 'Do it now', j.id);
    if (hand.length < turns.length && !isWorkingOn(j) && !isLinedUp(j))
      add(`Let ${turns.filter(s => !hand.includes(s)).map(s => nameOfRole(s.agent)).join(' and ')} carry on`, projectName(j), open, 'Open it', j.id);
  }
  // The one in front of me, and any that finished while I was on something else
  for (const j of allJobs())
    if ((j === db.job || j.unseen) && !openStep(j) && !j.stage && !j.delivered && !isWorkingOn(j)) add('Look at what the team made', projectName(j), () => openProject(j.id), 'See it');
  const changes = waitingChanges().length;
  if (changes) add(changes > 1 ? `Decide on ${changes} changes to the team` : 'Decide on a change to the team', 'From the last reports', () => go('office', 'doing'), 'See them');
  const m = db.meeting,
    next = m && !meetingBusy && nextUp(m);
  if (next) add(`${callName(next)} is next in the meeting`, titleOf(m), () => go('office', 'room'), 'Open it');
  return list;
}

/* ----- Getting around ----- */
function openProject(id) {
  if (db.job && db.job.id === id) {
    delete db.job.unseen;
    return go('team');
  }
  openJob(id);
  go('team');
}
function newProject() {
  parkJob();
  go('team');
}
function openMeeting(old) {
  if (old === db.meeting) return go('office', 'room');
  if (meetingBusy) return say('Someone is still writing in the other meeting. Pause it first.');
  if (db.meeting) putAway();
  db.meetings = db.meetings.filter(x => x !== old);
  db.meeting = { ...old, queue: old.queue || [] };
  save();
  go('office', 'room');
  runMeeting(); // anyone who hadn't spoken yet carries on
}
const inOffice = () => ['office', 'person'].includes(route().page);
// Something changed while the team was working
function officeMoved() {
  if (inOffice() && ![...document.querySelectorAll('#view textarea')].some(x => x.value)) draw(true);
}
// When I was last in here, on this device
const SEEN = KEY + '-office-seen';
let leftAt = 0;
try {
  leftAt = +localStorage.getItem(SEEN) || 0;
} catch (e) {
  /* private window */
}
let wasInOffice = false;
function leftOffice() {
  if (!wasInOffice) return;
  wasInOffice = false;
  leftAt = Date.now();
  try {
    localStorage.setItem(SEEN, leftAt);
  } catch (e) {
    /* no room, so it's only known until the page closes */
  }
}
window.addEventListener('hashchange', () => !inOffice() && leftOffice());
window.addEventListener('pagehide', leftOffice);

/* ----- Small pieces ----- */
const kindOf = a => (a === db.boss ? 'boss' : ['', 'finds', 'makes', 'checks'][a === VISUALISER ? 2 : stageOf(a.name)]);
function badge(role, on) {
  const a = memberOf(role) || { name: role, brief: '' };
  return h('span', { className: `badge ${kindOf(a)}${on ? ' on' : ''}`, title: whoIs(a) }, callName(a).slice(0, 2));
}
function progress(j) {
  const at = placeOf(j),
    over = !openStep(j);
  return h('span', { className: 'steps-bar' }, ...LINE.map((_, i) => h('i', { className: over || i < at ? 'done' : i === at ? 'here' : '' })));
}
// The real page, small. It can't run anything, so it costs the iPad very little
const thumb = j => pagePicture(jobPage(j).html);
function pagePicture(html) {
  if (!html) return null;
  const frame = h('iframe', { srcdoc: html, tabIndex: -1, title: '' });
  frame.setAttribute('sandbox', '');
  frame.setAttribute('loading', 'lazy');
  frame.setAttribute('scrolling', 'no');
  return h('span', { className: 'thumb', 'aria-hidden': 'true' }, frame);
}
function officeTop(at) {
  const tab = (name, to) =>
    h('button', { className: at === to ? 'on' : '', onclick: () => go('office', to), 'aria-current': at === to ? 'page' : 'false' }, name);
  const vote = voteButton(),
    bets = betsButton(),
    ring = callButton('Call');
  vote.textContent = 'Vote';
  bets.textContent = 'Bets';
  for (const b of [vote, bets, ring]) b.className = 'hq-button';
  ring.classList.add('ring');
  return h(
    'header',
    { className: 'hq-top' },
    h(
      'nav',
      { 'aria-label': 'The office' },
      OWN_APP ? null : h('button', { onclick: () => go('home') }, '‹ Home'),
      tab('Office', ''),
      tab('Command', 'command'),
      tab('Projects', 'projects'),
      tab('Portfolio', 'portfolio'),
      tab('Files', 'files'),
      tab('Diary', 'diary'),
      tab('Data', 'data')
    ),
    h(
      'div',
      null,
      meetingBusy ? null : ring,
      h('button', { className: 'hq-button', onclick: () => go('office', 'room') }, 'Meeting'),
      vote,
      bets,
      h('button', { className: 'hq-button main', onclick: newProject }, 'New project')
    )
  );
}

/* ----- The front page ----- */
let fitting = null;
function drawFloor(view) {
  wasInOffice = true;
  const seats = seating(),
    m = db.meeting,
    asks = needsMe(),
    open = openProjects().sort((a, b) => lastMoved(b) - lastMoved(a)),
    first = open.find(isWorkingOn) || open[0],
    lights = [],
    lit = (x, y, w, height) =>
      lights.push(
        h('span', {
          className: 'lit',
          style: `left:${x - w / 2}px;top:${y - height / 2}px;width:${w}px;height:${height}px;background-position:${-(x - w / 2 + (FLOOR.picture - FLOOR.w) / 2)}px ${-(y - height / 2)}px`
        })
      );
  const people = everyone()
    .filter(a => seats.has(a.name))
    .map(a => {
      const seat = seats.get(a.name),
        [x, y] = SEATS[seat],
        now = doingNow(a);
      if (now) seat === 'boss' ? lit(x, y + 4, 180, 120) : lit(x, y + 8, 112, 74);
      return h(
        'button',
        {
          className: 'seat' + (now ? (now.on ? ' busy' : ' waits') : ''),
          style: `left:${x}px;top:${y}px`,
          onclick: () => go('person', a.name),
          'aria-label': `${whoIs(a)}${now ? `, ${now.text.toLowerCase()}` : ''}`
        },
        h('span', null, callName(a), now ? h('i', null, now.text) : null)
      );
    });
  if (m) lit(ROOM[0] + 4, ROOM[1] + 6, 230, 120);
  const stage = h(
    'div',
    { className: 'floor' },
    h('span', { className: 'floor-off' }),
    ...lights,
    h(
      'button',
      { className: 'wall', 'aria-label': 'Command centre', onclick: () => go('office', first ? 'command' : 'projects') },
      first ? h('b', null, projectName(first, 32)) : h('b', null, 'No open projects'),
      first ? h('span', null, short(stateOf(first), 44)) : h('span', null, 'Tell Gemma what you want made'),
      first ? progress(first) : null
    ),
    ...people,
    h(
      'button',
      { className: 'seat meeting-room' + (m ? ' busy' : ''), style: `left:${ROOM[0]}px;top:${ROOM[1]}px`, onclick: () => go('office', 'room') },
      h('span', null, m ? (meetingBusy ? 'Meeting on now' : 'Meeting open') : 'Meeting room', h('i', null, m ? short(titleOf(m), 30) : 'Call everyone in'))
    ),
    h(
      'button',
      {
        className: 'my-desk' + (asks.length ? ' asks' : ''),
        id: 'needsMe',
        onclick: () => (asks.length === 1 ? asks[0].open() : asks.length ? go('office', 'diary') : newProject())
      },
      asks.length > 1 ? `${asks.length} things need you` : asks.length ? '1 thing needs you' : 'Nothing needs you'
    )
  );
  const strip = h(
    'div',
    { className: 'hq-strip' },
    ...open
      .slice(0, 3)
      .map(j =>
        h(
          'button',
          { onclick: () => openProject(j.id) },
          h('b', null, projectName(j, 34)),
          h('span', { className: !j.stage && (waitsForMe(j) || (!isWorkingOn(j) && !isLinedUp(j) && turnsNow(j).length)) ? 'asks' : '' }, j.stage ? 'Paused' : isWorkingOn(j) ? 'Working' : isLinedUp(j) ? 'Next up' : 'Needs you'),
          progress(j)
        )
      )
  );
  // On a phone the desks are too small to read, so everyone is listed under the picture
  const list = h(
    'div',
    { className: 'hq-people' },
    ...everyone().map(a => {
      const now = doingNow(a);
      return h('button', { onclick: () => go('person', a.name) }, badge(a.name, !!now), h('span', null, h('b', null, callName(a)), h('i', null, now ? now.text : a === db.boss ? 'Boss' : a.name)));
    })
  );
  const page = h('div', { className: 'page hq' }, officeTop(''), h('div', { className: 'floor-box' }, stage), strip, list);
  view.append(page);
  const fit = () => {
    const w = page.clientWidth,
      tall = w < page.clientHeight * 1.12,
      size = tall ? w / FLOOR.w : Math.min(w / FLOOR.w, (page.clientHeight - 48) / FLOOR.h);
    page.classList.toggle('tall', tall);
    page.classList.toggle('tiny', size < 0.7);
    page.style.setProperty('--size', size);
  };
  fit();
  if (fitting) fitting.disconnect();
  fitting = window.ResizeObserver ? new ResizeObserver(fit) : null;
  if (fitting) fitting.observe(page);
}

/* ----- Projects: each one is a line from the plan to the finish ----- */
function projectLine(j, picture) {
  const at = placeOf(j),
    over = !openStep(j),
    ask = !over && needsMe().find(x => x.id && x.id === j.id),
    turns = waitsForMe(j) ? [] : turnsNow(j),
    what = j.stage === 'paused' ? 'Paused' : isLinedUp(j) ? 'Next up, when another one finishes' : over ? `Finished ${shortDate(dayKey(new Date(lastMoved(j) || Date.now())))}` : turns.length ? short(taskOf(turns[0]), 60) : '';
  return h(
    'div',
    { className: 'line' + (over ? ' over' : ask ? ' asks' : '') },
    h(
      'button',
      { className: 'line-name', onclick: () => openProject(j.id) },
      picture ? thumb(j) : null,
      h('span', null, h('b', null, projectName(j)), h('i', null, over ? 'Open it ›' : `Step ${at + 1} of 5, ${LINE[at].toLowerCase()}`))
    ),
    h(
      'div',
      { className: 'line-stops' },
      ...LINE.map((name, i) =>
        h(
          'span',
          { className: over || i < at ? 'done' : i === at ? 'done here' : '', title: name },
          i === at && !over ? h('span', { className: 'badges' }, ...(turns.length ? turns.slice(0, 3).map(s => badge(s.agent, true)) : [badge('Boss', true)])) : h('i')
        )
      ),
      h(
        'div',
        { className: 'line-now', style: `grid-column:${at === 0 ? '1 / 4' : at === 4 ? '3 / 6' : `${at} / ${at + 3}`};text-align:${at === 0 ? 'left' : at === 4 ? 'right' : 'center'}` },
        ask ? h('button', { className: 'hq-button asks', onclick: ask.open }, ask.text) : h('p', { className: 'soft' }, what)
      )
    )
  );
}
function drawProjects(view) {
  wasInOffice = true;
  const all = [db.job, ...(db.jobs || [])].filter(Boolean).sort((a, b) => lastMoved(b) - lastMoved(a)),
    open = all.filter(j => !isOver(j)),
    stopped = open.filter(j => !isWorkingOn(j) && !isLinedUp(j) && myTurns(j).length),
    done = all.filter(j => isOver(j) && j.stage !== 'dropped' && !j.delivered && opensUp(j)),
    dropped = all.filter(j => j.stage === 'dropped'),
    row = j => h('button', { className: 'past', onclick: () => openProject(j.id) }, projectName(j, 90), h('span', { className: 'soft' }, ` · ${stateOf(j)}`));
  view.append(
    h(
      'div',
      { className: 'page hq-page' },
      officeTop('projects'),
      ...filesInOffice(),
      ...(teamFiles().length ? [h('h2', null, 'What they are making')] : []),
      ...(all.length ? [] : [teamFiles().length ? null : h('h1', null, 'No projects yet'), soft('Tell Gemma what you want made. She splits it up and picks who does what.'), h('button', { className: 'solid', onclick: newProject }, 'Start one')].filter(Boolean)),
      stopped.length > 1 ? h('button', { className: 'hq-button main', id: 'startAll', style: 'margin-top:14px', onclick: () => startAll(stopped) }, `Carry on with all ${stopped.length}`) : null,
      all.length ? h('div', { className: 'line-names', 'aria-hidden': 'true' }, ...LINE.map(x => h('span', null, x))) : null,
      ...open.map((j, i) => projectLine(j, i < 4)),
      ...done.slice(0, 4).map((j, i) => projectLine(j, open.length + i < 5)),
      ...(done.length > 4 ? [h('h2', null, 'Finished earlier'), ...done.slice(4).map(row)] : []),
      ...writtenInOffice(),
      ...(dropped.length ? [h('h2', null, 'Abandoned'), ...dropped.map(row)] : [])
    )
  );
}

/* ----- The diary: what happened, newest first ----- */
function diaryEntries() {
  const roles = everyone()
    .map(a => a.name)
    .sort((a, b) => b.length - a.length);
  const list = [];
  for (const j of [db.job, ...(db.jobs || [])].filter(Boolean))
    for (const x of j.log || []) {
      const role = roles.find(r => x.text.startsWith(r + ' '));
      list.push({ at: x.at, day: dayKey(new Date(x.at)), role, who: role ? nameOfRole(role) : '', text: role ? x.text.slice(role.length + 1) : x.text, job: j });
    }
  for (const m of [db.meeting, ...(db.meetings || [])].filter(Boolean))
    if (m.day && !m.forgotten) list.push({ at: 0, day: m.day, text: `${m.kind === 'debrief' ? 'The weekly debrief' : `${m.call ? 'A call' : 'A meeting'} about ${titleOf(m)}`}`, open: () => openMeeting(m) });
  for (const v of db.votes || []) if (v.day) list.push({ at: 0, day: v.day, text: `A vote on ${short(v.question, 90)}`, open: () => go('vote', v.id) });
  for (const p of ownAll()) list.push({ at: p.at, day: p.day, role: p.role, who: nameOfRole(p.role), text: `finished ${p.title}, a project of their own`, open: () => ownOpen(p) });
  return list.sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at);
}
const clockOf = at => new Date(at).toTimeString().slice(0, 5);
let diaryDays = 3; // how many days are open
let diaryShow = { who: '', job: '', kind: '' }; // what the feed is cut down to
const DIARY_KINDS = {
  'Work handed in': /finished|made the plan|asked the|added something/,
  Tests: /tried it|sent it back/,
  Problems: /stopped|couldn't do|sent it back|problem/,
  'What you decided': /^You /
};
function diaryFilters(all) {
  const pick = (key, first, options) =>
    h(
      'select',
      {
        'aria-label': first,
        onchange: e => {
          diaryShow[key] = e.target.value;
          draw(true);
        }
      },
      h('option', { value: '' }, first),
      ...options.map(([v, t]) => h('option', { value: v, selected: diaryShow[key] === v }, t))
    );
  const jobs = [...new Map(all.filter(x => x.job).map(x => [x.job.id, x.job])).values()];
  return h(
    'div',
    { className: 'row filters' },
    pick('who', 'Everyone', [...Object.keys(DEPARTMENTS).map(d => ['#' + d, d]), ...everyone().map(a => [a.name, callName(a)])]),
    pick('job', 'Every project', jobs.map(j => [j.id, projectName(j, 34)])),
    pick('kind', 'Everything', Object.keys(DIARY_KINDS).map(k => [k, k]))
  );
}
const diaryFits = x =>
  (!diaryShow.who || (x.role && (diaryShow.who[0] === '#' ? departmentOf(x.role) === diaryShow.who.slice(1) : x.role === diaryShow.who))) &&
  (!diaryShow.job || (x.job && x.job.id === diaryShow.job)) &&
  (!diaryShow.kind || DIARY_KINDS[diaryShow.kind].test(x.text));
function drawDiary(view) {
  wasInOffice = true;
  const asks = needsMe(),
    every = diaryEntries(),
    all = every.filter(diaryFits),
    since = leftAt || 0,
    fresh = since ? all.filter(x => x.at > since) : [],
    rest = all.filter(x => !fresh.includes(x)),
    days = [...new Set(rest.map(x => x.day))],
    shown = new Set(); // one picture for each project is enough
  const row = x =>
    h(
      'button',
      { className: 'entry', onclick: x.open || (() => openProject(x.job.id)) },
      h('time', null, x.at ? clockOf(x.at) : ''),
      h('span', null, h('span', null, x.who ? h('b', null, x.who + ' ') : null, short(x.text, 220)), x.job ? h('i', null, projectName(x.job)) : null),
      x.job && /^(finished|You finished)/.test(x.text) && !shown.has(x.job) && shown.size < 3 && shown.add(x.job) ? thumb(x.job) : null
    );
  const dayName = d => (d === dayKey() ? (fresh.length ? 'Earlier today' : 'Today') : daysUntil(d) === -1 ? 'Yesterday' : `${DAYS[fromKey(d).getDay()]} ${shortDate(d)}`);
  const working = everyone()
    .map(a => [a, doingNow(a)])
    .filter(x => x[1] && x[1].on);
  const next = [];
  for (const j of openProjects()) {
    if (isHeld(j)) continue;
    const now = turnsNow(j),
      later = j.steps.find(s => !s.out && !s.skipped && !now.includes(s));
    if (later) next.push([j, later]);
  }
  const person = (role, text) => h('button', { className: 'side-person', onclick: () => go('person', role) }, badge(role, false), h('span', null, h('b', null, nameOfRole(role)), h('i', null, text)));
  view.append(
    h(
      'div',
      { className: 'page hq-page' },
      officeTop('diary'),
      h(
        'div',
        { className: 'diary' },
        h(
          'div',
          null,
          every.length > 5 ? diaryFilters(every) : null,
          ...(asks.length
            ? [
                h('h2', { className: 'asks' }, 'Waiting for you'),
                ...asks.map(x =>
                  h('div', { className: 'ask' }, h('span', null, h('b', null, x.text), h('i', null, x.about)), h('button', { className: 'hq-button asks', onclick: x.open }, x.button))
                )
              ]
            : []),
          ...(since
            ? [h('h2', null, `Since you left ${dayKey(new Date(since)) === dayKey() ? 'at' : `on ${shortDate(dayKey(new Date(since)))} at`} ${clockOf(since)}`), ...(fresh.length ? fresh.map(row) : [soft('Nothing new.')])]
            : []),
          ...days.slice(0, diaryDays).flatMap(d => [h('h2', null, dayName(d)), ...rest.filter(x => x.day === d).map(row)]),
          all.length ? null : every.length ? soft('Nothing like that.') : soft('Nothing has happened yet. What the team does on your projects gets written down here by itself.'),
          days.length > diaryDays
            ? h(
                'button',
                {
                  className: 'quiet',
                  onclick: () => {
                    diaryDays += 7;
                    draw(true);
                  }
                },
                'Show older days'
              )
            : null
        ),
        h(
          'aside',
          null,
          h('h2', null, 'On now'),
          ...(working.length ? working.map(([a, now]) => person(a.name, now.step ? short(taskOf(now.step), 50) : now.text)) : [soft(asks.length ? 'Nobody. They are waiting for you.' : 'Nobody right now.')]),
          ...(next.length ? [h('h2', null, 'Up next'), ...next.map(([, s]) => person(s.kind ? 'Boss' : s.agent, short(taskOf(s), 50)))] : [])
        )
      )
    )
  );
}

/* ----- One person ----- */
// Counted from saved work, so it's only as old as the projects that are kept
function personFacts(a) {
  const turns = turnsBy(a.name),
    tests = a.name === 'Tester' ? allJobs().flatMap(j => j.tests || []) : [],
    say = (n, text) => (n ? `${n} ${text}` : '');
  const jobs = new Set(allJobs().filter(j => j.steps.some(s => turns.includes(s)))).size,
    bits = tests.length
      ? [plural(tests.length, 'test') + ' run', say(tests.filter(t => t.problems.length).length, 'found something wrong')]
      : [turns.length ? `${plural(turns.length, 'turn')} on ${plural(jobs, 'project')}` : '', say(turns.filter(s => s.by && /, for /.test(s.by)).length, 'by a stand-in')];
  return bits.some(Boolean) ? soft(bits.filter(Boolean).join(', ') + '.') : null;
}
let cameFrom = ''; // so the settings form comes back to the same person
function drawPerson(view, role) {
  wasInOffice = true;
  const a = memberOf(role);
  if (!a)
    return view.append(h('div', { className: 'page' }, h('h1', null, 'Nobody has that job'), h('button', { className: 'solid', onclick: () => go('office') }, 'Back to the office')));
  const name = callName(a),
    seat = seating().get(a.name) || 'w6',
    now = doingNow(a),
    mine = a === db.boss ? s => !!s.kind : s => !s.kind && s.agent === a.name,
    work = [db.job, ...(db.jobs || [])]
      .filter(Boolean)
      .sort((x, y) => lastMoved(y) - lastMoved(x))
      .map(j => ({ j, steps: j.steps.filter(s => s.out && mine(s)) }))
      .filter(x => x.steps.length),
    ai = aiFor(a),
    met = meetingsOf(a),
    did = lastDid(a),
    state = availability(a);
  let pictures = 0;
  view.append(
    h(
      'div',
      { className: 'page person-page' },
      pictureHead(
        'side-picture',
        `hq/desk-${seat}.jpg`,
        '50% 60%',
        backButton('Office', () => go('office')),
        name,
        a === VISUALISER ? (canDraw() ? 'Draws the ideas in meetings' : 'Draws the ideas in meetings. Needs a Gemini key.') : `${a.name}, ${departmentOf(a.name)}. Runs on ${ai}`
      ),
      h(
        'div',
        { className: 'about' },
        h(
          'header',
          null,
          soft(a === VISUALISER ? '' : doesItself(ai) ? 'Answers without you.' : 'You copy the question and paste the answer.'),
          a === VISUALISER
            ? null
            : h(
                'button',
                {
                  className: 'hq-button main',
                  onclick: () => {
                    if (!db.meeting) picked_people = new Set([a.name]);
                    go('office', 'room');
                    if (db.meeting) say('There is a meeting open. End it first to ask one person.');
                  }
                },
                `Ask ${name}`
              )
        ),
        now
          ? h(
              'button',
              { className: 'doing' + (now.on ? '' : ' waits'), onclick: () => (now.own ? go('office', 'own') : now.meeting ? go('office', 'room') : openProject(now.job.id)) },
              h('span', null, now.on ? 'On now' : 'Waiting for you'),
              h('b', null, now.own ? now.text : now.meeting ? (now.on ? now.text : 'The meeting') : short(taskOf(now.step), 110)),
              h('i', null, now.own ? 'Nobody asked for this one' : now.meeting ? (db.meeting ? titleOf(db.meeting) : '') : [now.job, ...(now.others || [])].map(j => projectName(j)).join(', '))
            )
          : h('p', { className: 'doing' }, h('span', null, { booked: `Next up: ${state.about}`, out: 'Out of messages today' }[state.is] || 'Nothing on right now'), did ? h('b', null, did.text) : null, did ? h('i', null, `The last thing ${name} did, ${dayWord(did.day)}`) : null),
        a === VISUALISER ? null : personFacts(a),
        ...ownPanel(a),
        personStats(a),
        met.length ? h('h2', null, 'Meetings, calls and files') : null,
        ...met.slice(0, 5).map(x => h('button', { className: 'said-last', onclick: () => openMeeting(x.m) }, h('b', null, meetingWord(x)), h('span', null, short(plain(x.turns[x.turns.length - 1].text), 160)), h('i', null, firstUpper(dayWord(x.m.day))))),
        a === VISUALISER ? null : h('h2', null, 'Work on your projects'),
        a === VISUALISER
          ? null
          : work.length
            ? h(
                'div',
                { className: 'past-work' },
                ...work.slice(0, 6).map(({ j, steps }) =>
                  h(
                    'button',
                    { onclick: () => openProject(j.id) },
                    pictures < 3 && jobPage(j).html && ++pictures ? thumb(j) : null,
                    h('b', null, projectName(j)),
                    h('i', null, short(taskOf(steps[steps.length - 1]), 80))
                  )
                )
              )
            : soft('None yet. They show here once a project uses them.'),

        ...(a === VISUALISER ? [] : growthPanel(a)),
        h('h2', null, `What ${name} is told to do`),
        h('p', null, a.brief),
        a === VISUALISER
          ? null
          : h(
              'button',
              {
                className: 'hq-button',
                onclick: () => {
                  editingAgent = a;
                  cameFrom = a.name;
                  go('team');
                }
              },
              'Change this'
            )
      )
    )
  );
}
