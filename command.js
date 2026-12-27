// The command centre: what to do first, how each project is getting on, who is free, what's going wrong
// and how the projects are connected. All of it is worked out from what's saved, so it costs no messages.
'use strict';

/* ----- Departments. They only group the people there already are ----- */
const DEPARTMENTS = {
  Management: ['Boss', 'Planner'],
  Engineering: ['Coder', 'Second coder', 'Systems architect'],
  'Research and data': ['Researcher', 'Fact checker', 'Data analyst'],
  Creative: ['Designer', 'Artist', 'Visualiser', 'Writer'],
  'Quality and security': ['Reviewer', 'Security checker', 'Tester']
};
const departmentOf = role =>
  Object.keys(DEPARTMENTS).find(d => DEPARTMENTS[d].includes(role)) || { 1: 'Research and data', 3: 'Quality and security' }[stageOf(role)] || 'Engineering';
const allJobs = () => [db.job, ...(db.jobs || [])].filter(Boolean);
const turnsBy = role => allJobs().flatMap(j => j.steps.filter(s => s.out && !s.temp && !s.outside && (role === 'Boss' ? !!s.kind : !s.kind && s.agent === role)));
// Whoever has done the most. It's a fact about the work, not a title
function leadOf(people) {
  const best = people.map(a => [a, turnsBy(a.name).length]).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] ? best[0] : null;
}
// What each person is up to, from the real state of the projects
function availability(a) {
  const now = doingNow(a);
  if (now && !now.own) return { is: now.on ? 'busy' : 'waits', text: now.on ? now.text : 'Waiting for you', about: now.job ? projectName(now.job, 40) : 'the meeting' };
  const next = openProjects().filter(j => !isHeld(j) && j.steps.some(s => !s.out && !s.skipped && (s.kind ? 'Boss' : s.agent) === a.name));
  if (next.length) return { is: 'booked', text: 'Next up', about: projectName(next[0], 40) };
  const ai = a === VISUALISER ? '' : aiFor(a);
  if (outToday().includes(a.ai) && !jobDoes(ai, {})) return { is: 'out', text: 'Out of messages today', about: '' };
  const did = lastDid(a);
  if (now) return { is: 'free', text: 'Free', about: 'on a project of their own' };
  return { is: 'free', text: 'Free', about: did ? `${did.text.charAt(0).toLowerCase()}${did.text.slice(1)} ${dayWord(did.day)}` : '' };
}

/* ----- How a project is getting on ----- */
const daysStill = j => (lastMoved(j) ? Math.floor((Date.now() - lastMoved(j)) / 86400000) : 0);
const shareDone = j => {
  const turns = j.steps.filter(s => !s.skipped);
  return turns.length ? turns.filter(s => s.out).length / turns.length : 0;
};
function healthOf(j) {
  const next = openStep(j),
    stuck = turnsNow(j).find(s => s.trouble),
    left = j.due ? daysUntil(j.due) : null;
  if (j.stage === 'dropped') return { is: 'off', text: 'Abandoned', why: '' };
  if (!next) return problemsWith(j).length ? { is: 'risk', text: 'Has a problem', why: problemsWith(j)[0] } : { is: 'good', text: j.delivered ? 'Finished' : 'Ready to finish off', why: '' };
  if (j.stage === 'paused') return { is: 'off', text: 'Paused', why: '' };
  if (isWorkingOn(j)) return { is: 'good', text: 'Working', why: `${nameOfRole(next.kind ? 'Boss' : next.agent)} is on it` };
  if (isLinedUp(j)) return { is: 'good', text: 'Next up', why: 'It starts when another one finishes' };
  if (stuck) return { is: 'risk', text: 'Stopped', why: stuck.trouble };
  if (left !== null && left < 0) return { is: 'risk', text: 'Late', why: `It was needed ${shortDate(j.due)}` };
  if (left !== null && left <= 2 && shareDone(j) < 0.7) return { is: 'risk', text: 'Tight', why: `Needed ${dueText(j.due)}, with ${Math.round(shareDone(j) * 100)}% of the turns done` };
  if (waitsForMe(j)) return { is: 'waits', text: 'Needs your yes', why: 'The plan is ready' };
  if (daysStill(j) >= 7) return { is: 'risk', text: 'Gone quiet', why: `Nothing has happened for ${daysStill(j)} days` };
  const warn = warningsOf(j);
  if (warn.length) return { is: 'waits', text: 'Keep an eye on it', why: warn[0] };
  return { is: 'waits', text: 'Waiting for you', why: `${nameOfRole(next.kind ? 'Boss' : next.agent)} is next` };
}
// Real times of real turns. Too few of them and it doesn't guess
function timeLeft(j) {
  const took = allJobs()
    .flatMap(x => x.steps)
    .map(s => s.took)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const rounds = new Set(j.steps.filter(s => !s.out && !s.skipped).map(s => s.round)).size;
  if (took.length < 4 || !rounds) return '';
  const mins = Math.max(1, Math.round((took[Math.floor(took.length / 2)] * rounds) / 60000));
  return `About ${plural(mins, 'minute')} of work left, going by past turns`;
}
// What to do first, and why. She suggests, and nothing is moved or dropped because of it
function firstThings() {
  return openProjects()
    .filter(j => j.stage !== 'paused')
    .map(j => {
      const left = j.due ? daysUntil(j.due) : null,
        done = shareDone(j),
        why = [];
      let score = done * 20;
      if (j.first) (score += 100), why.push('you said to do it first');
      if (left !== null && left < 0) (score += 60), why.push('it is late');
      else if (left !== null && left <= 7) (score += 45 - left * 4), why.push(`it is needed ${dueText(j.due)}`);
      if (waitsForMe(j)) (score += 25), why.push('it only needs your yes');
      else if (turnsNow(j).some(s => s.trouble)) (score += 18), why.push('it stopped and needs another go');
      if (done >= 0.6) why.push('it is nearly there');
      if (allJobs().some(x => x !== j && !isOver(x) && (x.reuse || []).includes(j.id))) (score += 30), why.push('another project builds on it');
      if (daysStill(j) >= 7) (score += 8), why.push('it has gone quiet');
      return { j, score, why: why.length ? why.slice(0, 2).join(' and ') : 'it is the furthest along' };
    })
    .sort((a, b) => b.score - a.score);
}

/* ----- What Atlas sees when all the projects are put side by side ----- */
const errorKind = p => (p.match(/(?:Type|Reference|Syntax|Range)Error|scrolls sideways|go nowhere|nothing on it|never finished|saved data|did not load|cut off/i) || [''])[0].toLowerCase();
const ERROR_SAID = { 'scrolls sideways': 'pages that scroll sideways on a phone', 'go nowhere': 'links that go nowhere', 'nothing on it': 'pages that open empty', 'never finished': "pages that don't finish loading", 'saved data': 'pages that break when they open with saved data', 'did not load': "pictures or files that don't load", 'cut off': 'pages cut off before the end' };
function atlasNoticed() {
  const out = [],
    live = allJobs().filter(j => j.stage !== 'dropped'),
    seen = {};
  for (const j of live) {
    const kinds = new Set((j.tests || []).flatMap(t => t.problems).map(errorKind).filter(Boolean));
    for (const k of kinds) (seen[k] = seen[k] || []).push(j);
    if (openStep(j) || j.type === 'answer') continue;
    const part = checksOf(j).filter(c => c.is !== 'yes');
    if (part.length) out.push({ id: `part-${j.id}`, job: j, text: `${part.length === 1 ? 'One thing' : `${part.length} things`} you asked for ${part.length === 1 ? "isn't" : "aren't"} fully there: ${part.map(c => c.what).join(', ')}`, kind: 'Unfinished' });
    if (needsTest(j)) out.push({ id: `test-${j.id}`, job: j, text: 'The finished page has never been tested', kind: 'No test' });
    if (jobPage(j).html.length > 150000) out.push({ id: `big-${j.id}`, job: j, text: `The page is ${Math.round(jobPage(j).html.length / 1000)} KB. That's long for one page, so it could be made simpler`, kind: 'Simplify' });
  }
  for (const [k, list] of Object.entries(seen))
    if (list.length > 1) out.unshift({ id: `again-${k}`, job: list[0], text: `The same kind of problem in ${list.length} projects: ${ERROR_SAID[k] || k.replace('error', ' errors in the code')}`, kind: 'Keeps happening' });
  return out;
}

/* ----- Connections between projects, finished work and meetings ----- */
function connections() {
  const jobs = allJobs()
      .filter(j => j.stage !== 'dropped')
      .sort((a, b) => lastMoved(b) - lastMoved(a))
      .slice(0, 14),
    links = [],
    meetings = [];
  for (const j of jobs) {
    for (const id of j.reuse || []) if (jobs.some(x => x.id === id)) links.push({ a: j.id, b: id, why: 'builds on' });
    const m = j.meeting && everyMeeting().find(x => x.id === j.meeting && !x.forgotten);
    if (m) {
      if (!meetings.includes(m)) meetings.push(m);
      links.push({ a: j.id, b: 'm' + m.id, why: 'came from' });
    }
  }
  // The same subject, by the words that matter. Not certain, so it's drawn dotted
  const about = jobs.map(j => ({ id: j.id, title: projectName(j, 60), text: j.goal, day: j.day }));
  for (const x of about)
    for (const y of matching(x.text, about.filter(o => o.id > x.id)).slice(0, 2)) if (!links.some(l => (l.a === x.id && l.b === y.id) || (l.a === y.id && l.b === x.id))) links.push({ a: x.id, b: y.id, why: 'same subject', maybe: true });
  return { jobs, meetings, links };
}
function projectMap() {
  const { jobs, meetings, links } = connections();
  if (jobs.length < 2 && !links.length) return soft('The map shows up once there are two projects.');
  const cols = [meetings.map(m => ({ id: 'm' + m.id, name: titleOf(m), what: 'Meeting', open: () => openMeeting(m) })), ...[false, true].map(over => jobs.filter(j => !openStep(j) === over).map(j => ({ id: j.id, name: j.delivered ? j.delivered.name : projectName(j, 44), what: over ? 'Finished' : healthOf(j).text, open: () => (j.delivered ? go('office', 'portfolio/' + j.id) : openProject(j.id)) })))],
    used = cols.filter(c => c.length),
    row = 78,
    height = Math.max(...used.map(c => c.length)) * row,
    at = new Map();
  used.forEach((c, x) => c.forEach((n, y) => at.set(n.id, { x: (x + 0.5) / used.length, y: (y + 0.5) * row + (height - c.length * row) / 2, col: x })));
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 1000 ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  for (const l of links) {
    const a = at.get(l.a),
      b = at.get(l.b);
    if (!a || !b) continue;
    const p = document.createElementNS(SVG, 'path'),
      [x1, x2] = [a.x * 1000, b.x * 1000],
      bend = a.col === b.col ? x1 + 170 : (x1 + x2) / 2;
    p.setAttribute('d', `M${x1} ${a.y} C${bend} ${a.y} ${bend} ${b.y} ${x2} ${b.y}`);
    p.setAttribute('class', l.maybe ? 'maybe' : '');
    svg.append(p);
  }
  return h(
    'div',
    null,
    h(
      'div',
      { className: 'map', style: `height:${height}px` },
      svg,
      ...used.flat().map(n => h('button', { className: 'map-spot', style: `left:${at.get(n.id).x * 100}%;top:${at.get(n.id).y}px;width:${Math.floor(92 / used.length)}%`, onclick: n.open }, h('b', null, short(n.name, 46)), h('i', null, n.what)))
    ),
    links.length
      ? h('ul', { className: 'map-list' }, ...links.map(l => {
          const name = id => {
            const n = used.flat().find(x => x.id === id);
            return n ? short(n.name, 46) : '';
          };
          return h('li', null, l.maybe ? `${name(l.a)} and ${name(l.b)} look like the same subject` : `${name(l.a)} ${l.why} ${name(l.b)}`);
        }))
      : soft('Nothing connects them yet.')
  );
}

/* ----- The page ----- */
function healthTag(j) {
  const x = healthOf(j);
  return h('span', { className: `health ${x.is}`, title: x.why }, x.text);
}
function dueBox(j) {
  const box = h('input', {
    type: 'date',
    value: j.due || '',
    onchange: () => {
      if (box.value) j.due = box.value;
      else delete j.due;
      logJob(j, box.value ? `You said it is needed by ${shortDate(box.value)}` : 'You took the date off it');
      save();
      draw(true);
    }
  });
  return h('label', { className: 'due' }, 'Needed by ', box);
}
const firstButton = j =>
  h(
    'button',
    {
      className: 'quiet',
      'aria-pressed': String(!!j.first),
      onclick: () => {
        if (j.first) delete j.first;
        else j.first = true;
        save();
        draw(true);
      }
    },
    j.first ? 'Not first any more' : 'Do this first'
  );
function drawCommand(view) {
  wasInOffice = true;
  const open = openProjects(),
    order = firstThings(),
    list = [...order.map(x => x.j), ...open.filter(j => j.stage === 'paused')],
    ready = allJobs().filter(j => !openStep(j) && !j.delivered && j.stage !== 'dropped'),
    asks = needsMe(),
    people = everyone().map(a => [a, availability(a)]),
    count = is => people.filter(([, x]) => x.is === is).length,
    see = atlasNoticed(),
    tile = (n, text, to) => h(to ? 'button' : 'div', { className: 'tile', ...(to && { onclick: to }) }, h('b', null, String(n)), h('span', null, text)),
    top = order[0];
  const row = j => {
    const x = healthOf(j),
      time = timeLeft(j),
      turns = j.steps.filter(s => !s.skipped);
    return h(
      'div',
      { className: 'cc-row' },
      h('button', { className: 'cc-name', onclick: () => openProject(j.id) }, h('b', null, projectName(j, 60)), h('span', { className: 'soft' }, `${turns.filter(s => s.out).length} of ${turns.length} turns, started ${shortDate(j.day)}${j.due ? `, needed ${dueText(j.due)}` : ''}`)),
      h('div', null, healthTag(j), progress(j)),
      h('p', { className: 'soft' }, [x.why, time].filter(Boolean).join('. ')),
      h('div', { className: 'row' }, firstButton(j), dueBox(j))
    );
  };
  view.append(
    h(
      'div',
      { className: 'page hq-page' },
      officeTop('command'),
      h(
        'div',
        { className: 'tiles' },
        tile(open.length, open.length === 1 ? 'open project' : 'open projects', () => go('office', 'projects')),
        tile(asks.length, asks.length === 1 ? 'thing needs you' : 'things need you', asks.length ? () => go('office', 'diary') : null),
        tile(count('busy'), 'working now'),
        tile(count('free'), 'free'),
        tile(inPortfolio().length, 'in the portfolio', () => go('office', 'portfolio'))
      ),
      top
        ? h(
            'button',
            { className: 'cc-first', onclick: () => openProject(top.j.id) },
            h('span', null, `${callName(db.boss)} would do this first`),
            h('b', null, projectName(top.j, 70)),
            h('i', null, `Because ${top.why}.`)
          )
        : null,
      h('h2', null, 'Projects'),
      ...(list.length ? list.map(row) : [soft('No open projects. Tell Gemma what you want made.')]),
      ...ready.slice(0, 5).map(j => h('div', { className: 'cc-row' }, h('button', { className: 'cc-name', onclick: () => openProject(j.id) }, h('b', null, projectName(j, 60)), h('span', { className: 'soft' }, 'Every turn is done')), h('div', null, healthTag(j), progress(j)), h('p', { className: 'soft' }, healthOf(j).why || (opensUp(j) ? 'Press Finish Project to check it and put it in the portfolio.' : 'Press Finish Project to check it.')))),
      see.length ? h('h2', null, `What ${nameOfRole('Systems architect')} noticed`) : null,
      ...see.slice(0, 6).map(x => h('button', { className: 'noticed', onclick: () => openProject(x.job.id) }, h('span', null, x.kind), h('b', null, x.text), h('i', null, x.id.startsWith('again') ? '' : projectName(x.job, 50)))),
      h(
        'div',
        { className: 'cc-links' },
        h('button', { className: 'hq-button', onclick: () => go('office', 'doing') }, 'How the team is doing'),
        h('button', { className: 'hq-button', onclick: () => go('office', 'ideas') }, `Ideas and research${proposalsIn('new').length ? `, ${proposalsIn('new').length} waiting` : ''}`)
      ),
      h('h2', null, 'Who is free'),
      h(
        'div',
        { className: 'departments' },
        ...Object.keys(DEPARTMENTS).map(d => {
          const here = people.filter(([a]) => departmentOf(a.name) === d),
            lead = leadOf(here.map(x => x[0]));
          return h(
            'section',
            null,
            h('h3', null, d),
            lead ? soft(`${callName(lead)} has done the most here`) : null,
            ...here.map(([a, x]) => h('button', { onclick: () => go('person', a.name) }, badge(a.name, x.is === 'busy'), h('span', null, h('b', null, callName(a)), h('i', { className: x.is }, `${x.text}${x.about ? `, ${x.about}` : ''}`))))
          );
        })
      ),
      h('h2', null, 'How it all connects'),
      projectMap(),
      soft('Everything on this page is worked out from what is saved. It uses no messages.')
    )
  );
}
