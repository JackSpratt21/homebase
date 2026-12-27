// The team's bets: three a week, and nobody has to do anything. On Monday the page asks three
// yes or no questions, the team picks sides, and real data settles them once the week is out.
//
// The code writes every question and works out every answer. The AIs only pick a side, how sure
// they are, and what to say about it, so they can't argue with the result.
// The weather is from Open-Meteo, and how often things were looked up is from Wikipedia.
// It's for points, never money. The boss keeps the book, so she doesn't bet.
'use strict';

const ROUNDS_KEPT = 10;
const MOST_POINTS = 3; // on one bet
let betting = false,
  betsWhy = '', // why the last try didn't work
  betsTried = 0;
const betBook = () => (db.bets = { rounds: [], table: {}, off: false, ...db.bets });
const addDays = (k, n) => {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
const mondayOf = k => addDays(k, -((fromKey(k).getDay() + 6) % 7));
const pickOne = list => list[Math.floor(Math.random() * list.length)];

/* ----- The questions ----- */
const BIG_DAYS = {
  '01-01': "New Year's Day",
  '02-14': "Valentine's Day",
  '03-17': "Patrick's Day",
  '10-31': 'Halloween',
  '12-24': 'Christmas Eve',
  '12-25': 'Christmas Day',
  '12-26': "Stephen's Day",
  '12-31': "New Year's Eve"
};
const dayName = k => BIG_DAYS[k.slice(5)] || DAYS[fromKey(k).getDay()];
async function betJSON(url) {
  const stop = new AbortController(),
    timer = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error(`error ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

const SKY_BETS = {
  rain: {
    data: 'precipitation_sum',
    ask: (when, town) => `Will it rain in ${town} on ${when}?`,
    small: 'At least 1 mm counts as rain.',
    line: () => 1,
    yes: (n, line) => n >= line,
    fact: n => `${n} mm of rain fell.`
  },
  warm: {
    data: 'temperature_2m_max',
    ask: (when, town, line) => `Will it get over ${line}° in ${town} on ${when}?`,
    line: past => Math.round(middleOf(past)),
    yes: (n, line) => n > line,
    fact: n => `It got to ${n}°.`
  },
  wind: {
    data: 'wind_gusts_10m_max',
    ask: (when, town, line) => `Will the wind in ${town} gust over ${line} km/h on ${when}?`,
    line: past => Math.round(middleOf(past) / 5) * 5,
    yes: (n, line) => n > line,
    fact: n => `The strongest gust was ${n} km/h.`
  }
};
const middleOf = list => [...list].sort((a, b) => a - b)[list.length >> 1];
async function skyDays(bet, from, to) {
  const j = await betJSON(
    `https://api.open-meteo.com/v1/forecast?latitude=${bet.lat}&longitude=${bet.lon}&daily=${SKY_BETS[bet.type].data}&start_date=${from}&end_date=${to}&timezone=auto`
  );
  return j.daily[SKY_BETS[bet.type].data];
}
async function skyBet(start, end) {
  // At least two days off, so nobody can just look out the window
  const days = [];
  for (let d = addDays(start, 2); d <= end; d = addDays(d, 1)) days.push(d);
  const big = days.find(d => BIG_DAYS[d.slice(5)]),
    day = big || pickOne(days),
    s = db.settings,
    bet = { kind: 'sky', type: big ? 'rain' : pickOne(Object.keys(SKY_BETS)), lat: s.lat, lon: s.lon, day, over: day },
    rule = SKY_BETS[bet.type],
    // What's normal lately, so either side could win
    past = (await skyDays(bet, addDays(start, -10), addDays(start, -1))).filter(n => n !== null);
  if (past.length < 5) throw new Error('no recent weather');
  bet.line = rule.line(past);
  bet.q = rule.ask(dayName(day), s.town, bet.line);
  bet.small = rule.small || '';
  bet.by = `Settled by the weather, ${DAYS[fromKey(day).getDay()]}`;
  bet.hint = `The last ${past.length} days: ${past.join(', ')} (${rule.data.replace(/_/g, ' ')}).`;
  return bet;
}

// Wikipedia pages, by their exact titles
const HORSE_PAGES =
  'Exmoor pony|Hanoverian horse|Irish Sport Horse|Irish Draught|Connemara pony|Falabella|Welsh Pony and Cob|Belgian Draught|Haflinger|Gypsy horse|Shetland pony|Percheron|Andalusian horse|Lipizzan|Appaloosa|Shire horse|Mustang|Clydesdale horse|Icelandic horse|Arabian horse|Friesian horse'.split(
    '|'
  );
const ODD_PAGES =
  "Stapler|Trampoline|Tayto (Republic of Ireland)|Toaster|Combine harvester|Umbrella|Tractor|Yo-yo|Quicksand|Bagpipes|Leprechaun|Hurling|Accordion|Porridge|Black pudding|Badger|Cork (city)|Banshee|Submarine|Otter|Hedgehog|Gravity|Volcano|Loch Ness Monster|Lighthouse|Cheese|Potato|Banana|Penguin|Paper clip|Bubble wrap|Rubber duck|Kazoo|Riverdance|Velcro|Duct tape|Garden gnome|Jenga|Boomerang|Sausage|Custard|Curling|Sumo|Marmite|Ostrich|Father Ted|Wombat|Sloth|Zombie|Java (programming language)|Guinness|Darts|Rubik's Cube|Sudoku|Platypus|Bigfoot".split(
    '|'
  );
const pageName = t => t.replace(/ \(.*\)$/, '');
// How many people looked at each page, by day. A day that isn't in yet is null.
async function lookups(titles, days) {
  const out = {};
  let more = {};
  for (let i = 0; i < 6 && more; i++) {
    const j = await betJSON(
      'https://en.wikipedia.org/w/api.php?' +
        new URLSearchParams({ action: 'query', prop: 'pageviews', titles: titles.join('|'), pvipdays: days, format: 'json', origin: '*', ...more })
    );
    if (!j.query) throw new Error('nothing from Wikipedia');
    for (const p of Object.values(j.query.pages)) if (p.pageviews) out[p.title] = { ...out[p.title], ...p.pageviews };
    more = j.continue;
  }
  return out;
}
const sumOf = days => Object.values(days).reduce((n, x) => n + (x || 0), 0);
async function pageBet(pages, type, start, end) {
  const got = await lookups(shuffled(pages).slice(0, 8), 8),
    all = Object.entries(got).map(([t, days]) => [t, sumOf(days)]).filter(x => x[1] > 0).sort((a, b) => a[1] - b[1]);
  if (all.length < 2) throw new Error('nothing from Wikipedia');
  // The two that are closest, so it's a fair fight
  let at = 1;
  for (let i = 2; i < all.length; i++) if (all[i][1] / all[i - 1][1] < all[at][1] / all[at - 1][1]) at = i;
  const [a, b] = shuffled([all[at - 1], all[at]]);
  return {
    kind: 'pages',
    type,
    a: a[0],
    b: b[0],
    from: addDays(start, 1),
    over: end,
    q: `Will more people look up ${pageName(a[0])} than ${pageName(b[0])} by ${DAYS[fromKey(end).getDay()]}?`,
    small: '',
    by: `Settled by Wikipedia, ${DAYS[fromKey(addDays(end, 1)).getDay()]}`,
    hint: `Views in the last week: ${pageName(a[0])} ${a[1]}, ${pageName(b[0])} ${b[1]}.`
  };
}

/* ----- Settling them ----- */
// Gives back { yes, fact }, or null if the answer isn't in yet
async function settleBet(bet) {
  const today = dayKey();
  if (today <= bet.over) return null;
  if (addDays(bet.over, 45) < today) return { off: true, fact: 'It was too long ago to check, so nobody gets points.' };
  if (bet.kind === 'sky') {
    const n = (await skyDays(bet, bet.day, bet.day))[0];
    if (n === null || n === undefined) return null;
    return { yes: SKY_BETS[bet.type].yes(n, bet.line), fact: SKY_BETS[bet.type].fact(n) };
  }
  const got = await lookups([bet.a, bet.b], Math.min(60, Math.round((fromKey(today) - fromKey(bet.from)) / 864e5) + 2)),
    late = addDays(bet.over, 5) < today, // Wikipedia is a day or two behind, but not five
    count = [bet.a, bet.b].map(t => {
      let n = 0;
      for (let d = bet.from; d <= bet.over; d = addDays(d, 1)) {
        const x = (got[t] || {})[d];
        if (typeof x !== 'number' && !late) return null;
        n += x || 0;
      }
      return n;
    });
  if (count.includes(null)) return null;
  if (count[0] === count[1]) return { off: true, fact: 'It was a dead heat, so nobody gets points.' };
  return {
    yes: count[0] > count[1],
    fact: `${pageName(bet.a)} got ${count[0].toLocaleString('en-IE')} and ${pageName(bet.b)} got ${count[1].toLocaleString('en-IE')}.`
  };
}
const sideOf = (r, i, yes) => r.people.filter(p => p.picks[i].yes === yes);
const pointsOn = (r, i, yes) => sideOf(r, i, yes).reduce((n, p) => n + p.picks[i].points, 0);
// If they were all on one side there was nobody to bet against
const twoSided = (r, i) => sideOf(r, i, true).length > 0 && sideOf(r, i, false).length > 0;
const scoreOf = (r, p) =>
  r.bets.reduce((n, b, i) => n + (b.result && !b.result.off && twoSided(r, i) ? (p.picks[i].yes === b.result.yes ? 1 : -1) * p.picks[i].points : 0), 0);
function finishRound(book, r) {
  const score = r.people.map(p => [p, scoreOf(r, p)]);
  r.done = dayKey();
  if (score.every(x => !x[1])) return; // nothing could be settled
  for (const [p, n] of score) {
    const t = (book.table[p.name] = book.table[p.name] || { points: 0, won: 0, lost: 0 });
    t.points += n;
    r.bets.forEach((b, i) => {
      if (b.result && !b.result.off && twoSided(r, i)) p.picks[i].yes === b.result.yes ? t.won++ : t.lost++;
    });
  }
  // Level ones are split by who has more points altogether
  score.sort((a, b) => b[1] - a[1] || book.table[b[0].name].points - book.table[a[0].name].points);
  r.best = score[0][0].name;
  r.worst = score[score.length - 1][0].name;
  r.readOn = addDays(dayKey(), 1); // the morning the loser has to read my day out
}

/* ----- What the AIs are asked ----- */
const peopleHere = () => regulars().filter(voteSource);
function picksPrompt(bets, agents) {
  const many = agents.length > 1,
    pick = '{"yes": true, "points": 2, "why": "..."}';
  return `My team of AIs is having a bet among themselves, just for fun and for points, never money. ${many ? 'You speak for the people below. Bet once as each of them.' : `You are ${callName(agents[0])}. Bet as yourself.`}

${castList(agents)}

The bets:
${bets.map((b, i) => `b${i + 1}. ${b.q} ${b.small} ${b.hint}`).join('\n')}

- Say yes or no to every bet, and put 1 to ${MOST_POINTS} points on it. Right wins the points, wrong loses them, so only go big if they're sure.
- "why" is what they say out loud, under 14 words, in their own voice. Funny is good. They can slag each other off a bit, but nothing nasty.${many ? '\n- They are different people, so they back different sides. Every bet needs at least two people on each side.' : ''}
- Nobody knows how these turn out, so never claim to have looked it up.

Reply with JSON only, with ${many ? `all ${agents.length} people in it, by their codes` : 'your code in it'}:
{${agents.map((a, i) => `"${codeOf(i)}": {${bets.map((b, n) => `"b${n + 1}": ${pick}`).join(', ')}}`).join(', ')}}`;
}
const picksForm = (bets, agents) => {
  const one = {
      type: 'object',
      properties: { yes: { type: 'boolean' }, points: { type: 'integer', enum: [1, 2, 3] }, why: { type: 'string' } },
      required: ['yes', 'points', 'why']
    },
    names = bets.map((b, i) => 'b' + (i + 1));
  return formFor(agents, () => ({ type: 'object', properties: Object.fromEntries(names.map(n => [n, one])), required: names }));
};
function readPicks(raw, bets, agents) {
  const j = readJSON(raw),
    out = new Map();
  agents.forEach((a, i) => {
    const picks = bets.map((b, n) => {
      const x = (j[codeOf(i)] || {})['b' + (n + 1)],
        said = x && String(x.yes).toLowerCase();
      if (!/^(true|false|yes|no)$/.test(said || '')) return null;
      return { yes: said === 'true' || said === 'yes', points: Math.min(MOST_POINTS, Math.max(1, Math.round(Number(x.points)) || 1)), why: tidyWhy(x.why, 140) };
    });
    if (!picks.includes(null)) out.set(a.name, picks);
  });
  return out;
}
function endPrompt(r, agents) {
  return `My team of AIs had a bet among themselves this week, for fun. ${agents.length > 1 ? 'You speak for the people below.' : `You are ${callName(agents[0])}.`}

${castList(agents)}

How it went:
${r.bets.map((b, i) => `- ${b.q} ${b.result.off ? '' : b.result.yes ? 'Yes.' : 'No.'} ${b.result.fact} ${r.people.map(p => `${p.who} said ${p.picks[i].yes ? 'yes' : 'no'}`).join(', ')}.`).join('\n')}

${nameIn(r, r.best)} won the week. ${nameIn(r, r.worst)} came last${OWN_APP ? '' : ' and has to read my morning briefing out'}.

Write what each of them says about it, in their own voice, under 20 words. The winner gloats, the loser makes excuses. Funny, not nasty.

Reply with JSON only:
{${agents.map((a, i) => `"${codeOf(i)}": "..."`).join(', ')}}`;
}

/* ----- Doing it all by itself ----- */
async function openRound() {
  const today = dayKey(),
    end = addDays(mondayOf(today), 6),
    bets = [],
    s = db.settings;
  if (addDays(today, 2) > end) return; // too late in the week, so it waits for Monday
  const people = peopleHere();
  if (people.length < 4) return;
  const made = await Promise.allSettled([skyBet(today, end), pageBet(HORSE_PAGES, 'horses', today, end), pageBet(ODD_PAGES, 'odd', today, end)]);
  for (const x of made) if (x.status === 'fulfilled') bets.push(x.value);
  if (bets.length < 2) throw new Error(`Couldn't get the numbers for ${s.town}'s weather or from Wikipedia, so there's nothing to bet on yet.`);
  const picks = {},
    trouble = await askEveryone(people, new AbortController().signal, {
      prompt: agents => picksPrompt(bets, agents),
      shape: agents => picksForm(bets, agents),
      read: (raw, agents) => readPicks(raw, bets, agents),
      put: (name, what, by) => (picks[name] = { picks: what, by }),
      tired: new Set()
    });
  const inIt = people.filter(a => picks[a.name]);
  if (inIt.length < 4) throw trouble || new Error("The team's bets came back in a mess.");
  const book = betBook(); // looked up again, because syncing can swap it
  if (book.off || book.rounds.some(r => r.week === mondayOf(today))) return;
  book.rounds = [
    { week: mondayOf(today), start: today, end, bets: bets.map(({ hint, ...b }) => b), people: inIt.map(a => ({ name: a.name, who: callName(a), ai: aiFor(a), ...picks[a.name] })) },
    ...book.rounds
  ].slice(0, ROUNDS_KEPT);
  save();
}
async function settleRounds() {
  for (const { week } of betBook().rounds.filter(r => !r.done)) {
    const find = () => betBook().rounds.find(r => r.week === week && !r.done);
    for (let i = 0; find() && i < find().bets.length; i++) {
      if (find().bets[i].result) continue;
      const result = await settleBet(find().bets[i]).catch(() => null),
        r = find();
      if (!result || !r) continue;
      r.bets[i].result = result;
      save();
    }
    const r = find();
    if (r && r.bets.every(b => b.result)) {
      finishRound(betBook(), r);
      save();
    }
  }
  // The winner and the loser get a word in. Only for the latest, and only a few tries.
  const last = betBook().rounds.find(r => r.done);
  if (!last || !last.best || last.said || (last.tries || 0) > 2) return;
  const two = [last.best, last.worst].map(memberOf).filter(a => a && voteSource(a)),
    said = {};
  last.tries = (last.tries || 0) + 1;
  save();
  if (!two.length) return;
  await askEveryone(two, new AbortController().signal, {
    prompt: agents => endPrompt(last, agents),
    shape: answersForm,
    read: readAnswers,
    put: (name, text) => (said[name] = tidyWhy(text, 200)),
    tired: new Set()
  });
  const now = betBook().rounds.find(r => r.week === last.week);
  if (now && Object.keys(said).length) {
    now.said = said;
    save();
  }
}
const betsBusy = () => betting || document.hidden || navigator.onLine === false || meetingBusy || voting || runs.size || call;
async function betsTick() {
  if ((db.bets && db.bets.off) || betsBusy()) return;
  const today = dayKey(),
    rounds = (db.bets && db.bets.rounds) || [],
    due = rounds.some(r => !r.done && r.bets.some(b => !b.result && b.over < today)),
    talk = rounds.find(r => r.done),
    open = !rounds.some(r => r.week === mondayOf(today)) && addDays(today, 2) <= addDays(mondayOf(today), 6) && peopleHere().length >= 4;
  if (!due && !open && !(talk && talk.best && !talk.said && (talk.tries || 0) < 3)) return;
  betting = true;
  betsTried = Date.now();
  showBets();
  let why = '';
  try {
    await syncNow(); // another device might have done it already
    await settleRounds();
    if (!betBook().off && !betBook().rounds.some(r => r.week === mondayOf(dayKey()))) await openRound();
  } catch (e) {
    why = e instanceof TypeError ? "Couldn't reach the AI. Check the Wi-Fi." : e.message;
  }
  betsWhy = why;
  betting = false;
  showBets();
}
const showBets = () => route().page === 'bets' && draw(true);
setTimeout(betsTick, 20000);
setInterval(betsTick, 60 * 60000);

/* ----- On the page ----- */
const ranking = book => Object.entries(book.table).sort((a, b) => b[1].points - a[1].points || b[1].won - a[1].won);
const whoNow = name => (memberOf(name) ? callName(memberOf(name)) : name);
const withSign = n => (n > 0 ? `+${n}` : String(n));
function betCard(r, i) {
  const b = r.bets[i],
    res = b.result && !b.result.off ? b.result : null;
  const half = yes => {
    const side = sideOf(r, i, yes).sort((x, y) => y.picks[i].points - x.picks[i].points),
      loud = side.find(p => p.picks[i].why);
    return h(
      'div',
      { className: 'side ' + (yes ? 'yes' : 'no') + (res ? (res.yes === yes ? ' right' : ' wrong') : '') },
      h('b', null, `${yes ? 'Yes' : 'No'}${res && res.yes === yes ? ', and they were right' : ''}`),
      h('div', { className: 'voters' }, ...side.map(p => h('span', { className: 'voter' }, voteFace(p.who), `${p.who} ${p.picks[i].points}`))),
      loud ? h('p', { className: 'soft' }, `${loud.who}: “${loud.picks[i].why}”`) : side.length ? null : soft('Nobody.')
    );
  };
  const bar = h('div', { className: 'bet-bar', 'aria-hidden': 'true' });
  for (const yes of [true, false]) {
    const n = pointsOn(r, i, yes);
    if (n) bar.append(h('i', { className: yes ? 'yes' : 'no', style: `flex:${n}` }));
  }
  return h(
    'article',
    { className: 'bet' + (b.result ? ' settled' : '') },
    h('header', null, h('h3', null, b.q), h('span', { className: 'soft' }, b.result ? 'Settled' : b.by)),
    b.result ? h('p', { className: 'bet-fact' }, `${res ? (res.yes ? 'Yes. ' : 'No. ') : ''}${b.result.fact}`) : b.small ? soft(b.small) : null,
    bar,
    h('div', { className: 'sides' }, half(true), half(false)),
    twoSided(r, i) ? null : soft('Nobody would bet against it, so there are no points in it.'),
    h(
      'details',
      null,
      h('summary', null, 'What everyone said'),
      h('ul', null, ...r.people.map(p => h('li', null, h('b', null, `${p.who}, ${p.picks[i].yes ? 'yes' : 'no'}: `), p.picks[i].why || 'No comment.')))
    )
  );
}
function roundResult(r) {
  if (!r.best) return h('p', { className: 'vote-result' }, 'Nobody won any points this time.');
  const p = n => r.people.find(x => x.name === n),
    said = name => (r.said && r.said[name] ? h('p', null, h('b', null, `${nameIn(r, name)}: `), `“${r.said[name]}”`) : null);
  return h(
    'div',
    { className: 'bets-result' },
    h(
      'p',
      { className: 'vote-result' },
      `${nameIn(r, r.best)} won the week on ${withSign(scoreOf(r, p(r.best)))}. ${nameIn(r, r.worst)} came last on ${withSign(scoreOf(r, p(r.worst)))}${OWN_APP ? '.' : ', and has to read your briefing.'}`
    ),
    said(r.best),
    said(r.worst)
  );
}
function drawBets(view) {
  const book = { rounds: [], table: {}, off: false, ...db.bets },
    live = book.rounds.filter(r => !r.done),
    done = book.rounds.filter(r => r.done),
    table = ranking(book),
    boss = callName(db.boss),
    ready = peopleHere().length >= 4,
    page = h(
      'div',
      { className: 'page vote bets' },
      h('button', { className: 'quiet', onclick: () => go('office') }, '‹ The office'),
      h('h1', null, "The team's bets"),
      soft(`Three a week, for points. They pick sides by themselves, real data settles it, and ${boss} keeps the book. There's nothing for you to do.`)
    );
  view.append(page);
  if (betting) page.append(h('p', { className: 'working' }, live.length ? 'Checking the results…' : 'They are making up their minds…'));
  else if (book.off) page.append(soft('The bets are stopped.'));
  else if (!ready)
    page.append(
      soft('Add your free Gemini key in Settings on this device first, so the team can bet.'),
      h('button', { className: 'solid', onclick: () => go('settings', 'AI team') }, 'Open Settings')
    );
  else if (betsWhy) page.append(soft(`${betsWhy} They'll try again within the hour.`), h('button', { className: 'quiet', onclick: betsTick }, 'Try now'));
  else if (!live.length) page.append(soft('No bets on right now. The next ones open on Monday.'));
  // The newest result goes first for a few days, then the bets that are on
  const news = done[0] && addDays(done[0].done, 3) >= dayKey() ? done[0] : null;
  if (news) page.append(roundResult(news));
  for (const r of live) page.append(h('h2', null, r.end < dayKey() ? 'Waiting on the last results' : `This week, up to ${shortDate(r.end)}`), ...r.bets.map((b, i) => betCard(r, i)));
  if (table.length)
    page.append(
      h('h2', null, 'The table'),
      h(
        'ol',
        { className: 'bet-table' },
        ...table.map(([name, t]) => h('li', null, voteFace(whoNow(name)), h('b', null, whoNow(name)), h('span', { className: 'tally' }, withSign(t.points)), h('span', { className: 'soft' }, `${t.won} right, ${t.lost} wrong`)))
      )
    );
  if (done.length)
    page.append(
      h('h2', null, 'Settled'),
      ...done.map(r =>
        h('details', { className: 'old-round', open: r === news }, h('summary', null, `${shortDate(r.start)} to ${shortDate(r.end)}${r.best ? `: ${nameIn(r, r.best)} won` : ''}`), ...r.bets.map((b, i) => betCard(r, i)))
      )
    );
  if (book.rounds.length) {
    const by = [...new Set(book.rounds[0].people.map(p => p.by))];
    page.append(soft(`${by.length > 1 ? by.slice(0, -1).join(', ') + ' and ' + by[by.length - 1] : by[0]} picked the sides this time. A week uses about two of your free Gemini messages.`));
  }
  page.append(
    h(
      'button',
      {
        className: 'quiet',
        onclick: () => {
          const b = betBook();
          b.off = !b.off;
          save();
          draw(true);
          if (!b.off) betsTick();
        }
      },
      book.off ? 'Let them bet again' : 'Stop the bets'
    )
  );
  // Opening the page has another go, but not every time
  if (!betting && Date.now() - betsTried > 10 * 60000) setTimeout(betsTick, 0);
}

/* ----- Ways in ----- */
const betsButton = () => {
  const top = db.bets && ranking(betBook())[0];
  return h('button', { className: 'to-boss', id: 'toBets', onclick: () => go('bets') }, `The bets${top && top[1].points > 0 ? `: ${whoNow(top[0])} is winning` : ''} ›`);
};
function betsCommand(c) {
  if (!/^(?:(?:show|open)(?: me)? |how are |how's |who(?:'s| is) winning )?(?:the |my )?(?:ai )?(?:team'?s? )?(?:bets?|betting)(?: going| doing)?[?.!]*$/i.test(c.trim())) return null;
  go('bets');
  const top = db.bets && ranking(betBook());
  if (!top || !top.length) return "Here are the team's bets. Nobody has won anything yet.";
  return `${whoNow(top[0][0])} is top of the bets on ${plural(top[0][1].points, 'point')}, and ${whoNow(top[top.length - 1][0])} is bottom.`;
}
// The morning after, whoever came last reads my day out
function betsForfeit() {
  const r = ((db.bets && db.bets.rounds) || []).find(x => x.readOn === dayKey() && x.worst);
  return r ? `${nameIn(r, r.worst)} here. I came last in the team's bets, so I have to read this` : '';
}
