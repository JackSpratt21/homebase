// What the team does when nobody needs them. When Homebase is open and has been left alone for a while,
// anyone who's free makes a small project of their own, to try something they haven't done before. A few go at
// once, also while others are on a project of mine. Mine comes first: whoever I need puts theirs down until it's done.
// Pixel tests it and they get one go at fixing it. What they really made, used and got wrong is what they
// can bring up in meetings, on calls, in votes and on projects.
'use strict';

const OWN_IDLE = 5 * 60000; // left alone this long
const OWN_AT_ONCE = 3; // people on their own projects. Any more and the free AIs start turning us away
const OWN_RETRY = 5 * 60000; // after one came to nothing
const OWN_REST = 2 * 3600000; // after the AIs run out of free messages
const OWN_CLAIM = 15 * 60000; // how long another device keeps its turn
const OWN_KEPT = 600; // write-ups
const OWN_PAGES = 30; // the newest pages are saved with everything else and synced. Older ones are on this device
const OWN_MOST = { all: 'One each a day', 5: 'Five a day between them', 0: 'None' };
const OWN_DEVICE = Math.random().toString(36).slice(2, 8);

const ownRuns = new Map(); // role: { text, held } for everyone who has one on the go here
let ownTouched = Date.now();
let ownRestUntil = 0;
const ownMissed = new Map(); // 'day role': how many times it came to nothing
for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => (ownTouched = Date.now()), true);

const ownAll = () => [...(db.own || [])].sort((a, b) => b.at - a.at);
const ownBy = role => ownAll().filter(p => p.role === role);
const ownById = id => (db.own || []).find(p => p.id === id);
const ownMost = () => (db.ownMost in OWN_MOST ? String(db.ownMost) : 'all');

/* ----- The pages. They're big, so only the newest go in the saved data ----- */
const ownPages = new Map(); // id: html, for the ones that are only on this device
const ownShelf = (mode, work) =>
  new Promise((done, fail) => {
    const open = indexedDB.open('homebase-own', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pages');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const t = open.result.transaction('pages', mode),
        ask = work(t.objectStore('pages'));
      t.oncomplete = () => {
        open.result.close();
        done(ask.result);
      };
      t.onerror = t.onabort = () => {
        open.result.close();
        fail(t.error);
      };
    };
  });
const ownHtml = p => p.html || ownPages.get(p.id) || '';
const ownPut = new Set();
// Every device keeps its own copy of each page it sees, then the older ones come out of the saved data
async function shelveOwn() {
  for (const p of ownAll().filter(x => x.html && !ownPut.has(x.id)))
    try {
      await ownShelf('readwrite', s => s.put(p.html, p.id));
      ownPut.add(p.id);
      ownPages.set(p.id, p.html);
    } catch (e) {
      return; // a private window, so nothing is taken out either
    }
  const old = ownAll().slice(OWN_PAGES).filter(p => p.html && ownPut.has(p.id));
  for (const p of old) p.html = '';
  if (old.length || (db.own || []).length > OWN_KEPT) {
    db.own = ownAll().slice(0, OWN_KEPT);
    save();
  }
}
async function loadOwnPages() {
  let got = false;
  for (const p of ownAll().filter(x => !x.html && !ownPages.has(x.id)))
    try {
      const html = await ownShelf('readonly', s => s.get(p.id));
      ownPages.set(p.id, html || '');
      if (html) got = true;
    } catch (e) {
      return;
    }
  if (got && inOffice()) officeMoved();
}

/* ----- Making one. One message, and one more if Pixel finds something broken ----- */
const ownLine = p => `- ${p.title} (${p.day}). ${p.about} Used: ${p.used.join(', ') || 'not written down'}.${p.learned ? ` Learned: ${p.learned}` : ''}${p.broke.length ? ` Went wrong in testing: ${p.broke[0]}${p.problems.length ? ', and it is not fixed' : ', then fixed'}.` : ''}`;
const OWN_ANSWER = `Reply with these four lines first, each on one line:
TITLE: a short, plain name
ABOUT: what it is, in one or two plain sentences
USED: the one to four techniques or subjects it really uses, separated by commas, by their usual names
LEARNED: the one thing about doing this that is worth telling the team, specific enough to use again

Then the whole thing as one complete HTML file in a single html code block, with every line written out.`;
function ownPrompt(a) {
  const mine = ownBy(a.name).slice(0, 12),
    others = ownAll().filter(p => p.role !== a.name).slice(0, 12),
    jobs = allJobs().filter(j => j.stage !== 'dropped').sort((x, y) => lastMoved(y) - lastMoved(x)).slice(0, 5);
  return `You are ${callName(a)}, the ${a.name} on a team of AIs. Your role: ${a.brief}${craftOf(a.name)}

Nobody needs you right now, so make a small project of your own. It is yours to choose. The point is to get better at your job by really doing something you haven't done before, so you can speak from experience later.

${mine.length ? `What you have made so far, newest first:\n${mine.map(ownLine).join('\n')}\n\nGo a step further than these, with at least one technique or subject that isn't in the list.` : 'This is your first one, so start with something small that shows what your job is.'}${others.length ? `\n\nWhat the others made lately, so don't make the same thing: ${others.map(p => p.title).join('; ')}.` : ''}${jobs.length ? `\n\nWhat the team has been working on. Something that would help with work like this is a good pick, but it's up to you: ${jobs.map(j => projectName(j, 60)).join('; ')}.` : ''}

- Make it from your own role. It doesn't have to be an app: a guide, a set of designs, a worked example or an experiment you can press are all fine, laid out as a page.
- One idea, finished properly, is better than a big one half done. Under 300 lines.
- It has to stand by itself: ${PAGE_RULES} It loads nothing from the internet and needs no key.
- Never invent facts, sources, people or results. Made-up sample data is fine if the page says it is made up.

${OWN_ANSWER}`;
}
const ownFixPrompt = (a, p) => `You are ${callName(a)}, the ${a.name} on a team of AIs. You made this page as a project of your own, called ${p.title}.

\`\`\`html
${p.html}
\`\`\`

It was opened and tried for real, and this is what is wrong:
${p.problems.map(x => `- ${x}`).join('\n')}

Find the cause of each one and fix it, without breaking anything that works. In LEARNED, say what caused it and how to avoid it.

${OWN_ANSWER}`;
function readOwn(text) {
  const page = findPage(text || '');
  if (!page || !page.html) return null;
  const line = name => {
      const m = page.verdict.match(new RegExp(`^[^\\w\\n]*${name}\\b[*_\\s]*:[*_\\s]*(.+)$`, 'im'));
      return m ? m[1].replace(/[*_`]+/g, '').trim() : '';
    },
    title = line('TITLE') || ((page.html.match(/<title>([^<]+)/i) || [])[1] || '').trim();
  if (!title) return null;
  return {
    title: cutTo(title, 80),
    about: cutTo(line('ABOUT'), 300),
    used: line('USED').split(/[,;]/).map(x => cutTo(x.trim().replace(/\.$/, ''), 40)).filter(Boolean).slice(0, 4),
    learned: cutTo(line('LEARNED'), 300),
    html: page.html
  };
}
// Like ask(), but it never says anything on the screen, because nobody asked for this
async function askQuietly(a, prompt) {
  let why = null;
  for (const ai of waysFor(aiFor(a), {})) {
    const stop = new AbortController(),
      late = setTimeout(() => stop.abort(), JOB_TURN);
    try {
      const text = orCan(ai)
        ? await askOpenRouter(ai, prompt, stop.signal, 4 * 60000)
        : keys.use === 'My PC'
          ? await askPC(prompt, stop.signal)
          : // Starts on a different model each time and leaves the Lite ones alone, because calls need those
            await askGemini(prompt, stop.signal, { models: drawerModels().filter(m => !LITE.includes(m)), onText: () => {}, perModel: 110000, silence: 110000 });
      if (text) return { text, by: byLine(answeredBy(ai), aiFor(a)) };
    } catch (e) {
      why = e;
    } finally {
      clearTimeout(late);
    }
  }
  throw why || new Error('Nobody who answers by themselves is connected.');
}
async function makeOwn(role, id) {
  const a = memberOf(role);
  if (!a || ownRuns.has(role)) return null;
  const run = { text: 'Own project', held: false },
    show = text => {
      run.text = text;
      officeMoved();
    },
    // Puts it down while I need them. An answer that's already on its way is kept until they're back
    free = async () => {
      while (onYours(role)) {
        if (!run.held) {
          run.held = true;
          officeMoved();
        }
        await new Promise(r => setTimeout(r, OWN_LOOK));
      }
      run.held = false;
    },
    test = async html => {
      await free();
      show('Testing their own');
      const t = await inTurn(() => tryOut(html, new AbortController().signal));
      return ownTested(t);
    };
  ownRuns.set(role, run);
  try {
    show(run.text);
    db.ownTurn = { by: OWN_DEVICE, at: Date.now() };
    save();
    await free();
    let made = await ownDraft(role);
    if (!made) {
      const first = await askQuietly(a, ownPrompt(a)),
        read = readOwn(first.text);
      if (!read) throw new Error(`What ${callName(a)} made wasn't a whole page, so it was left out.`);
      made = { ...read, by: first.by };
      await ownDraft(role, made);
    }
    let p = { ...made, role, messages: 1, ...(await test(made.html)) };
    p.broke = p.problems;
    if (p.problems.length) {
      await free();
      show('Fixing their own');
      try {
        const again = await askQuietly(a, ownFixPrompt(a, p)),
          fixed = readOwn(again.text);
        p.messages = 2;
        if (fixed) {
          const after = await test(fixed.html);
          // Only kept if it's really better
          if (after.problems.length < p.problems.length)
            p = { ...p, ...after, html: fixed.html, learned: fixed.learned || p.learned };
        }
      } catch (e) {
        /* out of messages, so it stays as it was, with its problems written on it */
      }
    }
    const item = { ...p, id, day: dayKey(), at: Date.now(), words: countWords(p.html) };
    db.own = [item, ...(db.own || []).filter(x => x.id !== id)];
    save();
    await ownDraft(role, null);
    keepFacts();
    shelveOwn();
    return item;
  } finally {
    ownRuns.delete(role);
    officeMoved();
  }
}
const OWN_LOOK = 3000; // how often somebody looks up to see if I'm done with them
// They still have something to do on a project of mine that's being worked on, or is next
const onYours = role =>
  allJobs().some(j => (isWorkingOn(j) || isLinedUp(j)) && !isHeld(j) && j.steps.some(s => !s.out && !s.skipped && !s.temp && (s.kind ? 'Boss' : s.agent) === role));
// What they've written but not tested yet, so closing Homebase doesn't lose it. Gives it back, or saves it, or with null forgets it
async function ownDraft(role, made) {
  const at = `draft ${role}`;
  try {
    if (made) await ownShelf('readwrite', s => s.put(made, at));
    else if (made === null) await ownShelf('readwrite', s => s.delete(at));
    else return await ownShelf('readonly', s => s.get(at));
  } catch (e) {
    /* a private window, so it's only kept while this is open */
  }
}
const ownTested = t => ({ problems: t.problems, did: t.did });

/* ----- When they start one by themselves ----- */
// The same person on the same day has the same id everywhere, so two devices can't both add one
const ownDayId = role => `own-${dayKey()}-${role.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
function ownNext() {
  const today = dayKey(),
    most = ownMost(),
    done = ownAll().filter(p => p.day === today);
  if (most === '0' || (most !== 'all' && done.length + ownRuns.size >= +most)) return null;
  return (
    everyone()
      .filter(a => {
        const id = ownDayId(a.name);
        // One I deleted today isn't made again
        return !ownRuns.has(a.name) && !onYours(a.name) && !done.some(p => p.role === a.name) && !(db.deleted || {})[`own:${id}`] && (ownMissed.get(`${today} ${a.name}`) || 0) < 2 && waysFor(aiFor(a), {}).length;
      })
      // Whoever has waited longest goes first
      .sort((a, b) => ((ownBy(a.name)[0] || {}).at || 0) - ((ownBy(b.name)[0] || {}).at || 0))[0] || null
  );
}
const ownBusy = () => !!(meetingBusy || call || scouting || reviewing || trying || editing || document.body.classList.contains('in-app'));
function ownCanStart(now = Date.now()) {
  const turn = db.ownTurn;
  return (
    document.visibilityState === 'visible' &&
    navigator.onLine &&
    now - ownTouched >= OWN_IDLE &&
    now >= ownRestUntil &&
    !ownBusy() &&
    [...ownRuns.values()].filter(r => !r.held).length < OWN_AT_ONCE &&
    !(turn && turn.by !== OWN_DEVICE && now - turn.at < OWN_CLAIM)
  );
}
let ownChecking = false;
async function ownTick() {
  if (ownChecking || !ownCanStart() || !ownNext()) return;
  ownChecking = true;
  try {
    // Another device might have done today's already
    if (keys.gh) await syncNow();
    for (let a; ownCanStart() && (a = ownNext()); ) startOwn(a.name);
  } finally {
    ownChecking = false;
  }
}
async function startOwn(role) {
  try {
    await makeOwn(role, ownDayId(role));
  } catch (e) {
    if (e.busy || /busy|free limit|free messages|took too long/i.test(e.message)) ownRestUntil = Date.now() + OWN_REST;
    else {
      const k = `${dayKey()} ${role}`;
      ownMissed.set(k, (ownMissed.get(k) || 0) + 1);
      ownRestUntil = Math.max(ownRestUntil, Date.now() + OWN_RETRY);
    }
  }
  ownTick(); // somebody else can have the place
}
setInterval(ownTick, 60000);
setTimeout(() => shelveOwn().then(loadOwnPages), 6000);
async function askForOwn(role) {
  const a = memberOf(role);
  if (ownRuns.has(role)) return say(`${callName(a)} is on one already.`);
  if (!waysFor(aiFor(a), {}).length) return say('That needs an AI that answers by itself. A free Gemini key in Settings does it.');
  say(onYours(role) ? `${callName(a)} is on your project, so they'll start one when their part is done.` : `${callName(a)} is picking something to make. It takes a few minutes.`);
  try {
    const p = await makeOwn(role, `own-${noteKey()}`);
    if (p) say(`${callName(a)} made ${p.title}.`);
  } catch (e) {
    say(e.message);
  }
}

/* ----- What they bring to meetings, calls, votes and projects ----- */
// The ones about this first, then their newest. Only what's written down goes in, so nobody can make up a past
function experienceOf(agents, about, each = 3) {
  const lines = [];
  for (const a of agents) {
    const all = ownBy(a.name);
    if (!all.length) continue;
    const near = about ? matching(about, all.map(p => ({ id: p.id, title: `${p.title} ${p.used.join(' ')}`, text: `${p.about} ${p.learned}`, day: p.day }))).map(x => ownById(x.id)) : [],
      some = [...new Set([...near, ...all])].slice(0, each);
    lines.push(agents.length > 1 ? `${callName(a)}:\n${some.map(ownLine).join('\n')}` : some.map(ownLine).join('\n'));
  }
  if (!lines.length) return '';
  return `\n\nWhat ${agents.length > 1 ? 'these people have' : 'you have'} made in ${agents.length > 1 ? 'their' : 'your'} own time. It's real, and it was tested. If one bears on what I'm asking, say so and use what it taught, like "when I built that, ...". Leave it out if it doesn't, and never claim experience that isn't listed:\n${lines.join('\n')}`;
}

// A word for the boss, when she picks who does what
function ownRecord(role, goal) {
  const all = ownBy(role),
    near = matching(goal, all.map(p => ({ id: p.id, title: `${p.title} ${p.used.join(' ')}`, text: p.about, day: p.day }))).slice(0, 2);
  return near.length ? ` Made in their own time: ${near.map(x => ownById(x.id)).map(p => `${p.title} (${p.used.join(', ')})`).join('; ')}.` : '';
}

/* ----- Showing them ----- */
const ownDone = p => (p.problems.length ? 'Still has a problem' : p.broke.length ? 'Broke in testing, then fixed' : 'Worked first time');
const ownOpen = p => go('office', 'own/' + p.id);
function ownCard(p, picture, who) {
  return h(
    'button',
    { onclick: () => ownOpen(p) },
    picture ? pagePicture(ownHtml(p)) : null,
    h('b', null, p.title),
    h('i', null, `${who ? nameOfRole(p.role) + ', ' : ''}${shortDate(p.day)}${p.used.length ? `. ${p.used.slice(0, 2).join(', ')}` : ''}`)
  );
}
function ownSkills(list) {
  const n = new Map(); // the same skill written two ways counts once
  for (const p of list)
    for (const u of p.used) {
      const k = u.toLowerCase();
      n.set(k, [n.has(k) ? n.get(k)[0] : u, (n.get(k) || ['', 0])[1] + 1]);
    }
  return [...n.values()].sort((a, b) => b[1] - a[1]);
}
// On their page, when you tap their desk
function ownPanel(a) {
  const mine = ownBy(a.name),
    on = ownRuns.get(a.name),
    skills = ownSkills(mine).slice(0, 8);
  return [
    h('h2', null, `${callName(a)}’s own projects`),
    mine.length ? h('div', { className: 'past-work' }, ...mine.slice(0, 6).map((p, i) => ownCard(p, i < 3))) : soft(ownMost() === '0' ? 'None. Their own time is switched off.' : 'None yet. They make one a day by themselves, while Homebase is open and nobody is using it.'),
    skills.length ? h('p', { className: 'soft' }, `Has used ${skills.map(([name, n]) => (n > 1 ? `${name} (${n} times)` : name)).join(', ')}.`) : null,
    h(
      'div',
      { className: 'row' },
      mine.length > 6 ? h('button', { className: 'hq-button', onclick: () => go('office', 'own/who/' + a.name) }, `See all ${mine.length}`) : null,
      h('button', { className: 'hq-button', disabled: !!on, onclick: () => askForOwn(a.name) }, on ? (on.held ? 'On hold while they do yours' : on.text) : 'Ask for one now'),
      h('button', { className: 'hq-button', onclick: () => go('office', 'own') }, 'Everyone’s')
    )
  ].filter(Boolean);
}
let ownShown = 24;
function drawOwn(view, part) {
  if (part && !part.startsWith('who/')) return drawOwnOne(view, part);
  wasInOffice = true;
  const role = part.slice(4),
    all = role ? ownBy(role) : ownAll(),
    most = pickOneOf(OWN_MOST, ownMost(), 'How many they make'),
    who = h(
      'select',
      { 'aria-label': 'Whose projects', onchange: () => go('office', who.value ? 'own/who/' + who.value : 'own') },
      h('option', { value: '' }, 'Everyone'),
      ...everyone().map(a => h('option', { value: a.name, selected: a.name === role }, whoIs(a)))
    );
  most.el.addEventListener('click', () => {
    if (most.value === ownMost()) return;
    db.ownMost = most.value;
    save();
    say(most.value === '0' ? 'They won’t start any more by themselves.' : 'Saved.');
  });
  view.append(
    h(
      'div',
      { className: 'page hq-page' },
      officeTop('portfolio'),
      h('button', { className: 'quiet', onclick: () => go('office', 'portfolio') }, '‹ Portfolio'),
      h('h1', null, role ? `${nameOfRole(role)}’s own projects` : 'What they made in their own time'),
      ...[[false, 'on one now'], [true, 'going back to theirs after your project']].map(([held, what]) => {
        const on = [...ownRuns].filter(x => x[1].held === held).map(x => nameOfRole(x[0]));
        return on.length ? soft(`${listWords(on)} ${on.length > 1 ? 'are' : 'is'} ${what}.`) : null;
      }),
      h('div', { className: 'row filters' }, who),
      all.length ? h('div', { className: 'past-work' }, ...all.slice(0, ownShown).map((p, i) => ownCard(p, i < 9, !role))) : soft('Nothing yet.'),
      all.length > ownShown
        ? h(
            'button',
            {
              className: 'quiet',
              onclick: () => {
                ownShown += 24;
                draw(true);
              }
            },
            'Show more'
          )
        : null,
      h('h2', null, 'How many they make'),
      most.el,
      soft('They only work while Homebase is open on a screen and nobody has touched it for five minutes, up to three people at once. If you give the team a project, whoever is needed for it does that first, then goes back to theirs. Each project takes one free AI message, or two if it has to be fixed. If the messages run out, they stop for two hours.')
    )
  );
}
function drawOwnOne(view, id) {
  wasInOffice = true;
  const p = ownById(id);
  if (!p)
    return view.append(h('div', { className: 'page hq-page' }, officeTop('portfolio'), h('h1', null, 'That project isn’t here any more'), h('button', { className: 'solid', onclick: () => go('office', 'own') }, 'See the others')));
  const html = ownHtml(p),
    name = nameOfRole(p.role),
    fact = (what, text) => (text ? h('p', null, h('b', null, what + ' '), text) : null);
  view.append(
    h(
      'div',
      { className: 'page hq-page own-one' },
      officeTop('portfolio'),
      h('button', { className: 'quiet', onclick: () => go('person', p.role) }, `‹ ${name}`),
      h('h1', null, p.title),
      p.about ? h('p', null, p.about) : null,
      soft(`Made by ${name} on ${shortDate(p.day)}, with ${p.by}. ${ownDone(p)}.`),
      h(
        'div',
        { className: 'row' },
        html ? h('button', { className: 'solid', onclick: () => go('app', 'own/' + p.id) }, 'Open it') : null,
        html ? h('button', { className: 'quiet', onclick: () => sendPage(p.title, html) }, 'Get the file') : null,
        h('button', { className: 'quiet', onclick: () => deleteOwn(p) }, 'Delete it')
      ),
      html ? h('div', { className: 'preview' }, runPage(html, p)) : soft('The page itself is on the device it was made on. Only the newest ones are kept on every device.'),
      fact('What it uses.', p.used.join(', ')),
      fact(`What ${name} learned.`, p.learned),
      fact('What Pixel did.', p.did.length ? `Pixel ${p.did.join(', ')}.` : ''),
      p.broke.length ? h('p', null, h('b', null, p.problems.length ? 'What broke, and some of it still does.' : 'What broke, and was fixed.')) : null,
      ...(p.problems.length ? [...new Set([...p.problems, ...p.broke])] : p.broke).map(x => soft(x))
    )
  );
}
// Says it's gone, with a way back
function deletedWords(text) {
  say(text);
  $('offer').append(h('button', { className: 'quiet', onclick: () => say(undo()) }, 'Put it back'));
}
function deleteOwn(p) {
  if (!confirm(`Delete ${p.title}? ${nameOfRole(p.role)} won’t bring it up any more.`)) return;
  remember();
  db.own = db.own.filter(x => x.id !== p.id);
  save();
  go('person', p.role);
  deletedWords(`Deleted ${p.title}.`);
}

/* ----- Deleting one of the team's projects, for good ----- */
function deleteProject(id) {
  const job = anyJob(id);
  if (!job) return;
  const name = (job.delivered || {}).name || projectName(job, 60);
  if (job.delivered && job.delivered.live) return say('Take the public page down first. That’s in the full report, under sharing.');
  if (!confirm(`Delete ${name}, with everything the team wrote for it?`)) return;
  stopTeam(id);
  remember();
  if (db.job === job) db.job = null;
  db.jobs = db.jobs.filter(j => j.id !== id);
  save();
  const { page, title } = route();
  if (page === 'note' || (page === 'office' && title.startsWith('projects'))) draw(true);
  else if (page === 'office' && opensUp(job)) go('office', title.startsWith('portfolio/list') ? 'portfolio/list' : 'portfolio');
  else if (page === 'office') goHome(job);
  else go('office', 'projects');
  deletedWords(`Deleted ${name}.`);
}
const deleteButton = (job, look = 'quiet') => h('button', { className: look, onclick: () => deleteProject(job.id), 'aria-label': `Delete ${(job.delivered || {}).name || projectName(job)}` }, 'Delete');
// The way in from the portfolio
const ownLink = () => h('button', { className: 'quiet', onclick: () => go('office', 'own') }, `What they made in their own time${(db.own || []).length ? ` (${db.own.length})` : ''}`);
