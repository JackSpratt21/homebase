// How the team gets better. After a project Gemma writes one report: what worked, what went wrong and why,
// and how each person did. That's one message. Lessons from it go into later jobs by themselves.
// Anything that changes a person (their instructions, their role, somebody new) waits for my yes.
'use strict';

const LESSONS_KEPT = 120;
const inList = (list, id) => (db[list] || []).find(x => x.id === id);
const newItem = (list, x) => {
  const item = { id: noteKey(), day: dayKey(), ...x };
  db[list] = [item, ...(db[list] || [])];
  return item;
};

/* ----- Lessons ----- */
const sameThing = (a, b) => {
  const x = keyWords(a),
    y = keyWords(b),
    both = [...x].filter(w => y.has(w)).length;
  return both && both / Math.min(x.size, y.size) > 0.7;
};
function addLesson(role, text, from) {
  const old = (db.lessons || []).find(l => l.role === role && sameThing(l.text, text));
  // Learning the same thing twice makes it count for more, not appear twice
  if (old) old.times = (old.times || 1) + 1;
  else newItem('lessons', { role, text: cutTo(text, 240), from });
  db.lessons = db.lessons.slice(0, LESSONS_KEPT);
}
const lessonsOf = role => (db.lessons || []).filter(l => l.role === role && !l.off);
// The few that fit this job, for this person. They go in with the turn, so they cost nothing extra
function learnedFor(role, goal) {
  const all = [...lessonsOf(role), ...lessonsOf('Everyone')];
  if (!all.length) return '';
  const near = matching(goal, all.map(l => ({ id: l.id, title: '', text: l.text, day: l.day }))).map(x => x.id),
    rank = l => (l.times || 1) * 2 + (near.includes(l.id) ? 5 : 0) + (l.role === role ? 1 : 0),
    best = all.sort((a, b) => rank(b) - rank(a) || b.day.localeCompare(a.day)).slice(0, 5);
  return `\nWhat the team learned on earlier projects, so use what fits:\n${best.map(l => `- ${l.text}`).join('\n')}`;
}

/* ----- Ways of working that went well ----- */
function playbookFrom(job, title, when) {
  const steps = job.steps.filter(s => !s.kind && !s.fix && !s.from && !s.outside && s.out && !s.skipped).map(s => ({ role: s.agent, task: short(s.task, 160), round: s.round, ...(s.temp && { knows: s.brief }) }));
  if (!steps.length) return null;
  return newItem('playbooks', { title: cutTo(title, 70), when: cutTo(when || job.goal.split('\n')[0], 200), type: job.type, steps, from: job.id });
}
const playbookFor = goal => {
  const all = db.playbooks || [];
  return matching(goal, all.map(p => ({ id: p.id, title: p.title, text: p.when, day: p.day })))[0];
};
function playbookPrompt(job) {
  const p = inList('playbooks', job.playbook) || inList('playbooks', (playbookFor(job.goal) || {}).id);
  return p ? `\n\nA way of working that went well before, on ${p.title} (${p.when}):\n${p.steps.map(s => `${s.round}. ${s.role}: ${s.task}`).join('\n')}\n${job.playbook ? 'I want this one used, changed to fit the job.' : 'Use its shape if it suits this job.'}` : '';
}
const TEMPLATES = {
  'A website': 'A website about \nWho it is for: \nIt has to have: \nIt should look: ',
  'A game': 'A game where you \nHow you win or lose: \nControls that work by touch and keyboard. \nKeep the best score on the device.',
  'A study tool': 'Something to help me learn \nWhat I find hard about it: \nIt should ask me things and show me what I got wrong.',
  'Research': 'Find out \nWhat I will use it for: \nI want the best options compared, with the case against each one and where it came from.'
};
function startersRow(goal, type) {
  const use = text => {
      goal.value = text;
      goal.dispatchEvent(new Event('input'));
      goal.focus();
    },
    ways = (db.playbooks || []).slice(0, 6);
  return h(
    'div',
    { className: 'starters' },
    ...Object.entries(TEMPLATES).map(([name, text]) =>
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            use(text);
            type.value = name === 'Research' ? 'answer' : 'app';
          }
        },
        name
      )
    ),
    ways.length
      ? h(
          'select',
          {
            'aria-label': 'Use a way that worked before',
            onchange: e => {
              db.jobFrom = { ...(db.jobFrom || {}), playbook: e.target.value || undefined };
              save();
            }
          },
          h('option', { value: '' }, 'A way that worked before'),
          ...ways.map(p => h('option', { value: p.id, selected: (db.jobFrom || {}).playbook === p.id }, p.title))
        )
      : null
  );
}

/* ----- The report. One message, after a project is finished ----- */
let reviewing = '';
const factsFor = job =>
  [
    `The job: ${job.goal}`,
    `The turns:\n${job.steps
      .filter(s => s.kind !== 'plan')
      .map(s => {
        const m = marksIn(s.out || '');
        return `- ${s.agent}${s.temp ? ' (brought in for this)' : ''}: ${short(taskOf(s), 200)}. ${s.skipped ? 'Skipped.' : !s.out ? 'Not done.' : `Done by ${s.by || s.ai}. ${short(withoutMarks(wordsOf(s.out)).replace(/\s+/g, ' '), 500)}`}${m.sure ? ` They were ${m.sure.level} on how sure.` : ''}${m.challenges.map(c => ` Challenged the ${c.to}: ${short(c.text, 200)}.`).join('')}`;
      })
      .join('\n')}`,
    `Real tests of the page:\n${(job.tests || []).map((t, i) => `- Test ${i + 1}: ${t.problems.length ? t.problems.join('; ') : 'nothing broke'}`).join('\n') || '- none'}`,
    `Against what I asked:\n${checksOf(job).map(c => `- ${c.what}: ${c.is}`).join('\n') || '- nobody checked'}`,
    `What I did:\n${(job.log || []).filter(x => x.text.startsWith('You ')).map(x => `- ${x.text}`).join('\n') || '- nothing'}`
  ].join('\n\n');
function reviewPrompt(job) {
  const roles = [...new Set(job.steps.filter(s => s.out && !s.kind && memberOf(s.agent)).map(s => s.agent))],
    goals = roles.map(r => [r, growthOf(r).goal]).filter(x => x[1]);
  return `You are ${callName(db.boss)}, the boss of a team of AIs, and you run it like a football manager: straight, fair and specific. This project just finished. Write your report on how the team did, only from the facts below. Judge the work, never guess at anything that isn't here, and don't praise for the sake of it. Not being used is never a fault.

${factsFor(job)}

The team: ${db.agents.map(a => `${a.name}: ${a.brief}`).join('\n')}
${goals.length ? `\nWhat they were working on:\n${goals.map(([r, g]) => `- ${r}: ${g}`).join('\n')}\n` : ''}${(db.lessons || []).length ? `\nLessons we already have, so don't repeat them:\n${db.lessons.slice(0, 25).map(l => `- ${l.role}: ${l.text}`).join('\n')}\n` : ''}
Reply with JSON only:
{"worked": ["up to 3 things that went well, with the evidence"],
"failed": [{"what": "what went wrong", "cause": "the real reason, or 'not clear'"}],
"people": [{"role": "one of: ${roles.join(', ')}", "well": "what they did well, with an example, or ''", "improve": "what was not good enough and what good would look like, or ''", "goal": "the one thing to work on next, or ''", "met": true}],
"lessons": [{"role": "a role, or Everyone", "text": "one short instruction that would have made this project better and helps others too"}],
"mine": "one short thing you would do differently as the manager next time: who you picked, what you asked, or the order",
"change": null, "recruit": null, "promote": null, "playbook": null}
At most 4 lessons, and none if nothing was learned. "met" is only for people who had something they were working on.
Leave the last four as null unless the facts here really call for them:
"change": {"role": "...", "brief": "their whole new brief, under 60 words", "why": "what in this project shows it is needed"}
"recruit": {"role": "a new permanent role", "why": "the gap", "cover": "why nobody we have can cover it", "temp": "why somebody brought in for one project isn't enough", "overlap": "whose work it touches", "against": "the case against", "brief": "their instructions, under 60 words"}
"promote": {"role": "...", "title": "such as Senior coder", "why": "the evidence", "does": "what more they would take on"}
"playbook": {"title": "short name", "when": "the sort of job this way of working suits"}, only if it went well enough to copy`;
}
const textBit = (x, n) => (typeof x === 'string' ? cutTo(x.trim(), n) : '');
async function reviewProject(id) {
  const job = anyJob(id);
  if (!job || reviewing) return;
  reviewing = id;
  officeMoved();
  const redraw = () => {
    if (inOffice() || route().page === 'team') draw(true);
  };
  redraw();
  try {
    let r;
    if (keys.gemini) r = await askJson(reviewPrompt(job), new AbortController().signal);
    else r = JSON.parse(((await ask(reviewPrompt(job), new AbortController().signal, standsIn() || 'Gemini')).match(/\{[\s\S]*\}/) || ['null'])[0]);
    if (!r) throw new Error('Gemma sent back a muddled report. Try again.');
    takeReview(id, r);
    say(`${callName(db.boss)} has written the report on ${(job.delivered || {}).name || projectName(job)}.`);
  } catch (e) {
    say(e instanceof SyntaxError ? 'Gemma sent back a muddled report. Try again.' : e.message);
  }
  reviewing = '';
  redraw();
}
function takeReview(id, r) {
  const job = anyJob(id),
    list = x => (Array.isArray(x) ? x : []),
    role = x => (roleCalled(String(x || '')) || {}).name,
    did = new Set(job.steps.filter(s => s.out).map(s => (s.kind ? 'Boss' : s.agent)));
  if (!job) return;
  job.review = {
    day: dayKey(),
    worked: list(r.worked).map(x => textBit(x, 240)).filter(Boolean).slice(0, 3),
    failed: list(r.failed).map(x => ({ what: textBit(x && x.what, 200), cause: textBit(x && x.cause, 200) })).filter(x => x.what).slice(0, 4),
    people: list(r.people).map(p => ({ role: role(p && p.role), well: textBit(p.well, 240), improve: textBit(p.improve, 240), goal: textBit(p.goal, 160), met: p.met === true })).filter(p => p.role && did.has(p.role)),
    mine: textBit(r.mine, 240)
  };
  for (const l of list(r.lessons).slice(0, 4)) if (l && textBit(l.text, 240)) addLesson(role(l.role) || 'Everyone', textBit(l.text, 240), id);
  if (job.review.mine) addLesson('Boss', job.review.mine, id);
  const offer = x => {
    const old = (db.proposals || []).find(p => p.kind === x.kind && p.role === x.role && p.state === 'new');
    // Asked for again before I answered, so it's the newer version that waits, with a count
    if (old) Object.assign(old, x, { times: (old.times || 1) + 1 });
    else newItem('proposals', { state: 'new', from: id, ...x });
  };
  const c = r.change,
    who = c && role(c.role);
  if (who && textBit(c.brief, 600) && c.brief.trim() !== memberOf(who).brief) offer({ kind: 'brief', role: who, brief: textBit(c.brief, 600), why: textBit(c.why, 300) });
  const n = r.recruit;
  if (n && textBit(n.role, 40) && textBit(n.brief, 600) && !role(n.role)) offer({ kind: 'recruit', role: textBit(n.role, 40).replace(/[:()*]/g, ''), brief: textBit(n.brief, 600), why: textBit(n.why, 300), cover: textBit(n.cover, 300), temp: textBit(n.temp, 300), overlap: textBit(n.overlap, 200), against: textBit(n.against, 300) });
  const p = r.promote,
    up = p && role(p.role);
  if (up && up !== 'Boss' && textBit(p.title, 40)) offer({ kind: 'promote', role: up, title: textBit(p.title, 40), why: textBit(p.why, 300), does: textBit(p.does, 300) });
  if (r.playbook && textBit(r.playbook.title, 70) && !problemsWith(job).length && !(db.playbooks || []).some(x => x.from === id)) playbookFrom(job, textBit(r.playbook.title, 70), textBit(r.playbook.when, 200));
  logJob(job, 'Boss wrote the report on how the team did');
  save();
}

/* ----- One person's record, put together from the reports ----- */
function growthOf(role) {
  const all = allJobs()
    .filter(j => j.review)
    .map(j => ({ j, p: j.review.people.find(x => x.role === role) }))
    .filter(x => x.p)
    .sort((a, b) => b.j.review.day.localeCompare(a.j.review.day) || lastMoved(b.j) - lastMoved(a.j));
  return { all, goal: (all.find(x => x.p.goal) || { p: {} }).p.goal || '', met: all.filter(x => x.p.met).length, good: all.filter(x => x.p.well), improve: all.filter(x => x.p.improve) };
}
// How projects with this person went, before and after a moment
function resultsAround(role, at) {
  const count = list => ({ n: list.length, clean: list.filter(j => j.tests[0] && !j.tests[0].problems.length).length }),
    done = allJobs().filter(j => (j.tests || []).length && !openStep(j) && j.steps.some(s => s.agent === role && s.out));
  return { before: count(done.filter(j => (j.at || 0) < at)), after: count(done.filter(j => (j.at || 0) >= at)) };
}
const briefHistory = role => (db.proposals || []).filter(p => p.kind === 'brief' && p.role === role && p.was !== undefined).sort((a, b) => b.at - a.at);
function setBrief(p) {
  const a = memberOf(p.role);
  if (!a) return say('Nobody has that role any more.');
  Object.assign(p, { state: 'yes', at: Date.now(), was: a.brief });
  a.brief = p.brief;
  save();
}
// Changes I make in the form are kept too, so any of them can be undone
function noteBrief(role, was, now) {
  if (was !== undefined && was !== now) newItem('proposals', { kind: 'brief', role, brief: now, was, state: 'yes', at: Date.now(), why: 'You changed it yourself.' });
}
function putBack(p) {
  const a = memberOf(p.role);
  if (!a) return;
  newItem('proposals', { kind: 'brief', role: p.role, brief: p.was, was: a.brief, state: 'yes', at: Date.now() + 1, why: 'You put the earlier one back.' });
  a.brief = p.was;
  save();
  draw(true);
  say(`${callName(a)} is back to the earlier instructions.`);
}

/* ----- Trying a change before saying yes. Two messages, only when I tap it ----- */
let trying = '';
async function tryBrief(p) {
  const a = memberOf(p.role),
    last = turnsBy(p.role).filter(s => s.task && !s.fix).pop(),
    task = last ? last.task : `Do a small example of your usual work: ${a.brief}`,
    id = p.id;
  if (trying) return;
  if (!waysFor(aiFor(a), {}).length) return say('That needs an AI that answers by itself. A free Gemini key in Settings does it.');
  trying = id;
  draw(true);
  try {
    const run = async brief => {
      const began = Date.now(),
        text = await ask(`You are the ${p.role} on a team. ${brief}${craftOf(p.role)}\n\nThis is a small test, so answer in under 250 words, with no code longer than 20 lines: ${task}`, new AbortController().signal, waysFor(aiFor(a), {})[0]);
      return { text: cutTo(text, 2500), secs: Math.round((Date.now() - began) / 1000) };
    };
    const now = await run(a.brief), // one after the other, so the times can be compared
      then = await run(p.brief),
      still = inList('proposals', id);
    if (still) {
      still.trial = { task: short(task, 200), now, then };
      save();
    }
  } catch (e) {
    say(e.message);
  }
  trying = '';
  draw(true);
}

/* ----- What waits for my yes ----- */
const waitingChanges = () => {
  // The ones backed up by the most go first
  const weight = p => (p.times || 1) * 2 + (p.kind === 'brief' ? growthOf(p.role).improve.length : 0);
  return (db.proposals || []).filter(p => p.state === 'new' && ['brief', 'recruit', 'promote'].includes(p.kind)).sort((a, b) => weight(b) - weight(a));
};
function changeCard(p) {
  const a = memberOf(p.role),
    from = p.from && anyJob(p.from),
    settle = (state, done) => {
      p.state = state;
      p.at = Date.now();
      save();
      draw(true);
      say(done);
    },
    line = (name, text) => (text ? h('p', null, h('b', null, name + ' '), text) : null),
    no = h('button', { className: 'quiet', onclick: () => settle('no', 'Left as it is.') }, 'No');
  const cards = {
    brief: () => [
      h('h3', null, `New instructions for ${a ? callName(a) : p.role}`),
      line('Why.', p.why),
      line('Now.', a ? a.brief : ''),
      line('New.', p.brief),
      p.trial
        ? h('div', { className: 'trial' }, soft(`Both did this: ${p.trial.task}`), h('div', null, h('b', null, `As now, ${p.trial.now.secs} seconds`), h('div', { className: 'md', innerHTML: markdown(p.trial.now.text) })), h('div', null, h('b', null, `With the change, ${p.trial.then.secs} seconds`), h('div', { className: 'md', innerHTML: markdown(p.trial.then.text) })))
        : null,
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'solid',
            onclick: () => {
              setBrief(p);
              draw(true);
              say(`${callName(a)} has the new instructions. You can put the old ones back on ${callName(a)}'s page.`);
            }
          },
          'Yes, change it'
        ),
        p.trial ? null : h('button', { className: 'quiet', disabled: !!trying, onclick: () => tryBrief(p) }, trying === p.id ? 'Trying both' : 'Try both first (2 messages)'),
        no
      )
    ],
    recruit: () => [
      h('h3', null, `Take on a ${p.role} for good`),
      line('Why.', p.why),
      line('Could anyone cover it?', p.cover),
      line('Why not just for one project?', p.temp),
      line('Whose work it touches.', p.overlap),
      line('The case against.', p.against),
      line('Their instructions.', p.brief),
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'solid',
            onclick: () => {
              if (db.agents.length >= 16) return say('The team is full. Let somebody go first.');
              p.state = 'yes';
              p.at = Date.now();
              db.agents.push({ name: p.role, ai: 'Gemini', brief: p.brief });
              save();
              go('person', p.role);
              say(`${p.role} has joined. Give them a name with Change this.`);
            }
          },
          'Yes, take them on'
        ),
        no
      )
    ],
    promote: () => [
      h('h3', null, `${a ? callName(a) : p.role} to become ${p.title}`),
      line('Why.', p.why),
      line('What more they would do.', p.does),
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'solid',
            onclick: () => {
              if (!a) return say('Nobody has that role any more.');
              a.title = p.title;
              a.does = p.does;
              settle('yes', `${callName(a)} is now ${p.title}.`);
            }
          },
          'Yes'
        ),
        no
      )
    ]
  };
  return h('div', { className: 'change-card' }, ...cards[p.kind]().filter(Boolean), from ? soft(`From ${(from.delivered || {}).name || projectName(from)}${p.times > 1 ? `, and it has come up ${p.times} times` : ''}.`) : null);
}

/* ----- How the team is doing ----- */
// One colour, because it's one kind of thing, and the number is always written
function bars(rows, unit) {
  const most = Math.max(1, ...rows.map(r => r.n));
  return h(
    'div',
    { className: 'bars' },
    ...rows.map(r => h('button', { title: r.tip || `${r.name}: ${plural(r.n, unit)}`, onclick: r.open }, h('span', null, r.name), h('i', null, h('u', { style: `width:${(r.n / most) * 100}%` })), h('b', null, String(r.n))))
  );
}
function drawDoing(view) {
  wasInOffice = true;
  const waiting = waitingChanges(),
    done = allJobs().filter(j => !openStep(j) && j.stage !== 'dropped'),
    tested = done.filter(j => (j.tests || []).length).sort((a, b) => (b.at || 0) - (a.at || 0)),
    clean = tested.filter(j => !j.tests[0].problems.length).length,
    turns = done.flatMap(j => j.steps.filter(s => s.out && !s.outside)),
    reports = done.filter(j => j.review).sort((a, b) => b.review.day.localeCompare(a.review.day)),
    recent = done.filter(j => j.steps.length > 1).sort((a, b) => lastMoved(b) - lastMoved(a)).slice(0, 5),
    unused = recent.length >= 5 ? db.agents.filter(a => a.name !== 'Tester' && !recent.some(j => j.steps.some(s => s.agent === a.name && s.out))) : [],
    tile = (n, text) => h('div', { className: 'tile' }, h('b', null, String(n)), h('span', null, text)),
    lessons = db.lessons || [];
  view.append(
    h(
      'div',
      { className: 'page hq-page' },
      officeTop('doing'),
      h('button', { className: 'quiet', onclick: () => go('office', 'command') }, '‹ Command'),
      h('h1', null, 'How the team is doing'),
      ...(waiting.length ? [h('h2', { className: 'asks' }, 'Waiting for your yes'), ...waiting.map(changeCard)] : []),
      done.length
        ? h('div', { className: 'tiles' }, tile(done.length, 'projects done'), tile(tested.length ? `${clean} of ${tested.length}` : '0', 'passed Pixel first time'), tile(done.reduce((n, j) => n + (j.steps.filter(s => s.fix).length || 0), 0), 'fixes after a test'), tile(turns.filter(s => s.by && /, for /.test(s.by)).length, `of ${turns.length} turns by a stand-in`), tile(lessons.filter(l => !l.off).length, 'lessons in use'))
        : soft('This fills in once the team has finished a project.'),
      tested.length ? h('h2', null, 'Problems in the first test, newest project first') : null,
      tested.length ? bars(tested.slice(0, 10).map(j => ({ name: (j.delivered || {}).name || projectName(j, 34), n: j.tests[0].problems.length, open: () => openProject(j.id) })), 'problem') : null,
      turns.length ? h('h2', null, 'Turns done by each person') : null,
      turns.length ? bars(everyone().map(a => ({ name: callName(a), n: turnsBy(a.name).length, open: () => go('person', a.name) })).filter(x => x.n).sort((a, b) => b.n - a.n), 'turn') : null,
      unused.length ? h('p', { className: 'soft' }, `Not needed in the last 5 projects: ${unused.map(callName).join(', ')}. That isn't a mark against them. If it stays that way, their role might need widening.`) : null,
      reports.length ? h('h2', null, `${callName(db.boss)}'s reports`) : null,
      ...reports.slice(0, 8).map(j => h('details', null, h('summary', null, `${(j.delivered || {}).name || projectName(j)}, ${shortDate(j.review.day)}`), reviewText(j))),
      lessons.length ? h('h2', null, 'What the team has learned') : null,
      ...lessons.slice(0, 30).map(lessonRow),
      (db.playbooks || []).length ? h('h2', null, 'Ways that worked') : null,
      ...(db.playbooks || []).map(p =>
        h(
          'details',
          null,
          h('summary', null, p.title),
          soft(p.when),
          h('ol', null, ...p.steps.map(s => h('li', null, h('b', null, s.role), ` ${s.task}`))),
          h(
            'div',
            { className: 'row' },
            h(
              'button',
              {
                className: 'quiet',
                onclick: () => {
                  if (running) return say('They are still working on a project. Wait for that first.');
                  draftJob('', 'Say what you want made, and they will work the same way.', { playbook: p.id });
                }
              },
              'Use it for a new project'
            ),
            h(
              'button',
              {
                className: 'quiet',
                onclick: () => {
                  db.playbooks = db.playbooks.filter(x => x.id !== p.id);
                  save();
                  draw(true);
                }
              },
              'Remove it'
            )
          )
        )
      ),
      soft('The numbers are counted from saved projects. The reports are Gemma’s opinion of real work.')
    )
  );
}
function lessonRow(l) {
  return h(
    'div',
    { className: 'lesson' + (l.off ? ' off' : '') },
    h('span', null, h('b', null, l.role === 'Everyone' ? 'Everyone' : nameOfRole(l.role)), ` ${l.text}`, l.times > 1 ? h('i', null, ` Learned ${l.times} times.`) : null),
    h(
      'button',
      {
        className: 'quiet',
        onclick: () => {
          const x = inList('lessons', l.id);
          if (x.off) delete x.off;
          else x.off = true;
          save();
          draw(true);
        }
      },
      l.off ? 'Use it again' : 'Stop using it'
    )
  );
}
function reviewText(job) {
  const r = job.review,
    list = (title, all) => (all.length ? [h('h3', null, title), h('ul', null, ...all.map(x => h('li', null, x)))] : []);
  return h(
    'div',
    { className: 'review' },
    ...list('What worked', r.worked),
    ...list('What went wrong', r.failed.map(f => `${f.what}${f.cause ? ` Why: ${f.cause}` : ''}`)),
    ...list('Each person', r.people.map(p => `${nameOfRole(p.role)}. ${[p.well, p.improve, p.goal && `To work on: ${p.goal}`].filter(Boolean).join(' ')}`)),
    ...(r.mine ? [h('h3', null, 'What I would do differently'), h('p', null, r.mine)] : [])
  );
}
// On a finished project
function reviewBox(job) {
  if (job.review) return h('details', { open: true }, h('summary', null, `How the team did, by ${callName(db.boss)}`), reviewText(job));
  if (reviewing === job.id) return h('p', { className: 'working' }, `${callName(db.boss)} is writing the report on how they did`);
  return brain() || keys.openrouter ? h('p', { className: 'soft' }, `${callName(db.boss)} hasn't written how the team did on this. `, h('button', { className: 'quiet', onclick: () => reviewProject(job.id) }, 'Ask for it (1 message)')) : null;
}
// On a person's page
function growthPanel(a) {
  const g = growthOf(a.name),
    mine = (db.lessons || []).filter(l => l.role === a.name),
    old = briefHistory(a.name),
    wait = waitingChanges().filter(p => p.role === a.name),
    from = x => soft(`${(x.j.delivered || {}).name || projectName(x.j, 50)}, ${shortDate(x.j.review.day)}`),
    name = callName(a);
  return [
    ...(wait.length ? [h('h2', { className: 'asks' }, 'Waiting for your yes'), ...wait.map(changeCard)] : []),
    ...(a.title ? [h('h2', null, a.title), a.does ? h('p', null, a.does) : null] : []),
    ...(g.goal ? [h('h2', null, 'Working on'), h('p', null, g.goal), g.met ? soft(`Met what they were working on ${g.met === 1 ? 'once' : `${g.met} times`} before.`) : null] : []),
    ...(g.good.length ? [h('h2', null, 'Good at'), ...g.good.slice(0, 3).flatMap(x => [h('p', null, x.p.well), from(x)])] : []),
    ...(g.improve.length ? [h('h2', null, 'Could be better'), ...g.improve.slice(0, 3).flatMap(x => [h('p', null, x.p.improve), from(x)])] : []),
    ...(mine.length ? [h('h2', null, `What ${name} has learned`), ...mine.slice(0, 10).map(lessonRow)] : []),
    ...(old.length
      ? [
          h(
            'details',
            null,
            h('summary', null, `Earlier instructions (${old.length})`),
            ...old.map(p => {
              const { before, after } = resultsAround(a.name, p.at),
                say = x => `${x.clean} of ${plural(x.n, 'project')} passed the first test`;
              return h('div', { className: 'change-card' }, soft(`Until ${shortDate(dayKey(new Date(p.at)))}. ${p.why || ''}`), h('p', null, p.was), before.n && after.n ? soft(`Before the change ${say(before)}. After it, ${say(after)}.`) : null, p.was === a.brief ? null : h('button', { className: 'quiet', onclick: () => putBack(p) }, 'Put this one back'));
            })
          )
        ]
      : [])
  ].filter(Boolean);
}
