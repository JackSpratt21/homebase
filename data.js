// The data centre: a wall of charts about the AI team, and a big version of each one.
// Meetings, votes and old projects are cleared out after a while, so what the charts need from each one is
// kept as a small fact in db.facts. A fact has numbers and dates in it, never what anybody wrote.
// brains.js adds the messages, because those weren't saved anywhere.
'use strict';

const DATA_BLUE = '#7f9fb8',
  DATA_AMBER = '#e2a65e',
  DATA_PURPLE = '#ab93b8',
  DATA_GREEN = '#93ad7c';
const DATA_RANGES = [
  ['7', 'A week', 'in the last 7 days'],
  ['28', '4 weeks', 'in the last 4 weeks'],
  ['84', '12 weeks', 'in the last 12 weeks'],
  ['all', 'All', 'since the start']
];
let dataRange = '28';

/* ----- Keeping the facts ----- */
const dayOfTime = at => dayKey(new Date(at));
// When a turn was finished. Older turns don't have a time of their own, so it's looked up in the project's log
function turnDay(j, s) {
  if (s.at) return dayOfTime(s.at);
  const line = s.kind === 'plan' ? `${s.agent} made the plan` : `${s.agent} finished: ${s.task || s.ask || 'putting it together'}`,
    x = (j.log || []).find(l => l.text === line);
  return x ? dayOfTime(x.at) : j.day;
}
// Old rows stay when the project no longer has them
function keepRows(old, now) {
  const all = new Map([...(old || []), ...now].map(r => [r[0], r]));
  return [...all.values()].sort((a, b) => a[0] - b[0]);
}
function jobFact(j, old) {
  const over = isOver(j);
  return {
    id: 'j' + j.id,
    kind: 'job',
    day: j.day,
    end: over ? dayOfTime(lastMoved(j) || fromKey(j.day)) : '',
    state: j.stage === 'dropped' ? 'dropped' : over ? 'done' : 'open',
    // [day, which AI wrote it, how, seconds, who on the team, words, 1 if it was a fix, when].
    // How: 0 the AI it was meant for, 1 a stand-in, 2 copied over by hand
    turns: j.steps
      .filter(s => s.out && !s.outside)
      .map(s => [turnDay(j, s), (s.by || s.ai).split(', for ')[0], !s.by ? 2 : s.by.includes(', for ') ? 1 : 0, Math.round((s.took || 0) / 1000), s.temp ? '' : s.kind ? 'Boss' : s.agent, countWords(s.out), s.fix ? 1 : 0, s.at || 0]),
    // What I did: [when, 0 said yes to a plan or 1 asked for a change, seconds the plan waited for it]
    mine: keepRows(old && old.mine, myAnswers(j)),
    tests: keepRows(old && old.tests, (j.tests || []).filter(t => t.at).map(t => [t.at, t.problems.length])),
    fixes: keepRows(old && old.fixes, (j.log || []).filter(l => l.text.startsWith('Tester sent it back')).map(l => [l.at]))
  };
}
function myAnswers(j) {
  const plan = j.steps[0] && j.steps[0].kind === 'plan' && j.steps[0].at;
  return (j.log || [])
    .map(l => {
      const yes = l.text === 'You said yes to the plan',
        other = l.text.startsWith('You asked for a different plan: ');
      if (!yes && !other && !l.text.startsWith('You asked for a change: ')) return null;
      // The plan was made again after I asked for a different one, so only a yes can be timed from the step.
      // For the others it's the line in the log
      const made = (j.log || []).filter(x => x.at <= l.at && x.text === 'Boss made the plan').pop(),
        since = made ? made.at : yes ? plan : 0;
      return [l.at, yes ? 0 : 1, (yes || other) && since && since <= l.at ? Math.round((l.at - since) / 1000) : 0];
    })
    .filter(Boolean);
}
const countWords = text => (String(text).match(/\S+/g) || []).length;
function meetingFact(m, old) {
  // Who spoke: { role: [times, how many of those were second opinions] }
  const who = {};
  for (const t of m.turns) {
    if (t.me || t.ideas || !t.name) continue;
    const n = (who[t.name] = who[t.name] || [0, 0]);
    n[0]++;
    if (t.second) n[1]++;
  }
  return {
    id: 'm' + idOf(m),
    kind: m.kind === 'debrief' ? 'debrief' : m.call ? 'call' : 'meeting',
    day: m.day,
    drew: Math.max((old && old.drew) || 0, m.turns.flatMap(t => t.ideas || []).length),
    who
  };
}
// Safe to run any time: the same thing always makes the same fact, on every device
function keepFacts() {
  const had = new Map((db.facts || []).map(f => [f.id, f])),
    bare = f => JSON.stringify({ ...f, mod: 0 });
  let changed = false;
  const keep = f => {
    const old = had.get(f.id);
    if (!f.day || (old && bare(old) === bare({ ...f, mod: 0 }))) return;
    had.set(f.id, old ? { ...f, mod: old.mod } : f);
    changed = true;
  };
  for (const j of allJobs()) if (j.id && j.steps) keep(jobFact(j, had.get('j' + j.id)));
  for (const m of everyMeeting()) if (worthKeeping(m)) keep(meetingFact(m, had.get('m' + idOf(m))));
  // Only a short memory is left of older ones, and it doesn't say if it was a call
  for (const x of db.memory || []) if (!had.has('m' + x.id)) keep({ id: 'm' + x.id, kind: x.debrief ? 'debrief' : 'meeting', day: x.day, drew: 0 });
  for (const v of db.votes || []) if (v.id && Object.keys(v.answers || {}).length) keep({ id: 'v' + v.id, kind: 'vote', day: v.day, got: v.counted ? countUp(v).count : {} });
  for (const r of (db.bets && db.bets.rounds) || []) if (r.done) keep({ id: 'b' + r.week, kind: 'bet', day: r.done, score: Object.fromEntries(r.people.map(p => [p.name, scoreOf(r, p)])) });
  for (const p of db.proposals || []) if (p.state === 'yes' && p.at) keep({ id: 'p' + p.id, kind: 'pick', day: dayOfTime(p.at), team: ['brief', 'recruit', 'promote'].includes(p.kind) ? 1 : 0 });
  // One fact a day for everyone's own projects: { its id: [who, words, problems found, how many are left, messages] }.
  // It stays when the project is deleted, like the rest
  const made = {};
  for (const p of db.own || []) (made[p.day] = made[p.day] || {})[p.id] = [p.role, p.words, p.broke.length, p.problems.length, p.messages];
  for (const day in made) keep({ id: 'o' + day, kind: 'own', day, made: { ...((had.get('o' + day) || {}).made || {}), ...made[day] } });
  if (!changed) return;
  db.facts = [...had.values()].sort((a, b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id)).slice(0, FACTS_KEPT);
  save();
}
setTimeout(keepFacts, 8000);

/* ----- The dates along the bottom ----- */
function shiftDay(k, n) {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
const mondayBefore = k => shiftDay(k, -((fromKey(k).getDay() + 6) % 7));
// The bars of a chart, oldest first: which days each covers and what it's called
function dataSpans(range, first) {
  const today = dayKey(),
    out = [];
  if (range === '7' || range === '28')
    for (let i = +range - 1; i >= 0; i--) {
      const k = shiftDay(today, -i);
      out.push({ from: k, to: k, label: shortDate(k), long: `${DAYS[fromKey(k).getDay()]} ${shortDate(k)}` });
    }
  else {
    const weeks = range === '84' ? 12 : Math.max(4, Math.round((fromKey(mondayBefore(today)) - fromKey(mondayBefore(first))) / 604800000) + 1);
    if (weeks <= 26)
      for (let i = weeks - 1; i >= 0; i--) {
        const k = shiftDay(mondayBefore(today), -7 * i);
        out.push({ from: k, to: shiftDay(k, 6), label: shortDate(k), long: `${shortDate(k)} to ${shortDate(shiftDay(k, 6))}` });
      }
    else
      for (let d = new Date(fromKey(first).getFullYear(), fromKey(first).getMonth(), 1); dayKey(d) <= today; d.setMonth(d.getMonth() + 1)) {
        const month = MONTHS[d.getMonth()];
        out.push({ from: dayKey(d), to: dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)), label: month.slice(0, 3), long: `${month} ${d.getFullYear()}` });
      }
  }
  return out;
}

/* ----- What there is to chart ----- */
const minutesText = m => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${m && m < 1 ? 'under 1' : Math.round(m)} min`);
// Bars over time: rows are [day, which part, how many]. Lists: list(inside) gives [name, number]
function dataMeasures() {
  const facts = db.facts || [],
    of = (...kinds) => facts.filter(f => kinds.includes(f.kind)),
    jobs = of('job'),
    turns = jobs.flatMap(f => f.turns),
    own = of('own').flatMap(f => Object.values(f.made).map(x => ({ day: f.day, role: x[0], broke: x[2], left: x[3] }))),
    sent = of('sent').flatMap(f => Object.entries(f.ai).map(([ai, n]) => ({ day: f.day, ai, ok: n[0], no: n[1] }))),
    count = (rows, name) => {
      const n = {};
      for (const r of rows) n[name(r)] = (n[name(r)] || 0) + 1;
      return Object.entries(n).sort((a, b) => b[1] - a[1]);
    },
    since = sent.length ? sent.map(x => x.day).sort()[0] : '';
  return [
    { key: 'turns', name: 'Turns finished', word: 'turn', parts: [['Turns', DATA_BLUE]], rows: turns.map(t => [t[0], 0, 1]), empty: 'Give the team a project' },
    {
      key: 'messages',
      name: 'Messages to AIs',
      word: 'message',
      parts: [['Answered', DATA_BLUE], ['Turned away', DATA_AMBER]],
      rows: sent.flatMap(x => [[x.day, 0, x.ok], [x.day, 1, x.no]]).filter(r => r[2]),
      note: `Counted since ${since ? shortDate(since) : 'today'}${OWN_APP ? '' : ', with the ones Homebase sends for itself, like Hey Homebase'}. An AI turns one away when it's busy or the free messages have run out, and then another model gets asked.`,
      more: inside => ['By AI', count2(sent.filter(x => inside(x.day)), x => x.ai, x => x.ok + x.no)],
      empty: 'Counting starts now'
    },
    { key: 'ais', name: 'Which AI did the work', word: 'turn', colour: DATA_BLUE, list: inside => count(turns.filter(t => inside(t[0])), t => t[1]), empty: 'Give the team a project' },
    {
      key: 'how',
      name: 'How each turn was done',
      word: 'turn',
      colour: DATA_BLUE,
      list: inside => {
        const n = [0, 0, 0];
        for (const t of turns) if (inside(t[0])) n[t[2]]++;
        return n.some(Boolean) ? [['The AI you picked', n[0]], ['A stand-in', n[1]], ['Copied by hand', n[2]]] : [];
      },
      note: 'A stand-in is another AI doing the turn because the one you picked was busy or can’t answer by itself.',
      empty: 'Give the team a project'
    },
    { key: 'time', name: 'Time spent working', word: 'minute', text: minutesText, parts: [['Minutes', DATA_BLUE]], rows: turns.filter(t => t[3]).map(t => [t[0], 0, t[3] / 60]), note: 'How long the AIs took to write their turns. Turns copied by hand aren’t timed.', empty: 'Give the team a project' },
    {
      key: 'projects',
      name: 'Projects',
      word: 'project',
      parts: [['Started', DATA_PURPLE], ['Finished', DATA_GREEN]],
      side: true,
      rows: jobs.flatMap(f => [[f.day, 0, 1], ...(f.state === 'done' ? [[f.end, 1, 1]] : [])]),
      more: () => ['Right now, of every project', [['Finished', jobs.filter(f => f.state === 'done').length], ['Still open', jobs.filter(f => f.state === 'open').length], ['Abandoned', jobs.filter(f => f.state === 'dropped').length]]],
      empty: 'Give the team a project'
    },
    {
      key: 'own',
      name: 'Projects of their own',
      word: 'project',
      parts: [['Worked first time', DATA_GREEN], ['Broke, then fixed', DATA_AMBER], ['Still has a problem', DATA_PURPLE]],
      rows: own.map(x => [x.day, x.left ? 2 : x.broke ? 1 : 0, 1]),
      more: inside => ['By person', count(own.filter(x => inside(x.day)), x => whoNow(x.role))],
      note: 'Made by themselves, while Homebase was open and nobody was using it.',
      empty: 'They make these while nobody is using Homebase'
    },
    { key: 'tests', name: 'Pixel’s tests', word: 'test', parts: [['Nothing broke', DATA_GREEN], ['Found problems', DATA_AMBER]], rows: jobs.flatMap(f => f.tests.map(t => [dayOfTime(t[0]), t[1] ? 1 : 0, 1])), empty: 'Pixel tests a page when the team finishes one' },
    { key: 'fixes', name: 'Sent back to be fixed', word: 'time', parts: [['Times', DATA_AMBER]], rows: jobs.flatMap(f => f.fixes.map(x => [dayOfTime(x[0]), 0, 1])), empty: 'Nothing has been sent back' },
    {
      key: 'talks',
      name: 'Meetings, calls and votes',
      word: 'time',
      parts: [['Meetings', DATA_BLUE], ['Calls', DATA_AMBER], ['Votes', DATA_PURPLE]],
      rows: of('meeting', 'debrief', 'call', 'vote').map(f => [f.day, f.kind === 'call' ? 1 : f.kind === 'vote' ? 2 : 0, 1]),
      note: 'Weekly debriefs count as meetings.',
      empty: 'Start a meeting, a call or a vote'
    },
    { key: 'drawings', name: 'Ideas Iris drew', word: 'idea', parts: [['Ideas', DATA_PURPLE]], rows: of('meeting', 'debrief', 'call').filter(f => f.drew).map(f => [f.day, 0, f.drew]), empty: 'Iris draws the ideas from a meeting' },
    {
      key: 'bets',
      name: 'Points won on the bets',
      word: 'point',
      colour: DATA_GREEN,
      below: DATA_AMBER,
      list: inside => count2(of('bet').filter(f => inside(f.day)).flatMap(f => Object.entries(f.score)), x => whoNow(x[0]), x => x[1]),
      empty: 'They bet by themselves, and the real results settle it'
    }
  ];
}
function count2(rows, name, n) {
  const all = {};
  for (const r of rows) all[name(r)] = (all[name(r)] || 0) + n(r);
  return Object.entries(all).sort((a, b) => b[1] - a[1]);
}
const amount = (m, n) => (m.text ? m.text(n) : plural(n, m.word));
// Everything about one measure for the dates being looked at
function measureNow(m, spans) {
  const from = spans[0].from,
    to = spans[spans.length - 1].to,
    inside = k => k >= from && k <= to;
  if (m.list) {
    const list = m.list(inside);
    return { list, total: list.reduce((n, x) => n + x[1], 0), any: list.length > 0, ever: m.list(() => true).length > 0 };
  }
  const rows = m.rows.filter(r => inside(r[0])),
    bars = spans.map(s => {
      const n = m.parts.map(() => 0);
      for (const r of rows) if (r[0] >= s.from && r[0] <= s.to) n[r[1]] += r[2];
      return n;
    }),
    sums = m.parts.map((_, i) => bars.reduce((n, b) => n + b[i], 0));
  return { bars, sums, total: sums.reduce((a, b) => a + b, 0), any: rows.length > 0, ever: m.rows.length > 0 };
}

/* ----- Drawing ----- */
// Round numbers up the side, always whole ones
function dataTicks(most, want) {
  const rough = Math.max(1, most / want),
    ten = 10 ** Math.floor(Math.log10(rough)),
    step = [1, 2, 5, 10].map(x => x * ten).find(x => x >= rough),
    out = [];
  for (let k = 0; k < most + step; k += step) out.push(k);
  return out;
}
function dataBars(m, now, spans, W, H, big) {
  const side = m.side,
    most = Math.max(1, ...now.bars.map(b => (side ? Math.max(...b) : b.reduce((x, y) => x + y, 0)))),
    ticks = dataTicks(most, big ? 5 : 2),
    top = ticks[ticks.length - 1],
    L = 12 + String(top).length * 9,
    T = 10,
    B = 26,
    R = 4,
    band = (W - L - R) / spans.length,
    y = v => T + (1 - v / top) * (H - T - B),
    wide = Math.min(big ? 40 : 24, Math.max(2, band * (side ? 0.88 : 0.68))),
    // As many dates as fit, always with the newest one
    every = Math.ceil(spans.length / Math.max(2, Math.floor((W - L - R) / (big ? 82 : 96))));
  let s = '';
  for (const k of ticks) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(k)}" y2="${y(k)}"/><text x="${L - 8}" y="${y(k) + 5}" text-anchor="end">${k}</text>`;
  const bar = (x, w, from, to, colour, cap) => {
    const a = y(to),
      b = y(from),
      r = cap ? Math.min(4, w / 2, b - a) : 0;
    return `<path fill="${colour}" d="M${x} ${b}V${a + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${b}z"/>`;
  };
  now.bars.forEach((b, i) => {
    const x = L + band * i + (band - wide) / 2;
    let up = 0;
    s += '<g>';
    b.forEach((v, p) => {
      if (!v) return;
      const w = side ? Math.max(1, (wide - 2) / b.length) : wide,
        last = side || b.slice(p + 1).every(z => !z),
        gap = !side && up ? (2 / (H - T - B)) * top : 0; // a thin gap between the parts
      s += bar(side ? x + p * (w + 2) : x, w, side ? 0 : Math.min(up + gap, up + v), side ? v : up + v, m.parts[p][1], last);
      up += v;
    });
    s += '</g>';
    if ((spans.length - 1 - i) % every === 0) {
      const end = i === spans.length - 1 && band < 50;
      s += `<text x="${end ? W - R : L + band * (i + 0.5)}" y="${H - 5}" text-anchor="${end ? 'end' : L + band * (i + 0.5) < 26 + L ? 'start' : 'middle'}">${spans[i].label}</text>`;
    }
    if (big) s += `<rect class="hit" data-i="${i}" x="${L + band * i}" y="0" width="${band}" height="${H}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}
function dataList(m, list, big) {
  const most = Math.max(1, ...list.map(x => Math.abs(x[1]))),
    minus = m.below && list.some(x => x[1] < 0),
    shown = list.slice(0, big ? 30 : 4);
  return h(
    'span',
    { className: 'dc-list' + (minus ? ' minus' : '') },
    ...shown.map(([name, n]) =>
      h('span', null, h('span', null, name), h('i', null, h('u', { hidden: !n, style: `width:${(Math.abs(n) / most) * (minus ? 50 : 100)}%;${minus ? (n < 0 ? 'right:50%;' : 'left:50%;') : ''}background:${n < 0 ? m.below : m.colour || DATA_BLUE}` })), h('b', null, m.below ? withSign(n) : String(n)))
    ),
    !big && list.length > 4 ? h('em', null, `and ${list.length - 4} more`) : null
  );
}
const dataKey = m => (m.parts && m.parts.length > 1 ? h('span', { className: 'dc-key' }, ...m.parts.map(([name, c]) => h('span', null, h('i', { style: `background:${c}` }), name))) : null);

const goData = key => go('office', key ? 'data/' + key : 'data');
function rangeButtons() {
  return h(
    'div',
    { className: 'dc-range', role: 'group', 'aria-label': 'Dates' },
    ...DATA_RANGES.map(([k, name]) =>
      h(
        'button',
        {
          className: k === dataRange ? 'on' : '',
          'aria-pressed': String(k === dataRange),
          onclick: () => {
            dataRange = k;
            draw(true);
          }
        },
        name
      )
    )
  );
}
// The number on top of a chart, and the words after it
function headline(m, now) {
  const when = DATA_RANGES.find(r => r[0] === dataRange)[2]; // the lists are short of room, so they go without
  if (m.key === 'bets') return now.list.length && now.list[0][1] > 0 ? [now.list[0][0], 'is ahead'] : ['Level', when];
  if (m.key === 'ais') return [now.list[0][0], 'did the most'];
  if (m.key === 'how') return [`${Math.round((now.list[0][1] / now.total) * 100)}%`, 'by the AI you picked'];
  if (m.key === 'projects') return [String(now.sums[1]), `finished, ${now.sums[0]} started, ${when}`];
  if (m.text) return [m.text(now.total), when];
  return [String(now.total), when];
}
let dataFit = null;
// Charts are drawn once their width is known, and again if it changes
function fitCharts(page, jobs) {
  if (dataFit) dataFit.disconnect();
  const all = () => jobs.forEach(([box, paint]) => box.clientWidth && paint(box, box.clientWidth));
  let wide = page.clientWidth;
  all();
  dataFit = window.ResizeObserver ? new ResizeObserver(() => page.clientWidth !== wide && ((wide = page.clientWidth), all())) : null;
  if (dataFit) dataFit.observe(page);
}

/* ----- The pages ----- */
function drawData(view, key) {
  wasInOffice = true;
  keepFacts();
  const first = (db.facts || []).map(f => f.day).sort()[0] || dayKey(),
    spans = dataSpans(dataRange, first),
    all = dataMeasures().map(m => ({ m, now: measureNow(m, spans) })),
    one = all.find(x => x.m.key === key),
    paint = [];
  if (key.startsWith('change/')) return drawChange(view, key.slice(7));
  if (key.startsWith('who/')) return drawPersonData(view, key.slice(4));
  if (one) return drawBigChart(view, one, all, spans);
  const live = all.filter(x => x.now.any),
    quiet = all.filter(x => !x.now.any);
  const tile = ({ m, now }) => {
    const [top, under] = headline(m, now),
      box = h('span', { className: 'dc-plot' });
    if (now.list) box.append(dataList(m, now.list));
    else paint.push([box, (el, w) => (el.innerHTML = dataBars(m, now, spans, w, 150))]);
    return h('button', { className: 'dc-tile', onclick: () => goData(m.key), 'aria-label': `${m.name}: ${top} ${under}. Open the big chart` }, h('span', { className: 'dc-name' }, m.name), h('span', { className: 'dc-top' }, h('b', null, top), ' ', under), dataKey(m), box);
  };
  const page = h(
    'div',
    { className: 'page hq-page dc' },
    officeTop('data'),
    h('div', { className: 'dc-head' }, h('h1', null, 'Data centre'), rangeButtons()),
    peopleRow(),
    changesRow(),
    live.length ? h('div', { className: 'dc-wall' }, ...live.map(tile)) : soft('Nothing to chart in these dates yet.'),
    quiet.length
      ? h('div', { className: 'dc-quiet' }, h('h2', null, live.length ? 'Nothing in these dates' : 'What will be here'), ...quiet.map(({ m, now }) => h('p', null, h('b', null, m.name), ' ', h('span', { className: 'soft' }, now.ever ? 'Pick more dates to see it' : m.empty))))
      : null
  );
  view.append(page);
  fitCharts(page, paint);
}
function drawBigChart(view, { m, now }, all, spans) {
  const paint = [],
    said = h('p', { className: 'dc-said', 'aria-live': 'polite' }),
    plot = h('div', { className: 'dc-big-plot' }),
    [top, under] = now.any ? headline(m, now) : ['0', now.ever ? 'in these dates' : m.empty],
    per = dataRange === '7' || dataRange === '28' ? 'day' : spans.length && spans[0].from === spans[0].to ? 'day' : spans[0].long.includes(' to ') ? 'week' : 'month',
    more = m.more && now.any ? m.more(k => k >= spans[0].from && k <= spans[spans.length - 1].to) : null;
  const words = i => {
    const b = now.bars[i],
      sum = b.reduce((x, y) => x + y, 0);
    if (m.parts.length < 2) return `${spans[i].long}: ${amount(m, sum)}`;
    return `${spans[i].long}: ${m.parts.map(([name], p) => `${b[p]} ${name.toLowerCase()}`).join(', ')}`;
  };
  if (now.list) plot.append(dataList(m, now.list, true));
  else {
    paint.push([plot, (el, w) => (el.innerHTML = dataBars(m, now, spans, w, innerWidth > 700 ? 340 : 240, true))]);
    const show = e => {
      const i = e.target.dataset && e.target.dataset.i;
      if (i === undefined) return;
      plot.querySelectorAll('svg g').forEach((g, n) => g.classList.toggle('dim', n !== +i));
      said.textContent = words(+i);
    };
    plot.onpointerover = plot.onclick = show;
    plot.onpointerleave = e => {
      if (e.pointerType !== 'mouse') return; // a finger leaves as soon as it lifts, so the answer stays
      plot.querySelectorAll('svg g').forEach(g => g.classList.remove('dim'));
      said.textContent = hint;
    };
  }
  const hint = now.list ? '' : now.any ? `Tap a bar to see that ${per}.` : '';
  said.textContent = hint;
  let stats = [];
  if (now.any && now.bars) {
    const sums = now.bars.map(b => (m.side ? b[b.length - 1] : b.reduce((x, y) => x + y, 0))),
      best = sums.indexOf(Math.max(...sums)),
      busy = sums.filter(Boolean).length;
    stats = [
      [m.side ? `Best ${per} for finishing` : `Most in a ${per}`, sums[best] ? amount(m, sums[best]) : 'None yet', sums[best] ? spans[best].long : ''],
      [`${per === 'day' ? 'Days' : per === 'week' ? 'Weeks' : 'Months'} with any`, `${busy} of ${sums.length}`, ''],
      ...(m.parts.length > 1 && !m.side ? m.parts.map(([name], p) => [name, String(now.sums[p]), '']) : [])
    ];
  }
  const table =
    now.any && now.bars
      ? h(
          'details',
          { className: 'dc-table' },
          h('summary', null, 'See the numbers'),
          h(
            'table',
            null,
            h('tr', null, h('th', null, firstUpper(per)), ...m.parts.map(([name]) => h('th', null, name))),
            ...spans
              .map((s, i) => [s, now.bars[i]])
              .filter(x => x[1].some(Boolean))
              .reverse()
              .map(([s, b]) => h('tr', null, h('td', null, s.long), ...b.map(n => h('td', null, m.text ? m.text(n) : String(n)))))
          )
        )
      : null;
  const page = h(
    'div',
    { className: 'page hq-page dc' },
    officeTop('data'),
    h(
      'div',
      { className: 'dc-one' },
      h(
        'nav',
        { 'aria-label': 'Charts' },
        h('button', { className: 'quiet', onclick: () => goData('') }, '‹ All charts'),
        ...all.map(x => h('button', { className: x.m === m ? 'on' : '', 'aria-current': x.m === m ? 'page' : 'false', onclick: () => goData(x.m.key) }, x.m.name))
      ),
      h(
        'section',
        null,
        h('div', { className: 'dc-head' }, h('h1', null, m.name), rangeButtons()),
        h('p', { className: 'dc-top' }, h('b', null, top), ' ', under),
        dataKey(m),
        now.any ? plot : null,
        now.list ? null : said,
        stats.length ? h('div', { className: 'dc-stats' }, ...stats.map(([a, b, c]) => h('div', null, soft(a), h('b', null, b), c ? soft(c) : null))) : null,
        more ? h('div', { className: 'dc-more' }, h('h2', null, more[0]), dataList({ colour: DATA_BLUE }, more[1], true)) : null,
        m.note ? soft(m.note) : null,
        table
      )
    )
  );
  view.append(page);
  fitCharts(page, now.any ? paint : []);
}

// "open the data centre", "team charts"
function dataCommand(l) {
  if (!/^(?:(?:open|show|go to|see)(?: me)? )?(?:the |my )?(?:(?:ai )?team(?:'s|s)? )?(?:data ?cent(?:re|er)|charts|graphs)$/.test(l)) return statsCommand(l);
  goData('');
  return '';
}
