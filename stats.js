// One person's numbers: a radar of what they did now against a month ago, or against somebody else, with
// line charts beside it. It only counts things that really happened, and all of it comes from db.facts (data.js).
'use strict';

const STAT_GREY = '#a0978a';
// The points around the radar: [key, name, what it counts]
const STATS = [
  ['turns', 'Turns', 'turns finished'],
  ['projects', 'Projects', 'projects they worked on'],
  ['words', 'Words', 'words written, counting code'],
  ['fixes', 'Fixes', 'turns spent fixing problems'],
  ['bets', 'Bet points', 'points won on the bets'],
  ['votes', 'Votes', 'votes the others gave their answers'],
  ['seconds', 'Second opinions', 'second opinions given in meetings'],
  ['meetings', 'Meetings', 'meetings and calls they spoke in'],
  ['own', 'Own projects', 'projects they made in their own time']
];
// Pixel and Iris don't take turns like the rest, so theirs count what they do instead
const statName = (role, [key, name, what]) =>
  role === 'Tester' && key === 'turns'
    ? ['Tests', 'tests run']
    : role === 'Tester' && key === 'fixes'
      ? ['Problems found', 'problems found in tests']
      : role === 'Visualiser' && key === 'turns'
        ? ['Drawings', 'ideas drawn']
        : [name, what];
// Tests and drawings aren't the same thing as turns, so they're never measured against them
const sameStat = (a, b, x) => statName(a, x)[0] === statName(b, x)[0];
let statSpan = 28, // days
  statAgainst = ''; // '' is themselves before, '*' the usual for the team, or somebody's role

/* ----- Counting ----- */
// What one person did between two days. Everything is a number, and took is a list of seconds
function statsOf(role, from, to) {
  const n = { turns: 0, projects: 0, words: 0, meetings: 0, seconds: 0, votes: 0, bets: 0, fixes: 0, own: 0, took: [] },
    inside = k => k >= from && k <= to;
  for (const f of db.facts || []) {
    if (f.kind === 'job') {
      let here = false;
      for (const t of f.turns)
        if (t[4] === role && inside(t[0])) {
          here = true;
          n.turns++;
          n.words += t[5] || 0;
          if (t[6]) n.fixes++;
          if (t[3]) n.took.push(t[3]);
        }
      if (role === 'Tester')
        for (const t of f.tests)
          if (inside(dayOfTime(t[0]))) {
            here = true;
            n.turns++;
            n.fixes += t[1];
          }
      if (here) n.projects++;
    } else if (!inside(f.day)) continue;
    else if (['meeting', 'debrief', 'call'].includes(f.kind)) {
      const w = (f.who || {})[role];
      if (w) {
        n.meetings++;
        n.seconds += w[1];
      }
      if (role === 'Visualiser') n.turns += f.drew || 0;
    } else if (f.kind === 'own') n.own += Object.values(f.made).filter(x => x[0] === role).length;
    else if (f.kind === 'vote') n.votes += (f.got || {})[role] || 0;
    else if (f.kind === 'bet') n.bets += (f.score || {})[role] || 0;
  }
  return n;
}
const statPeople = () => everyone().filter(a => a.name);
// The days being looked at, and the same number of days before them
function statDays() {
  const today = dayKey(),
    from = shiftDay(today, 1 - statSpan);
  return { from, to: today, oldFrom: shiftDay(from, -statSpan), oldTo: shiftDay(from, -1) };
}
// The first day anything is known about who did what. Facts from before this was counted don't say
function statsStart() {
  let first = '';
  const see = k => (first = !first || k < first ? k : first);
  for (const f of db.facts || [])
    if (f.kind === 'job') {
      for (const t of f.turns) if (t[4]) see(t[0]);
      for (const t of f.tests) see(dayOfTime(t[0]));
    } else if (f.who || f.got || ['bet', 'own'].includes(f.kind)) see(f.day);
  return first;
}
const spanWords = () => (statSpan === 7 ? ['the last 7 days', 'the 7 days before', 'a week ago'] : ['the last 4 weeks', 'the 4 weeks before', 'a month ago']);
function statsFor(role, against) {
  const d = statDays(),
    all = statPeople().map(a => [a.name, statsOf(a.name, d.from, d.to), statsOf(a.name, d.oldFrom, d.oldTo)]),
    mine = all.find(x => x[0] === role),
    first = statsStart(),
    // The rim is the most anybody did, now or before
    rim = Object.fromEntries(STATS.map(x => [x[0], Math.max(1, ...all.filter(y => sameStat(role, y[0], x) || y[0] === against).flatMap(y => [y[1][x[0]], y[2][x[0]]]))]));
  let other = null,
    name = '',
    note = '';
  if (against === '*') {
    const rest = all.filter(x => x[0] !== role && x[0] !== 'Tester' && x[0] !== 'Visualiser');
    other = { ...Object.fromEntries(STATS.map(([k]) => [k, rest.reduce((n, x) => n + x[1][k], 0) / Math.max(1, rest.length)])), took: [], usual: true };
    name = 'The others, on average';
  } else if (against) {
    const x = all.find(y => y[0] === against);
    other = x && x[1];
    name = whoNow(against);
    note = departmentOf(against) === departmentOf(role) ? '' : `${whoNow(role)} and ${name} do different jobs, so their shapes should look different.`;
  } else {
    name = firstUpper(spanWords()[1]);
    if (first && first <= d.oldTo) {
      other = mine[2];
      if (first > d.oldFrom) note = `Counting only goes back to ${shortDate(first)}, so ${spanWords()[1]} aren’t all there yet.`;
    } else if (first) note = `There’s nothing to compare with yet. The grey shape shows up on ${shortDate(shiftDay(first, statSpan))}, when there are more than ${statSpan === 7 ? '7 days' : '4 weeks'} of work saved.`;
  }
  return { d, mine: mine[1], other, name, note, rim, colour: against && against !== '*' ? DATA_AMBER : STAT_GREY };
}

/* ----- Drawing ----- */
const statText = n => (n >= 10000 ? `${Math.round(n / 1000)}k` : n % 1 ? n.toFixed(1) : n.toLocaleString('en-IE'));
// Any radar: the names around it, and shapes as [how far out each point is from 0 to 1, colour].
// With no width it's a small one without names
function radarOf(names, shapes, W, taps) {
  const small = !W,
    side = W < 420 ? 74 : 88,
    r = small ? 47 : Math.min(134, W / 2 - side),
    cx = small ? 50 : W / 2,
    cy = small ? 50 : r + 34,
    H = small ? 100 : cy + r + 36,
    at = (i, f) => {
      const a = (i * Math.PI * 2) / names.length - Math.PI / 2;
      return [cx + Math.cos(a) * r * f, cy + Math.sin(a) * r * f];
    };
  let out = (small ? [0.5, 1] : [0.25, 0.5, 0.75, 1]).map(f => `<circle class="web${f === 1 ? ' rim' : ''}" cx="${cx}" cy="${cy}" r="${r * f}"/>`).join('');
  names.forEach((x, i) => {
    const [a, b] = at(i, 1);
    out += `<line class="web" x1="${cx}" y1="${cy}" x2="${a}" y2="${b}"/>`;
  });
  for (const [far, c] of shapes) {
    const p = far.map((f, i) => at(i, Math.max(0, f)));
    out += `<path d="M${p.map(q => q.map(z => z.toFixed(1)).join(' ')).join('L')}Z" fill="${c}" fill-opacity=".2" stroke="${c}" stroke-width="${small ? 1.6 : 2.5}" stroke-linejoin="round"/>` + (small ? [] : p).map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4" fill="${c}"/>`).join('');
  }
  names.forEach((name, i) => {
    if (small) return;
    const [a, b] = at(i, 1),
      dx = a - cx,
      dy = b - cy,
      mid = Math.abs(dx) < 5,
      X = a + (mid ? 0 : Math.sign(dx) * 11),
      Y = b + (mid ? (dy < 0 ? -12 : 23) : Math.abs(dy) < 5 ? 5 : dy < 0 ? -3 : 14),
      words = name.includes(' ') ? [name.slice(0, name.indexOf(' ')), name.slice(name.indexOf(' ') + 1)] : [name], // two lines at most
      two = !mid && words.length > 1;
    out +=
      `<text x="${X}" y="${Y}" text-anchor="${mid ? 'middle' : dx > 0 ? 'start' : 'end'}">${two ? words.map((w, n) => `<tspan x="${X}" dy="${n ? 17 : 0}">${w}</tspan>`).join('') : words.join(' ')}</text>` +
      (taps ? `<circle class="hit" data-i="${i}" cx="${a + (mid ? 0 : Math.sign(dx) * 32)}" cy="${b + Math.sign(Math.round(dy)) * 10}" r="34"/>` : '');
  });
  return small ? `<svg viewBox="0 0 100 100" aria-hidden="true">${out}</svg>` : `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${out}</svg>`;
}
function radarSvg(role, s, W) {
  const far = x => STATS.map(([k]) => x[k] / s.rim[k]);
  return radarOf(STATS.map(x => statName(role, x)[0]), [...(s.other ? [[far(s.other), s.colour]] : []), [far(s.mine), DATA_BLUE]], W, true);
}
// Two lines, oldest on the left. Dots only, when there's nothing to join up
function linesSvg(rows, W, H, labels) {
  const ticks = dataTicks(Math.max(1, ...rows.flatMap(x => x[0])), 2),
    top = ticks[ticks.length - 1],
    L = 12 + statText(top).length * 9,
    y = v => 9 + (1 - Math.max(0, v) / top) * (H - 36),
    x = i => L + 6 + (i * (W - L - 14)) / (rows[0][0].length - 1);
  let out = ticks.map(k => `<line class="grid" x1="${L}" x2="${W}" y1="${y(k)}" y2="${y(k)}"/><text x="${L - 8}" y="${y(k) + 5}" text-anchor="end">${statText(k)}</text>`).join('');
  for (const [v, c, dash] of rows) out += `<path d="M${v.map((n, i) => `${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('L')}" fill="none" stroke="${c}" stroke-width="${dash ? 2 : 3}" stroke-linejoin="round" ${dash ? 'stroke-dasharray="5 5"' : ''}/>${dash ? '' : v.map((n, i) => `<circle cx="${x(i)}" cy="${y(n)}" r="3.5" fill="${c}"/>`).join('')}`;
  out += `<text x="${L}" y="${H - 4}">${labels[0]}</text><text x="${W}" y="${H - 4}" text-anchor="end">${labels[1]}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${out}</svg>`;
}
// The things this person does most, compared with the rest of the team. They get the line charts
const mostDone = (s, want) =>
  STATS.filter(([k]) => s.mine[k] > 0 || (s.other && s.other[k] > 0))
    .sort((a, b) => s.mine[b[0]] / s.rim[b[0]] - s.mine[a[0]] / s.rim[a[0]])
    .slice(0, want);
function lineRows(role, against, s, key) {
  const steps = statSpan === 7 ? 7 : 4,
    each = statSpan / steps,
    run = (who, from) => Array.from({ length: steps }, (_, i) => statsOf(who, shiftDay(from, i * each), shiftDay(from, i * each + each - 1))[key]);
  return [...(s.other && !s.other.usual ? [[run(against || role, against ? s.d.from : s.d.oldFrom), s.colour, !against]] : []), [run(role, s.d.from), DATA_BLUE]];
}
// The radar, what the last tap said, and the lines. The same on their own page and in the data centre
function statCharts(role, against, lines, paint) {
  const s = statsFor(role, against),
    name = whoNow(role),
    any = STATS.some(([k]) => s.mine[k] || (s.other && s.other[k])),
    radar = h('div', { className: 'radar-plot' }),
    hint = 'The rim is the most anyone on the team did. Tap a name to see the numbers.',
    said = h('p', { className: 'radar-said', 'aria-live': 'polite' }, hint);
  if (!any) return { s, any, box: soft(`${name} has done nothing in ${spanWords()[0]}${against ? '' : ' or before that'}, so there’s nothing to draw yet.`) };
  paint.push([radar, (el, w) => (el.innerHTML = radarSvg(role, s, w))]);
  radar.onclick = e => {
    const i = e.target.dataset && e.target.dataset.i;
    if (i === undefined) return;
    const [k] = STATS[i],
      what = statName(role, STATS[i])[1],
      best = statPeople().filter(a => sameStat(role, a.name, STATS[i])).map(a => [a.name, statsOf(a.name, s.d.from, s.d.to)[k]]).sort((a, b) => b[1] - a[1])[0];
    said.textContent = `${firstUpper(what)}: ${statText(s.mine[k])}${s.other ? `, against ${statText(s.other[k])} for ${against === '*' ? 'the others on average' : against ? s.name : spanWords()[1]}` : ''}. ${best[1] > 0 ? (best[0] === role || best[1] === s.mine[k] ? 'Nobody did more.' : `The most was ${statText(best[1])}, by ${whoNow(best[0])}.`) : ''}`;
  };
  const side = h('div', { className: 'radar-lines' });
  for (const x of mostDone(s, lines)) {
    const el = h('div');
    side.append(h('h3', null, `${statName(role, x)[0]} ${statSpan === 7 ? 'a day' : 'a week'}`), el);
    paint.push([el, (b, w) => (b.innerHTML = linesSvg(lineRows(role, against, s, x[0]), w, 108, [shortDate(s.d.from), 'Today']))]);
  }
  return {
    s,
    any,
    box: h(
      'div',
      { className: 'radar' },
      h(
        'div',
        null,
        h('div', { className: 'dc-key' }, h('span', null, h('i', { style: `background:${DATA_BLUE}` }), against ? name : firstUpper(spanWords()[0])), s.other ? h('span', null, h('i', { style: `background:${s.colour}` }), s.name) : null),
        radar,
        said
      ),
      side
    )
  };
}
// Which numbers went up, in words
function upAndDown(role, s) {
  if (!s.other) return '';
  const names = up =>
    STATS.filter(([k]) => (up ? s.mine[k] > s.other[k] : s.mine[k] < s.other[k]))
      .map(x => statName(role, x)[0].toLowerCase());
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]),
    up = names(true),
    down = names(false);
  if (!up.length && !down.length) return 'Exactly the same as before.';
  return [up.length ? `More ${list(up)}.` : '', down.length ? `Fewer ${list(down)}.` : ''].filter(Boolean).join(' ');
}

/* ----- On their own page, from tapping a desk ----- */
function personStats(a) {
  keepFacts();
  const paint = [],
    name = callName(a),
    { s, any, box } = statCharts(a.name, '', 2, paint),
    all = h(
      'section',
      { className: 'dc their-stats' },
      h('div', { className: 'dc-head' }, h('h2', null, `${name}, now and ${spanWords()[2]}`), statSpans()),
      box,
      s.note ? soft(s.note) : null,
      any && s.other ? h('p', null, upAndDown(a.name, s)) : null,
      h('button', { className: 'hq-button', onclick: () => ((statAgainst = ''), goData('who/' + a.name)) }, `Compare ${name} with someone`)
    );
  setTimeout(() => all.isConnected && fitCharts(all, paint));
  return all;
}
function statSpans() {
  const pick = n => () => {
    statSpan = n;
    draw(true);
  };
  return h(
    'div',
    { className: 'dc-range', role: 'group', 'aria-label': 'Dates' },
    ...[[7, 'A week'], [28, '4 weeks']].map(([n, t]) => h('button', { className: n === statSpan ? 'on' : '', 'aria-pressed': String(n === statSpan), onclick: pick(n) }, t))
  );
}

/* ----- In the data centre: anyone against anyone ----- */
const peopleNav = on =>
  h(
    'nav',
    { 'aria-label': 'People' },
    h('button', { className: 'quiet', onclick: () => goData('') }, '‹ All charts'),
    ...[['You', 'You'], ...statPeople().map(a => [a.name, callName(a)])].map(([role, name]) => h('button', { className: role === on ? 'on' : '', 'aria-current': role === on ? 'page' : 'false', onclick: () => goData('who/' + role) }, name))
  );
function drawPersonData(view, role) {
  if (role === 'You') return drawMe(view);
  const a = statPeople().find(x => x.name === role);
  if (!a) return goData('');
  if (statAgainst === role || (statAgainst && statAgainst !== '*' && !memberOf(statAgainst))) statAgainst = '';
  const paint = [],
    name = callName(a),
    { s, any, box } = statCharts(role, statAgainst, 3, paint),
    usual = x => (x.took.length ? minutesText([...x.took].sort((p, q) => p - q)[Math.floor(x.took.length / 2)] / 60) : '–'),
    row = (who, x, c) => h('tr', null, h('td', null, h('i', { style: `background:${c}` }), who), ...STATS.map(([k]) => h('td', null, statText(x[k]))), h('td', null, usual(x))),
    pick = h(
      'select',
      {
        'aria-label': `Compare ${name} with`,
        onchange: e => {
          statAgainst = e.target.value;
          draw(true);
        }
      },
      h('option', { value: '' }, `${name}, ${spanWords()[2]}`),
      h('option', { value: '*' }, 'The others, on average'),
      ...statPeople()
        .filter(x => x !== a)
        .map(x => h('option', { value: x.name }, `${callName(x)}, ${x.name}`))
    );
  pick.value = statAgainst;
  const page = h(
    'div',
    { className: 'page hq-page dc' },
    officeTop('data'),
    h(
      'div',
      { className: 'dc-one' },
      peopleNav(role),
      h(
        'section',
        null,
        h('div', { className: 'dc-head' }, h('h1', null, name), statSpans()),
        h('p', { className: 'dc-against' }, h('span', null, `${role}, ${departmentOf(role)}. Compared with`), pick),
        any
          ? h(
              'div',
              { className: 'stat-table' },
              h(
                'table',
                null,
                h('tr', null, h('th', null, ''), ...STATS.map(x => h('th', null, statName(role, x)[0])), h('th', null, 'Usual turn')),
                row(statAgainst ? name : 'Now', s.mine, DATA_BLUE),
                s.other ? row(statAgainst === '*' ? 'Others' : statAgainst ? s.name : 'Before', s.other, s.colour) : null
              )
            )
          : null,
        box,
        s.note ? soft(s.note) : null,
        any && s.other && !statAgainst ? h('p', null, upAndDown(role, s)) : null
      )
    )
  );
  view.append(page);
  fitCharts(page, paint);
}
// A way in from the wall of charts
const peopleRow = () => h('div', { className: 'dc-people' }, h('h2', null, 'One person at a time'), h('div', null, h('button', { className: 'hq-button', onclick: () => goData('who/You') }, 'You'), ...statPeople().map(a => h('button', { className: 'hq-button', onclick: () => ((statAgainst = ''), goData('who/' + a.name)) }, callName(a)))));

// "how is Cian doing", "show me Cian's data", "compare Cian and Dev"
function statsCommand(l) {
  if (/^how am i (?:doing|getting on) (?:as (?:the |a )?(?:boss|manager)|with the (?:ai )?team)$|^(?:(?:open|show|see)(?: me)? )?my (?:own )?(?:team |manager |manager['’]s )(?:data|numbers|stats|radar)$/.test(l)) {
    goData('who/You');
    return '';
  }
  const find = w => statPeople().find(a => [callName(a), a.name].some(n => n.toLowerCase() === w.trim().replace(/^the /, ''))),
    two = l.match(/^compare ([a-z ]+?) (?:and|with|to|against) ([a-z ]+)$/),
    one = l.match(/^(?:(?:open|show|see)(?: me)? )?([a-z ]+?)(?:['’]s|s)? (?:data|charts?|graphs?|stats|numbers|radar)$/) || l.match(/^how(?:['’]s| is) ([a-z ]+?) (?:doing|performing|getting on)$/),
    a = find((two || one || ['', ''])[1]),
    b = two && find(two[2]);
  if (!a || (two && (!b || a === b))) return null;
  statAgainst = b ? b.name : '';
  goData('who/' + a.name);
  return '';
}
