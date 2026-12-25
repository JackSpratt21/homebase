// Putting the team's numbers to work: the team for a project with a reason for each person, whether new
// instructions helped, my own radar as the manager, and meetings where everyone brings their numbers.
// It all comes from db.facts (data.js), so none of it sends an extra message.
'use strict';

const factsOf = kind => (db.facts || []).filter(f => f.kind === kind);
const middleNumber = list => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const listWords = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
const keySpot = (colour, text) => h('span', null, h('i', { style: `background:${colour}` }), text);

/* ----- What somebody has really done ----- */
function recordOf(role, except) {
  const jobs = factsOf('job').filter(f => f.id !== except && f.turns.some(t => t[4] === role)),
    turns = jobs.flatMap(f => f.turns.filter(t => t[4] === role)),
    tested = jobs.filter(f => f.tests.length);
  return {
    turns: turns.length,
    projects: jobs.length,
    tested: tested.length,
    clean: tested.filter(f => !f.tests[0][1]).length, // nothing broke the first time it was tried
    secs: middleNumber(turns.map(t => t[3]).filter(Boolean))
  };
}
// For the boss's plan, so the choice really uses it
function recordLine(role) {
  const r = recordOf(role);
  return r.turns ? ` So far: ${plural(r.turns, 'turn')} on ${plural(r.projects, 'project')}${r.tested ? `, and ${r.clean} of the ${r.tested} that were tested worked first time` : ''}.` : ' No turns yet.';
}

/* ----- Picking the team, before a project starts ----- */
const AREAS = {
  Planning: ['Planner', 'Systems architect'],
  Research: ['Researcher', 'Fact checker', 'Data analyst'],
  Looks: ['Designer', 'Artist'],
  Code: ['Coder'],
  Checking: ['Second coder', 'Reviewer', 'Security checker', 'Tester'],
  Writing: ['Writer']
};
const areaOf = role => Object.keys(AREAS).find(k => AREAS[k].includes(role)) || { 1: 'Research', 3: 'Checking' }[stageOf(role)] || 'Code';
function whyPicked(s) {
  if (s.temp) return `Brought in for this project only. ${s.brief}`;
  const a = memberOf(s.agent),
    r = recordOf(s.agent, 'j' + db.job.id),
    is = a ? availability(a) : { is: '' },
    out = [];
  if (!r.turns) out.push('Hasn’t done anything for you yet, so this goes by their job.');
  else {
    out.push(`${plural(r.turns, 'turn')} on ${plural(r.projects, 'project')} so far.`);
    if (r.tested) out.push(r.tested === 1 ? `The one that was tested ${r.clean ? 'worked first time' : 'had problems at first'}.` : `${r.clean} of the ${r.tested} that were tested worked first time.`);
    if (r.secs) out.push(`Usually takes ${minutesText(r.secs / 60)}.`);
  }
  if (is.is === 'out') out.push('Out of messages today.');
  else if (['busy', 'waits'].includes(is.is) && is.about) out.push(`On ${is.about} right now.`);
  return out.join(' ');
}
// Swaps who does one turn. Their AI comes with them
function swapPerson(s, role) {
  const a = memberOf(role),
    was = nameOfRole(s.agent);
  if (!a) return;
  s.agent = a.name;
  s.ai = aiFor(a);
  logJob(db.job, `You swapped ${was} for ${callName(a)}`);
  save();
  draw(true);
  say(`${callName(a)} is on it instead of ${was}.`);
}
function swapBox(s) {
  const same = db.job.steps.filter(x => x !== s && !x.kind && x.round === s.round).map(x => x.agent),
    free = db.agents.filter(a => a.name !== s.agent && a.name !== 'Tester' && !same.includes(a.name)),
    near = free.filter(a => areaOf(a.name) === areaOf(s.agent)),
    all = [...near, ...free.filter(a => !near.includes(a))];
  return h(
    'select',
    { 'aria-label': `Swap ${nameOfRole(s.agent)} for somebody else`, onchange: e => swapPerson(s, e.target.value) },
    h('option', { value: '' }, 'Swap for'),
    ...all.map(a => {
      const n = recordOf(a.name, 'j' + db.job.id).turns;
      return h('option', { value: a.name }, `${callName(a)}, ${a.name} (${n ? plural(n, 'turn') : 'new'})`);
    })
  );
}
// Turns in each area: this plan, and what a project usually has
function shapeOfPlan(turns) {
  const names = Object.keys(AREAS),
    past = factsOf('job').filter(f => f.state === 'done' && f.id !== 'j' + db.job.id && f.turns.some(t => t[4] && t[4] !== 'Boss')),
    count = roles => names.map(k => roles.filter(r => areaOf(r) === k).length),
    now = count(turns.map(s => s.agent)),
    each = past.map(f => count(f.turns.map(t => t[4]).filter(r => r && r !== 'Boss'))),
    usual = past.length ? names.map((_, i) => each.reduce((n, x) => n + x[i], 0) / past.length) : null,
    most = Math.max(2, ...now, ...(usual || [])),
    missing = names.filter((k, i) => !now[i] && usual && usual[i] >= 0.5),
    extra = names.filter((k, i) => now[i] && usual && now[i] >= usual[i] + 1);
  return { names, now, usual, most, past: past.length, missing, extra };
}
function drawChoosing(view) {
  keepFacts();
  const job = db.job,
    turns = job.steps.filter(s => !s.kind),
    boss = callName(db.boss),
    s = shapeOfPlan(turns),
    plot = h('div', { className: 'radar-plot' }),
    left = db.agents.filter(a => a.name !== 'Tester' && !turns.some(t => t.agent === a.name)),
    change = h('textarea', { rows: 3, placeholder: 'What should be different?', 'aria-label': 'What to change in the plan' }),
    start = () => h('button', { className: 'solid', onclick: approvePlan }, 'Start with this team');
  const says = [
    s.missing.length ? `Nobody is down for ${listWords(s.missing).toLowerCase()}, and your projects usually have some.` : '',
    s.extra.length ? `More ${listWords(s.extra).toLowerCase()} than usual.` : '',
    s.usual ? '' : 'There’s no finished project to compare it with yet.',
    s.usual && !s.missing.length && !s.extra.length ? 'About the same shape as your other projects.' : ''
  ];
  const page = h(
    'div',
    { className: 'page hq-page dc choosing' },
    officeTop('projects'),
    h(
      'button',
      {
        className: 'quiet',
        onclick: () => {
          parkJob();
          draw();
        }
      },
      '‹ All projects'
    ),
    h('h1', null, 'Picking the team'),
    soft(`For “${short(job.goal, 240)}”. ${boss}’s choice, with what each one has really done.`),
    h(
      'div',
      { className: 'choice' },
      h(
        'div',
        { className: 'choice-rows' },
        ...turns.map(t => {
          const a = memberOf(t.agent);
          return h('div', null, h('div', null, h('b', null, a ? callName(a) : t.agent), h('i', null, a ? `${t.agent}, ${t.ai}` : t.ai)), h('div', null, h('p', null, firstUpper(t.task)), soft(whyPicked(t))), t.temp ? h('span') : swapBox(t));
        }),
        left.length ? soft(`Not on it: ${listWords(left.map(callName))}. Every turn is a message, so ${boss} leaves out anyone who isn’t needed.`) : null
      ),
      h(
        'aside',
        null,
        h('div', { className: 'dc-key' }, keySpot(DATA_BLUE, 'Turns in this plan'), s.usual ? keySpot(STAT_GREY, `Usual, from ${plural(s.past, 'project')}`) : null),
        plot,
        h('p', null, says.filter(Boolean).join(' ')),
        start()
      )
    ),
    ...(briefLines(job).length ? [h('h2', null, 'The plan'), ...briefLines(job)] : []),
    soft(`That is ${plural(turns.length + 1, 'more message')}, counting ${boss} at the end.${job.type === 'answer' ? '' : ` Pixel's test is free. If something breaks, the team fixes it by itself, which is up to ${FIXES} more.`}${turns.some(canLook) ? ' Looking for web pages is one small extra each time.' : ''}`),
    ...standInTick(job, turns),
    h('div', { className: 'row' }, start()),
    change,
    h('button', { className: 'quiet', onclick: () => (change.value.trim() ? changePlan(change.value.trim()) : say('Type what to change first.')) }, 'Change the plan'),
    projectTools()
  );
  view.append(page);
  fitCharts(page, [[plot, (el, w) => (el.innerHTML = radarOf(s.names, [...(s.usual ? [[s.usual.map(n => n / s.most), STAT_GREY]] : []), [s.now.map(n => n / s.most), DATA_BLUE]], w))]]);
}

/* ----- Did the new instructions help? ----- */
const TURNS_SEEN = 10; // on each side of the change
const TURNS_ENOUGH = 3;
const turnTime = t => t[7] || +fromKey(t[0]) + 43200000; // older ones only have a day
function sidesOf(p) {
  const all = briefHistory(p.role), // newest first
    i = all.findIndex(x => x.id === p.id),
    next = i > 0 ? all[i - 1].at : Infinity,
    last = all[i + 1] ? all[i + 1].at : 0,
    jobs = factsOf('job')
      .map(f => ({ f, turns: f.turns.filter(t => t[4] === p.role) }))
      .filter(x => x.turns.length),
    turns = jobs.flatMap(x => x.turns).sort((a, b) => turnTime(a) - turnTime(b)),
    side = (from, to) => {
      const inside = x => x >= from && x < to,
        mine = turns.filter(t => inside(turnTime(t))).slice(-TURNS_SEEN),
        tested = jobs.filter(x => x.f.tests.length && inside(turnTime(x.turns[0]))).map(x => x.f.tests[0][1]),
        per = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
      return {
        turns: mine.length,
        words: Math.round(per(mine.map(t => t[5]).filter(Boolean))),
        secs: middleNumber(mine.map(t => t[3]).filter(Boolean)),
        fixes: per(mine.map(t => (t[6] ? 1 : 0))),
        tested: tested.length,
        clean: tested.filter(n => !n).length,
        broke: per(tested)
      };
    };
  return { before: side(last, p.at), after: side(p.at, next), newest: i === 0 };
}
function whatChanged(b, a) {
  const more = (x, y) => (y > x * 1.15 ? 1 : y < x * 0.85 ? -1 : 0),
    out = [];
  if (b.words && a.words && more(b.words, a.words)) out.push(more(b.words, a.words) > 0 ? 'longer answers' : 'shorter answers');
  if (b.secs && a.secs && more(b.secs, a.secs)) out.push(more(b.secs, a.secs) > 0 ? 'slower' : 'quicker');
  if (b.tested >= TURNS_ENOUGH && a.tested >= TURNS_ENOUGH) {
    const x = more(b.clean / b.tested, a.clean / a.tested);
    if (x) out.push(x > 0 ? 'more projects working first time' : 'fewer projects working first time');
  }
  return out.length ? `${firstUpper(listWords(out))}.` : 'Nothing really changed.';
}
function drawChange(view, id) {
  const p = inList('proposals', id),
    who = p && memberOf(p.role);
  if (!who || p.was === undefined) return goData('');
  const { before: b, after: a, newest } = sidesOf(p),
    name = callName(who),
    now = who.brief === p.brief && newest,
    enough = b.turns >= TURNS_ENOUGH && a.turns >= TURNS_ENOUGH,
    share = x => (x.tested ? x.clean / x.tested : 0),
    points = [
      ['Turns', x => x.turns],
      ['Words a turn', x => x.words],
      ['Time a turn', x => x.secs],
      ['Worked first time', share],
      ['Problems found', x => x.broke],
      ['Fixing turns', x => x.fixes]
    ],
    fill = x => points.map(([, get]) => get(x) / (Math.max(get(a), get(b)) || 1)),
    plot = h('div', { className: 'radar-plot' }),
    row = (what, get) => h('tr', null, h('td', null, what), h('td', null, get(b)), h('td', null, get(a)));
  const page = h(
    'div',
    { className: 'page hq-page dc' },
    officeTop('data'),
    h('button', { className: 'quiet', onclick: () => goData('') }, '‹ All charts'),
    h('h1', null, 'Did the new instructions help?'),
    soft(`${name}’s instructions changed on ${shortDate(dayOfTime(p.at))}. ${p.why || ''}`),
    h(
      'div',
      { className: 'choice' },
      h('div', null, a.turns || b.turns ? plot : soft(`${name} hasn’t done a turn yet.`)),
      h(
        'aside',
        null,
        h('div', { className: 'dc-key' }, keySpot(STAT_GREY, `${plural(b.turns, 'turn')} before`), keySpot(DATA_BLUE, `${plural(a.turns, 'turn')} after`)),
        h(
          'div',
          { className: 'stat-table' },
          h(
            'table',
            null,
            h('tr', null, h('th', null, ''), h('th', null, 'Before'), h('th', null, 'After')),
            row('Worked first time', x => (x.tested ? `${x.clean} of ${x.tested}` : '–')),
            row('Words a turn', x => (x.words ? statText(x.words) : '–')),
            row('Usual turn', x => (x.secs ? minutesText(x.secs / 60) : '–')),
            row('Problems a test', x => (x.tested ? statText(x.broke) : '–'))
          )
        ),
        h('p', null, enough ? whatChanged(b, a) : `Too soon to say. It needs ${TURNS_ENOUGH} turns on each side, and there are ${b.turns} before and ${a.turns} after.`),
        enough ? soft(`Others work on the same projects, so this is a hint and not proof that ${name}’s instructions did it.`) : null,
        now
          ? h(
              'div',
              { className: 'row' },
              p.kept
                ? null
                : h(
                    'button',
                    {
                      className: 'solid',
                      onclick: () => {
                        inList('proposals', id).kept = true;
                        save();
                        draw(true);
                        say(`Kept. ${name} carries on like this.`);
                      }
                    },
                    'Keep it'
                  ),
              h('button', { className: 'hq-button', onclick: () => putBack(inList('proposals', id)) }, 'Put the old one back')
            )
          : soft('These aren’t the instructions in use now.')
      )
    ),
    h('details', { className: 'both-briefs' }, h('summary', null, 'Read both'), h('p', null, h('b', null, 'Before. '), p.was), h('p', null, h('b', null, 'After. '), p.brief))
  );
  view.append(page);
  fitCharts(page, [[plot, (el, w) => (el.innerHTML = radarOf(points.map(x => x[0]), [[fill(b), STAT_GREY], [fill(a), DATA_BLUE]], w))]]);
}
// The way in, on the wall of charts and on How the team is doing
function changesRow() {
  const all = [db.boss, ...db.agents].flatMap(a => briefHistory(a.name)).sort((a, b) => b.at - a.at).slice(0, 6);
  if (!all.length) return null;
  return h(
    'div',
    { className: 'change-rows' },
    h('h2', null, 'Did the new instructions help?'),
    ...all.map(p => {
      const { before: b, after: a } = sidesOf(p);
      return h('button', { onclick: () => goData('change/' + p.id) }, h('b', null, nameOfRole(p.role)), h('span', null, shortDate(dayOfTime(p.at))), h('i', null, b.turns >= TURNS_ENOUGH && a.turns >= TURNS_ENOUGH ? whatChanged(b, a) : `Too soon, ${plural(a.turns, 'turn')} since`));
    })
  );
}

/* ----- Me, the manager ----- */
const MY_STATS = [
  ['started', 'Projects started'],
  ['plans', 'Plans agreed'],
  ['asks', 'Changes asked'],
  ['ideas', 'Ideas picked'],
  ['talks', 'Meetings and calls'],
  ['votes', 'Votes started'],
  ['team', 'Team changes'],
  ['hand', 'Copied by hand']
];
const MY_RIM = 5; // so one of something doesn't fill the whole circle
function myStats(from, to) {
  const n = { started: 0, plans: 0, asks: 0, ideas: 0, talks: 0, votes: 0, team: 0, hand: 0, waits: [], by: {} },
    inside = k => k >= from && k <= to;
  for (const f of db.facts || []) {
    if (f.kind === 'job') {
      if (inside(f.day)) n.started++;
      for (const t of f.turns)
        if (t[2] === 2 && inside(t[0])) {
          n.hand++;
          n.by[t[1]] = (n.by[t[1]] || 0) + 1;
        }
      for (const [at, asked, secs] of f.mine || [])
        if (inside(dayOfTime(at))) {
          n[asked ? 'asks' : 'plans']++;
          if (secs) n.waits.push(secs);
        }
    } else if (!inside(f.day)) continue;
    else if (['meeting', 'debrief', 'call'].includes(f.kind)) n.talks++;
    else if (f.kind === 'vote') n.votes++;
    else if (f.kind === 'pick') n[f.team ? 'team' : 'ideas']++;
  }
  return n;
}
function drawMe(view) {
  const d = statDays(),
    now = myStats(d.from, d.to),
    first = (db.facts || []).filter(f => f.kind !== 'sent').map(f => f.day).sort()[0] || '',
    old = first && first <= d.oldTo ? myStats(d.oldFrom, d.oldTo) : null,
    rim = MY_STATS.map(([k]) => Math.max(MY_RIM, now[k], old ? old[k] : 0)),
    fill = x => MY_STATS.map(([k], i) => x[k] / rim[i]),
    steps = statSpan === 7 ? 7 : 4,
    each = statSpan / steps,
    run = (from, key) => Array.from({ length: steps }, (_, i) => myStats(shiftDay(from, i * each), shiftDay(from, i * each + each - 1))[key]),
    hour = x => (x.waits.length ? minutesText(middleNumber(x.waits) / 60) : '–'),
    row = (what, get) => h('tr', null, h('td', null, what), old ? h('td', null, get(old)) : null, h('td', null, get(now))),
    plot = h('div', { className: 'radar-plot' }),
    paint = [[plot, (el, w) => (el.innerHTML = radarOf(MY_STATS.map(x => x[1]), [...(old ? [[fill(old), STAT_GREY]] : []), [fill(now), DATA_BLUE]], w))]],
    lines = [['hand', 'Turns you copied by hand'], ['started', 'Projects started']].map(([k, name]) => {
      const el = h('div');
      paint.push([el, (b, w) => (b.innerHTML = linesSvg([...(old ? [[run(d.oldFrom, k), STAT_GREY, true]] : []), [run(d.from, k), DATA_BLUE]], w, 108, [shortDate(d.from), 'Today']))]);
      return [h('h3', null, `${name}, each ${statSpan === 7 ? 'day' : 'week'}`), el];
    }),
    up = old ? MY_STATS.filter(([k]) => now[k] > old[k]).map(x => x[1].toLowerCase()) : [],
    down = old ? MY_STATS.filter(([k]) => now[k] < old[k]).map(x => x[1].toLowerCase()) : [],
    worst = Object.entries(now.by).sort((a, b) => b[1] - a[1])[0],
    any = MY_STATS.some(([k]) => now[k] || (old && old[k]));
  const says = [
    up.length ? `More ${listWords(up)}.` : '',
    down.length ? `Fewer ${listWords(down)}.` : '',
    worst ? `You copied ${plural(now.hand, 'turn')} across by hand, ${worst[1] === now.hand ? 'all' : worst[1]} of them for ${worst[0]}.` : ''
  ].filter(Boolean);
  const page = h(
    'div',
    { className: 'page hq-page dc' },
    officeTop('data'),
    h(
      'div',
      { className: 'dc-one' },
      peopleNav('You'),
      h(
        'section',
        null,
        h('div', { className: 'dc-head' }, h('h1', null, 'You'), statSpans()),
        soft(`The manager’s own numbers, now and ${spanWords()[2]}.`),
        any
          ? h(
              'div',
              { className: 'radar mine' },
              h('div', null, h('div', { className: 'dc-key' }, keySpot(DATA_BLUE, firstUpper(spanWords()[0])), old ? keySpot(STAT_GREY, firstUpper(spanWords()[1])) : null), plot, soft(`The rim is the most you did in either, or ${MY_RIM} if that’s more.`)),
              h(
                'div',
                { className: 'radar-lines' },
                h(
                  'div',
                  { className: 'stat-table' },
                  h('table', null, h('tr', null, h('th', null, ''), old ? h('th', null, 'Before') : null, h('th', null, 'Now')), ...MY_STATS.map(([k, name]) => row(name, x => statText(x[k]))), row('Time to answer', hour))
                ),
                ...lines.flat()
              )
            )
          : soft(`Nothing in ${spanWords()[0]} yet.`),
        any && !old ? soft(`There’s nothing to compare with yet. The grey shape shows up on ${shortDate(shiftDay(first, statSpan))}.`) : null,
        says.length ? h('p', null, says.join(' ')) : null,
        any ? soft('How fast you answer is only known for plans, from the moment the plan is ready until you say yes or ask for a change.') : null
      )
    )
  );
  view.append(page);
  fitCharts(page, paint);
}

/* ----- A meeting where everyone brings their numbers ----- */
const problemsLately = () => [...new Set(allJobs().flatMap(j => (j.tests || []).flatMap(t => t.problems.map(p => [t.at || 0, p]))).sort((a, b) => b[0] - a[0]).map(x => short(x[1], 100)))].slice(0, 6);
function numbersOf(role) {
  const s = statsFor(role, ''),
    had = STATS.filter(([k]) => s.mine[k] || (s.other && s.other[k])).map(x => `${statName(role, x)[1]}: ${statText(s.mine[x[0]])}${s.other ? ` (${statText(s.other[x[0]])} before)` : ''}`),
    r = recordOf(role);
  return `${had.length ? `In ${spanWords()[0]}: ${had.join('; ')}.` : `Nothing in ${spanWords()[0]}.`}${r.tested ? ` ${r.clean} of ${plural(r.tested, 'tested project')} worked first time.` : ''}`;
}
// What one person is given for the meeting
function numbersGiven(agent, m) {
  const broke = problemsLately(),
    all = agent === db.boss ? m.people.map(n => `${nameOfRole(n)}: ${numbersOf(n)}`).join('\n') : numbersOf(agent.name);
  return `${all}${broke.length ? `\nProblems the last tests found: ${broke.join('; ')}.` : ''}`;
}
function numbersAsk(agent, m) {
  if (!m.numbers) return '';
  const boss = agent === db.boss;
  return `\n\nThis is a meeting where everyone brings their numbers. These are ${boss ? 'the team’s' : 'yours'}, counted by the app from real work:\n${numbersGiven(agent, m)}\n${boss ? 'Say which number settles it, if one does.' : 'Back your opinion with one of them and say what it counts.'} If none of them fits the question, say so. Never make a number up, and remember that small counts prove little.`;
}
// Their shape beside what they said. The page draws several at once, so they're kept for a minute
let smallRadars = { at: '', all: {} };
function smallRadar(role) {
  const at = `${statSpan} ${(db.facts || []).length} ${Math.floor(Date.now() / 60000)}`;
  if (smallRadars.at !== at) smallRadars = { at, all: {} };
  if (!smallRadars.all[role]) {
    const s = statsFor(role, '');
    smallRadars.all[role] = radarOf(STATS.map(() => ''), [[STATS.map(([k]) => s.mine[k] / s.rim[k]), DATA_BLUE]], 0);
  }
  return h('button', { className: 'small-radar dc', 'aria-label': `Open ${nameOfRole(role)}’s numbers`, innerHTML: smallRadars.all[role], onclick: () => ((statAgainst = ''), goData('who/' + role)) });
}
