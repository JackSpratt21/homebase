// Work beside me. I say what I'm doing, and one of the team does their half of it while I do mine.
// It goes on until I stop it. They only start something new when I finish a part or ask, so it doesn't eat the free messages.
'use strict';

const BESIDE_GAP = 25000; // a breather between two jobs, so the free limit lasts
let besideBusy = null,
  besideAsking = false,
  besideNote = '',
  besideWho = '', // who I picked. Empty means it picks by what I typed
  besideText = '',
  besideEveryone = false,
  besideSay = '', // what's in the Ask box, so it's still there after the page is drawn again
  besideOpen = '';
const nowBeside = () => (db.beside && !db.beside.ended ? db.beside : null);
const besideAgent = b => memberOf(b.who) || db.boss;
const besideName = b => callName(besideAgent(b));
const canSit = a => !!brain() || orCan(a.ai);

/* ----- Who suits the job ----- */
const SUITS = [
  ['Coder', /\b(code|coding|bugs?|apps?|website|java|javascript|python|sql|html|css|program|github|script)\b/i],
  ['Writer', /\b(essay|report|cv|letter|email|write|writing|speech|post)\b/i],
  ['Designer', /\b(design|logo|poster|layout|colou?rs?)\b/i],
  ['Data analyst', /\b(budget|money|costs?|numbers|spreadsheet|statistics|data)\b/i],
  ['Researcher', /\b(study|studying|revis\w+|learn\w*|exams?|lecture|topic|research|essay|college)\b/i],
  ['Fact checker', /\b(find|trip|weekend|holiday|travel|buy|buying|price|gift|birthday|car|places?|compare)\b/i]
];
const DOES = {
  'Fact checker': 'Finds things and checks them',
  Researcher: 'Looks things up',
  Planner: 'Plans it with you',
  Coder: 'Builds things',
  Writer: 'Writes drafts',
  Designer: 'Works out how it looks',
  'Data analyst': 'Does the numbers',
  Artist: 'Pictures and logos',
  'Second coder': 'Finds bugs',
  Reviewer: 'Looks for what’s missing',
  Tester: 'Tries to break it',
  'Security checker': 'Checks it’s safe',
  'Systems architect': 'How it fits together'
};
function whoSuits(text) {
  const hit = SUITS.find(([name, re]) => re.test(text) && memberOf(name));
  return hit ? hit[0] : memberOf('Planner') ? 'Planner' : db.agents[0]?.name || 'Boss';
}

/* ----- Time so far. No limit and nothing counting down ----- */
function besideTime(b) {
  const m = Math.floor(((b.ended || Date.now()) - b.at - (b.away || 0)) / 60000),
    hrs = Math.floor(m / 60);
  return m < 1 ? '' : hrs ? `${plural(hrs, 'hour')}${m % 60 ? ` ${m % 60}` : ''}` : plural(m, 'minute');
}
const soFar = b => (besideTime(b) ? besideTime(b) + ' so far' : 'Just started');
setInterval(() => {
  const b = nowBeside();
  if (!b) return;
  const now = Date.now();
  // If Homebase was shut for hours, that time doesn't count
  if (b.seen && now - b.seen > 2 * 3600000) b.away = (b.away || 0) + now - b.seen;
  b.seen = now;
  save();
  document.querySelectorAll('.beside-time').forEach(x => (x.textContent = soFar(b)));
  if (!document.hidden) besideWork();
}, 60000);

/* ----- What they're asked ----- */
const HONEST = `You can only think, write and look things up. You can't ring, message, book, buy or open my files, so never say you did. If you're not sure of a fact such as a price or a date, say so.`;
const besideIntro = b => {
  const a = besideAgent(b);
  return `You are ${personOf(a) || a.name}, the ${a.name} in my team of AIs. Your role: ${a.brief}\n\nYou're sitting beside me and working on the same thing: ${b.what}${aboutMe(b.what)}\n\n${HONEST}`;
};
const besideSoFar = b =>
  [
    b.done.length && `What I've done: ${b.done.join('; ')}`,
    b.mine.now && `What I'm on: ${b.mine.now}`,
    b.jobs.length && `What you've done:\n${b.jobs.map(j => `- ${j.title}: ${j.state === 'ready' ? short((j.text || '').replace(/\s+/g, ' '), 700) : 'not finished'}`).join('\n')}`,
    b.talk.length && `What we said:\n${b.talk.slice(-6).map(t => `${t.me ? 'Me' : 'You'}: ${short(t.text, 500)}`).join('\n')}`
  ]
    .filter(Boolean)
    .join('\n\n');
const JOBS_RULE = `"jobs" are what you'll do on your own while I work: 1 to 3 things that really help, each one you can finish in one written answer. "title" is 3 to 8 words starting with a word like "Finding" or "Drafting". "lookup" is true if it needs facts from the web.`;
const newJobs = list =>
  (Array.isArray(list) ? list : [])
    .map(j => ({ id: noteKey(), title: firstUpper(tidy(j && j.title, 80)), lookup: !!(j && j.lookup), state: 'waiting' }))
    .filter(j => j.title)
    .slice(0, 3);
const askBeside = (b, prompt, signal, opts) => ask(prompt, signal, besideAgent(b).ai, undefined, opts);

async function startBeside() {
  const what = besideText.trim();
  if (!what) return say('Say what you’re working on first.');
  if (besideBusy) return;
  const who = besideWho || whoSuits(what),
    me = (besideBusy = new AbortController()),
    b = { id: noteKey(), what: what.slice(0, 1200), title: '', who, at: Date.now(), seen: Date.now(), away: 0, mine: { now: '', next: '' }, done: [], jobs: [], talk: [] };
  besideNote = '';
  draw(true);
  try {
    const j = readJson(
      await askBeside(
        b,
        `${besideIntro(b)}\n\nSplit it between us. Reply with JSON only, in this form:\n{"title": "", "mine": {"now": "", "next": ""}, "jobs": [{"title": "", "lookup": false}]}\n\n- "title" finishes the sentence "You're ...", such as "planning a weekend away with the lads". 10 words at most.\n- "mine" is my part: "now" is what I should do first and "next" is what comes after, 12 words at most each. Give me the bits only I can do, such as deciding, asking people or doing my own college work. Never offer to do graded work for me.\n- ${JOBS_RULE}`,
        me.signal,
        { json: true, perModel: 40000 }
      )
    );
    b.title = tidy(j.title, 90).replace(/^(you['’]re|you are)\s+/i, '').replace(/[.]$/, '') || short(what, 80);
    b.mine = { now: firstUpper(tidy(j.mine && j.mine.now, 120)), next: firstUpper(tidy(j.mine && j.mine.next, 120)) };
    b.jobs = newJobs(j.jobs);
    besideText = besideWho = '';
    besideBusy = null;
    db.beside = b;
    save();
    if (route().page === 'beside') draw();
    besideStrip();
    besideWork();
  } catch (e) {
    besideBusy = null;
    besideNote = askedStop(e);
    if (route().page === 'beside') draw(true);
  }
}

/* ----- Doing their half, one job at a time ----- */
let besideLast = 0,
  besideWait = 0;
async function besideWork() {
  const b = nowBeside(),
    job = b && b.jobs.find(j => j.state === 'waiting');
  if (!job || besideBusy || !canSit(besideAgent(b))) return;
  const rest = besideLast + BESIDE_GAP - Date.now();
  if (rest > 0) {
    clearTimeout(besideWait);
    besideWait = setTimeout(besideWork, rest + 50);
    return;
  }
  const me = (besideBusy = new AbortController()),
    mine = () => db.beside && db.beside.id === b.id && !db.beside.ended && db.beside.jobs.find(j => j.id === job.id); // syncing or undo may have swapped it
  besideShow();
  try {
    const got = job.note ? await writeCards(b, job, me.signal) : await doJob(b, job, me.signal),
      j = mine();
    if (j) {
      Object.assign(j, got, { state: 'ready', fresh: true });
      save();
    }
  } catch (e) {
    const j = mine();
    if (j && e.name !== 'AbortError') {
      j.state = 'stuck';
      j.why = askedStop(e);
      save();
    }
  }
  if (besideBusy === me) besideBusy = null;
  besideLast = Date.now();
  besideShow();
  besideWork();
}
async function doJob(b, job, signal) {
  const base = `${besideIntro(b)}\n\n${besideSoFar(b)}\n\nNow do this one job: ${job.title}\n\nGive me something I can use straight away, under 300 words. Start with the useful part, with no introduction. Use short lists where they help. Plain words.`;
  if (!job.lookup || brain() !== 'Gemini') {
    const text = await askBeside(b, `${base}${job.lookup ? '\n\nYou can’t open the web for this one, so write [unchecked] after anything I should check.' : ''}`, signal, { perModel: 60000 });
    return { text: text.slice(0, 6000) };
  }
  const { urls, wiki } = await findPages(`${job.title} ${b.title}`, signal),
    r = await ask(
      `${base}\n\nOpen the pages below, and any others whose address you're sure of, and answer from what they say. Put the page's full address straight after each claim that came from it. Write [unchecked] after anything no page you opened shows. Never write an address you didn't open.${urls.length ? `\n\nOpen these:\n${urls.join('\n')}` : ''}${wiki.length ? `\n\nAlready opened for you:\n${wiki.map(w => `${w.url}\n${w.text}`).join('\n\n')}` : ''}`,
      signal,
      undefined,
      undefined,
      { tools: [{ urlContext: {} }], whole: true, perModel: 60000 }
    ),
    real = new Set([...openedIn(r), ...wiki.map(w => w.url)].map(sameLink)),
    text = r.text.slice(0, 6000);
  return { text, links: pagesIn(text).map(url => ({ url, ok: real.has(sameLink(url)) })) };
}
async function writeCards(b, job, signal) {
  const note = db.notes[job.note];
  if (!note) throw new Error('That note isn’t there any more.');
  const j = readJson(
      await askBeside(
        b,
        `Write 8 questions to test me on these notes. Reply with JSON only: {"cards": [{"q": "", "a": ""}]}. Ask only about what's in the notes, from easy to hard, with a few that make me explain something or say what some code does. Answers are one or two short sentences.\n\nThe notes, "${job.note}":\n${note.text.slice(0, 14000)}`,
        signal,
        { json: true, perModel: 60000 }
      )
    ),
    cards = (Array.isArray(j.cards) ? j.cards : []).map(c => ({ q: tidy(c && c.q, 300), a: tidy(c && c.a, 500) })).filter(c => c.q && c.a);
  if (!cards.length) throw new Error('The answer came back muddled. Try again.');
  return { cards: cards.slice(0, 10) };
}
// Only draws what's on show, and never while I'm typing in a box
function besideShow() {
  besideStrip();
  if (route().page === 'beside' && !/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName)) draw(true);
}

/* ----- My half ----- */
async function besideTalk(prompt, use) {
  const b = nowBeside();
  if (!b || besideAsking) return;
  besideAsking = true;
  besideNote = '';
  draw(true);
  try {
    const j = readJson(await askBeside(b, `${besideIntro(b)}\n\n${besideSoFar(b)}\n\n${prompt}`, new AbortController().signal, { json: true, perModel: 40000 })),
      now = nowBeside();
    if (now && now.id === b.id) use(now, j);
    save();
  } catch (e) {
    besideNote = askedStop(e);
  }
  besideAsking = false;
  if (route().page === 'beside') draw(true);
  besideStrip();
  besideWork();
}
function mineDone() {
  const b = nowBeside();
  if (!b || !b.mine.now) return;
  b.done.push(b.mine.now);
  b.mine = { now: b.mine.next, next: '' };
  save();
  besideTalk(
    `I just finished: ${b.done[b.done.length - 1]}. Reply with JSON only: {"mine": {"now": "", "next": ""}, "jobs": [{"title": "", "lookup": false}]}. "now" is what I should do next and "next" is what comes after, 12 words at most each. Leave both empty if I'm finished. ${JOBS_RULE} Don't repeat a job, and leave "jobs" empty if there's nothing useful left for you.`,
    (x, j) => {
      x.mine = { now: firstUpper(tidy(j.mine && j.mine.now, 120)), next: firstUpper(tidy(j.mine && j.mine.next, 120)) };
      x.jobs.push(...newJobs(j.jobs).filter(n => !x.jobs.some(o => o.title.toLowerCase() === n.title.toLowerCase())).slice(0, 2));
    }
  );
}
function askBesideMe(text) {
  const b = nowBeside();
  if (!b || !text.trim()) return;
  if (besideAsking) return say(`${besideName(b)} is still thinking. Press Ask again in a second.`);
  besideSay = '';
  b.talk.push({ me: true, text: text.trim().slice(0, 1500) });
  save();
  besideTalk(
    `I just said: ${text.trim().slice(0, 1500)}\n\nReply with JSON only: {"reply": "", "job": {"title": "", "lookup": false}}. "reply" is what you say back, under 80 words, in plain words. If I asked for something that takes real work, say you're on it and put it in "job", with a title like "Finding cheaper places". Otherwise "job" is null.`,
    (x, j) => {
      x.talk.push({ text: tidy(j.reply, 900) || 'OK.' });
      x.talk = x.talk.slice(-20);
      x.jobs.push(...newJobs(j.job ? [j.job] : []));
    }
  );
}
function questionsOn(title) {
  const b = nowBeside();
  if (!b) return;
  if (!b.jobs.some(j => j.note === title && j.state !== 'ready')) b.jobs.push({ id: noteKey(), title: `Writing questions on ${title}`, note: title, lookup: false, state: 'waiting' });
  b.quiet = false;
  save();
  besideLast = 0; // I asked, so there's no waiting
  besideStrip();
  besideWork();
}
function endBeside() {
  const b = nowBeside();
  if (!b) return;
  if (besideBusy) besideBusy.abort();
  b.ended = Date.now();
  save();
  go('beside');
}
function closeBeside(said) {
  db.beside = null;
  besideNote = '';
  save();
  go('home');
  say(said);
}
function saveBeside() {
  const b = db.beside,
    ready = b.jobs.filter(j => j.state === 'ready'),
    left = [b.mine.now, b.mine.next].filter(Boolean),
    part = [
      `## ${shortDate(dayKey())}, ${besideTime(b) || 'a few minutes'} with ${besideName(b)}`,
      b.done.length && `Done: ${b.done.join('. ')}.`,
      ...ready.map(j => `### ${j.title}\n${j.cards ? j.cards.map(c => `- ${c.q} ${c.a}`).join('\n') : j.text.replace(/^#+ +(.+)$/gm, '**$1**').replace(/^(\s*[-*]) \[[ x]\]/gim, '$1')}`),
      left.length && left.map(t => `- [ ] ${t.replace(/@/g, 'at ')}`).join('\n')
    ]
      .filter(Boolean)
      .join('\n\n'),
    name = cleanTitle(firstUpper(short(b.title, 60).replace('…', ''))) || 'Worked on together',
    old = findNote(name);
  if (old) db.notes[old].text = db.notes[old].text.trimEnd() + '\n\n' + part;
  else db.notes[name] = { folder: 'Projects', stage: left.length ? 'Doing' : 'Done', text: part };
  db.beside = null;
  save();
  go('note', old || name);
  say(`Saved in ${old ? `"${old}"` : 'Projects'}.`);
}

/* ----- The strip along the bottom of every other page ----- */
const besideBar = h('section', { id: 'beside', hidden: true });
besideBar.setAttribute('aria-label', 'Who’s working beside you');
$('view').after(besideBar);
function besideStrip() {
  const b = nowBeside(),
    r = route(),
    away = ['beside', 'app', 'solo', 'demo', 'error', 'grade', 'jar', 'city', 'window', 'dig', 'radio', 'iceberg'].includes(r.page),
    news = b && b.jobs.filter(j => j.state === 'ready' && j.fresh)[0];
  besideBar.hidden = !b || away || (b.quiet && !news);
  if (besideBar.hidden) return besideBar.replaceChildren();
  const name = besideName(b),
    doing = b.jobs.find(j => j.state === 'waiting'),
    note = r.page === 'note' || r.page === 'orbit' ? db.notes[r.title] : null,
    asked = note && b.jobs.some(j => j.note === r.title && !j.dealt),
    see = () => {
      besideOpen = news.id;
      go('beside');
    };
  besideBar.replaceChildren(
    h('img', { src: `hq/desk-${seating().get(b.who) || 'w6'}.jpg`, alt: '' }),
    h('button', { className: 'beside-what', onclick: () => go('beside') }, h('b', null, news ? `${name} has something for you` : doing ? `${name} is ${doing.title.charAt(0).toLowerCase() + doing.title.slice(1)}` : `${name} is beside you`), h('span', null, news ? news.title + '. ' : '', h('i', { className: 'beside-time' }, soFar(b)))),
    ...[
      news ? h('button', { className: 'solid', onclick: see }, news.cards ? 'Try them' : 'See it') : null,
      !news && note && note.folder === 'College' && !asked ? h('button', { className: 'line-button', onclick: () => questionsOn(r.title) }, 'Write me questions on this') : null,
      news
        ? null
        : h(
            'button',
            {
              className: 'quiet',
              onclick: () => {
                b.quiet = true;
                save();
                besideStrip();
                say(`Hidden until ${name} has something for you.`);
              }
            },
            'Hide'
          )
    ].filter(Boolean)
  );
}

/* ----- The page ----- */
function drawBeside(view) {
  const b = db.beside,
    back = backButton('Home', () => go('home'));
  if (b && b.ended) return drawBesideEnd(view, b, back);
  if (!b) return drawBesideStart(view, back);
  const name = besideName(b),
    ready = b.jobs.filter(j => j.state === 'ready'),
    busy = b.jobs.find(j => j.state === 'waiting'),
    news = ready.find(j => j.fresh),
    box = h('input', { placeholder: `Ask ${name}, or give ${name} something to do`, autocomplete: 'off', value: besideSay, oninput: () => (besideSay = box.value) });
  box.setAttribute('aria-label', `Say something to ${name}`);
  if (news && besideOpen === news.id) {
    delete news.fresh;
    save();
  }
  const row = j => {
    const open = besideOpen === j.id,
      canOpen = j.state === 'ready',
      word = { ready: j.fresh ? 'New' : 'Ready', waiting: j === busy && besideBusy ? 'On it now' : 'Next', stuck: 'Stuck' }[j.state],
      line = h(
        'button',
        {
          className: 'list-row' + (j.fresh ? ' now' : ''),
          disabled: !canOpen && j.state !== 'stuck',
          onclick: () => {
            if (j.state === 'stuck') {
              j.state = 'waiting';
              besideLast = 0;
              save();
              return besideWork();
            }
            delete j.fresh;
            besideOpen = open ? '' : j.id;
            save();
            draw(true);
          }
        },
        h('span', null, h('b', null, j.title), j.state === 'stuck' ? h('i', null, `${j.why} Tap to try again.`) : null),
        h('em', null, word)
      );
    if (canOpen) line.setAttribute('aria-expanded', open);
    if (!open || !canOpen) return line;
    const text = h('div', { className: 'md beside-text' });
    if (j.cards) text.append(...j.cards.map((c, i) => h('details', null, h('summary', null, `${i + 1}. ${c.q}`), h('p', null, c.a))));
    else text.innerHTML = markdown(j.text);
    const bad = (j.links || []).filter(l => !l.ok);
    return h('div', null, line, text, bad.length ? soft(`${plural(bad.length, 'link')} in this ${bad.length === 1 ? 'wasn’t' : 'weren’t'} really opened, so check before you rely on it.`) : null);
  };
  const said = b.talk.slice(-4);
  splitPage(
    view,
    { picture: `hq/desk-${seating().get(b.who) || 'w6'}.jpg`, at: '50% 60%', back, title: name, under: 'Working beside you', cls: 'beside-page' },
    h('p', { className: 'lead' }, `You’re ${b.title}`),
    h('p', { className: 'over' }, 'You’re on'),
    h('h2', { className: 'big-line' }, b.mine.now || (besideAsking ? 'Working out what’s next' : 'Whatever you like')),
    b.mine.next ? soft(`Next, ${b.mine.next.charAt(0).toLowerCase() + b.mine.next.slice(1)}`) : null,
    h(
      'div',
      { className: 'page-links' },
      b.mine.now ? h('button', { className: 'quiet', disabled: besideAsking, onclick: mineDone }, 'I’ve done that') : null,
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            const t = prompt('What are you on?', b.mine.now);
            if (t === null) return;
            b.mine.now = firstUpper(t.trim().slice(0, 120));
            save();
            draw(true);
          }
        },
        'Change it'
      )
    ),
    h('p', { className: 'over apart-top' }, `${name}’s on`),
    h('h2', { className: 'big-line' }, !canSit(besideAgent(b)) ? 'Waiting for an AI key in Settings' : busy ? busy.title : ready.length ? 'Waiting for you' : 'Getting set up'),
    h('div', { className: 'list-rows' }, ...b.jobs.filter(j => j !== busy).map(row)),
    news && besideOpen !== news.id ? h('button', { className: 'solid', onclick: () => ((besideOpen = news.id), draw()) }, news.cards ? 'Try the questions' : `See what ${name} found`) : null,
    said.length ? h('div', { className: 'beside-talk' }, ...said.map(t => h('p', { className: t.me ? 'me' : '' }, h('b', null, t.me ? 'You' : name), t.text))) : null,
    besideAsking ? h('p', { className: 'working' }, `${name} is thinking`) : null,
    besideNote ? h('p', { className: 'help-reply', role: 'status' }, besideNote) : null,
    h('form', { className: 'ask-line', onsubmit: e => (e.preventDefault(), box.blur(), askBesideMe(box.value)) }, box, h('button', { className: 'line-button' }, 'Ask')),
    h(
      'div',
      { className: 'beside-foot' },
      h('span', { className: 'beside-time' }, soFar(b)),
      h(
        'button',
        {
          onclick: () => {
            const names = db.agents.map(a => a.name),
              pick = h('select', { onchange: () => pick.value && ((b.who = pick.value), save(), draw(true)) }, h('option', { value: '' }, 'Who instead?'), ...names.filter(n => n !== b.who).map(n => h('option', { value: n }, `${callName(memberOf(n))}, ${n}`)));
            pick.setAttribute('aria-label', 'Who sits beside you instead');
            view.querySelector('.beside-foot button').replaceWith(pick);
          }
        },
        'Swap who’s here'
      ),
      h('button', { onclick: endBeside }, 'I’m done')
    )
  );
}
function drawBesideStart(view, back) {
  const box = h('textarea', {
      className: 'boxed',
      rows: 3,
      value: besideText,
      placeholder: 'Such as: I want to plan a weekend away',
      oninput: () => {
        besideText = box.value;
        if (!besideWho) people();
      }
    }),
    list = h('div', { className: 'who-list' });
  box.setAttribute('aria-label', 'What you’re working on');
  function people() {
    const best = whoSuits(besideText),
      now = besideWho || best,
      all = db.agents.map(a => a.name),
      few = [...new Set([now, best, 'Fact checker', 'Planner', 'Coder', 'Researcher'])].filter(n => all.includes(n)).slice(0, 3),
      one = n =>
        h(
          'button',
          {
            ariaPressed: String(n === now),
            onclick: () => {
              besideWho = n;
              besideEveryone = false;
              people();
            }
          },
          h('b', null, callName(memberOf(n))),
          h('span', null, DOES[n] || n)
        );
    list.replaceChildren(...(besideEveryone ? all : few).map(one), ...(besideEveryone ? [] : [h('button', { onclick: () => ((besideEveryone = true), people()) }, h('b', null, 'Someone else'), h('span', null, 'Pick from the team'))]));
  }
  people();
  const canAny = brain() || db.agents.some(a => orCan(a.ai));
  splitPage(
    view,
    { picture: 'home/beside.jpg', at: '50% 50%', back, title: 'Work beside me', under: 'You do yours, they do theirs.', cls: 'beside-page' },
    h('h2', null, 'What are you working on?'),
    box,
    soft('It doesn’t have to be a project. You can also say “work beside me on” and the rest.'),
    h('h2', null, 'Who’s beside you'),
    list,
    besideNote ? h('p', { className: 'help-reply', role: 'status' }, besideNote) : null,
    !canAny
      ? needsKey()
      : besideBusy
        ? h('div', { className: 'row' }, h('p', { className: 'working' }, 'Splitting it up between you'), h('button', { className: 'quiet', onclick: () => besideBusy && besideBusy.abort() }, 'Stop'))
        : h('div', { className: 'row' }, h('button', { className: 'solid', onclick: startBeside }, 'Start'), soft('It goes on until you stop it.'))
  );
}
function drawBesideEnd(view, b, back) {
  const ready = b.jobs.filter(j => j.state === 'ready'),
    left = [b.mine.now, b.mine.next].filter(Boolean),
    col = (title, list, none) => h('section', null, h('h2', null, title), ...(list.length ? list : [none]).map(t => h('p', null, t)));
  view.append(
    h(
      'div',
      { className: 'page wide beside-end' },
      back,
      h('h1', null, 'Done for now'),
      h('p', { className: 'lead' }, `${besideTime(b) ? firstUpper(besideTime(b)) : 'A few minutes'}, with ${besideName(b)}`),
      h('div', { className: 'end-cols' }, col('You', b.done, 'Nothing ticked off'), col(besideName(b), ready.map(j => j.title), 'Nothing finished'), col('For next time', left, 'Nothing left')),
      h('div', { className: 'row' }, h('button', { className: 'solid', onclick: saveBeside }, 'Save it to Projects'), h('button', { className: 'quiet', onclick: () => ((b.away = (b.away || 0) + Date.now() - b.ended), (b.seen = Date.now()), delete b.ended, save(), draw(), besideWork()) }, 'Keep going'), h('button', { className: 'quiet', onclick: () => closeBeside('Closed. Nothing was kept.') }, 'Just close it'))
    )
  );
}

/* ----- Said or typed, for all three ----- */
function helpCommand(c) {
  let m;
  if (/^(?:please )?(?:open |show )?(?:me )?(?:grade|mark) (?:it|this|my (?:work|assignment|project|essay|report|site|website))$/i.test(c)) {
    go('grade');
    return '';
  }
  if ((m = c.match(/^(?:grade|mark)\s+(https?:\/\/\S+)$/i))) {
    gradeText(m[1]);
    return '';
  }
  if (/^(?:show (?:it|you|homebase) (?:the|my|an|this) error|(?:i have|i've got|i got) an error|(?:help me )?fix (?:this|my|the|an) error|read (?:this|my) error)$/i.test(c)) {
    go('error', errorsShown()[0] && fault.shotOf === errorsShown()[0].id ? fault.shotOf : '');
    return '';
  }
  if ((m = c.match(/^(?:come )?work (?:beside|with|alongside) me(?: (?:on|while i|to)\s+(.+))?$/i))) {
    if (nowBeside()) {
      go('beside');
      return m[1] ? `${besideName(nowBeside())} is already beside you. Say you're done first.` : '';
    }
    besideText = m[1] ? firstUpper(m[1]) : besideText;
    if (db.beside) db.beside = null;
    go('beside');
    if (m[1] && (brain() || orCan(memberOf(whoSuits(m[1])).ai))) startBeside();
    return '';
  }
  return null;
}
// If Homebase was closed half way through a job, that job is still waiting, so it carries on
setTimeout(besideWork, 6000);
