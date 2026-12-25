// Ideas, research and experiments. Nothing here happens by itself: every button says what it costs, and
// nothing is built until I say yes. A yes turns an idea into a project with a plan, which I still approve.
'use strict';

const IDEA_KINDS = ['idea', 'homebase', 'skill', 'research', 'experiment'];
const proposalsIn = state => (db.proposals || []).filter(p => IDEA_KINDS.includes(p.kind) && p.state === state);
const PAGES_IN_TRIALS = 4; // experiments that keep their pages, because pages are big
async function askForJson(prompt) {
  if (keys.gemini) return askJson(prompt, new AbortController().signal);
  try {
    const r = JSON.parse(((await ask(prompt, new AbortController().signal, standsIn() || 'Gemini')).match(/\{[\s\S]*\}/) || ['null'])[0]);
    if (r) return r;
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
  }
  throw new Error('That came back muddled. Try again.');
}

/* ----- What the team already said, and what fits together. No messages ----- */
function leftoverIdeas() {
  const known = db.proposals || [];
  return allJobs()
    .filter(j => j.stage !== 'dropped')
    .flatMap(j => j.steps.filter(s => s.out && s.kind !== 'plan').flatMap(s => marksIn(s.out).ideas.map(text => ({ text: cutTo(text, 300), job: j, by: s.agent }))))
    .filter((x, i, all) => !known.some(p => sameThing(p.title, x.text)) && all.findIndex(y => sameThing(y.text, x.text) || y.text === x.text) === i)
    .slice(0, 8);
}
const couldJoin = () =>
  connections()
    .links.filter(l => l.maybe)
    .map(l => [anyJob(l.a), anyJob(l.b)])
    .filter(([a, b]) => a && b && !(db.proposals || []).some(p => p.pair === [a.id, b.id].sort().join()))
    .slice(0, 3);

/* ----- Asking for ideas. One message each ----- */
const jobLine = j => `- ${(j.delivered || {}).name || projectName(j, 80)} (${stateOf(j)}): ${short(j.goal.replace(/\s+/g, ' '), 200)}${j.review && j.review.failed.length ? ` Went wrong: ${j.review.failed.map(f => f.what).join('; ')}` : ''}`;
const teamFacts = () => {
  const jobs = allJobs().sort((a, b) => lastMoved(b) - lastMoved(a)).slice(0, 15);
  return `Projects the team has done or is doing:\n${jobs.map(jobLine).join('\n') || '- none yet'}`;
};
// Only counts and names. Nothing I wrote in a note goes along
function homebaseFacts() {
  const n = x => (x || []).length,
    notes = Object.keys(db.notes || {});
  if (OWN_APP) return 'This is the AI team’s own app, so only the team’s work can be seen from here.';
  return `What is saved in Homebase, which shows what gets used:\n- ${notes.length} notes, ${notes.filter(t => db.notes[t].folder === 'College').length} of them for college\n- My own projects: ${notes.filter(t => db.notes[t].folder === 'Projects' && !db.notes[t].parent).slice(0, 25).map(t => `${t} (${db.notes[t].stage || 'Idea'})`).join(', ') || 'none'}\n- ${n(db.meetings)} team meetings and calls, ${n(db.votes)} votes, ${n((db.bets || {}).rounds)} rounds of bets\n- ${n(db.workouts)} workouts and ${n(db.weights)} weigh-ins logged\n- ${n(db.remembered)} things Hey Homebase was asked to remember\n- ${Object.keys(db.digs || {}).length} fossil digs guessed at`;
}
const HOMEBASE_HAS = 'Homebase is my dashboard in the browser: notes, study plan and quizzes, a gym log, weather, voice commands, a morning briefing, radio, small games, an AI team with projects, meetings, calls, votes and bets, a portfolio, and sync through GitHub. It has no server, so nothing runs when it is closed. It has to work on an old iPad and use only free things.';
const SCOUTS = {
  idea: {
    button: 'Find opportunities',
    does: 'What could come next from the work so far, such as a new project, a portfolio piece or something worth making reusable.',
    ask: () => `Look for opportunities that build on what is here: a project worth doing next, two things that would be better joined, a part that should be made reusable, or something that would impress an employer looking at my portfolio.\n\n${teamFacts()}\n\n${homebaseFacts()}`
  },
  homebase: {
    button: 'Look over Homebase',
    does: 'What in Homebase gets little use, overlaps, is missing or gets in the way.',
    ask: () => `Look at Homebase itself. Find things that get little use, do the same job twice, cause trouble, are missing, or could be automatic. You can only see the numbers below and not the code or the screen, so say what is a guess.\n\n${HOMEBASE_HAS}\n\n${homebaseFacts()}\n\nTrouble the team ran into lately:\n${allJobs().flatMap(j => (j.log || []).filter(x => /stopped|couldn't/.test(x.text)).map(x => `- ${x.text}`)).slice(-12).join('\n') || '- none written down'}`
  },
  skill: {
    button: "Find what the team can't do",
    does: 'Gaps that slowed projects down, and free ways to fill them.',
    ask: () => `Look for things the team can't do well enough, going by the facts. For each, say if it is really missing or only needs better instructions or a setting, and the free way to get it.\n\n${HOMEBASE_HAS}\n\nThe team: ${db.agents.map(a => `${a.name}: ${a.brief}`).join('\n')}\n\n${teamFacts()}\n\nSpecialists brought in for one project: ${[...new Set(allJobs().flatMap(j => j.steps.filter(s => s.temp).map(s => s.agent)))].join(', ') || 'none'}\n\nWhat broke in tests: ${[...new Set(allJobs().flatMap(j => (j.tests || []).flatMap(t => t.problems)))].slice(-12).join('; ') || 'nothing'}`
  }
};
let scouting = '';
async function scout(kind) {
  if (scouting) return;
  scouting = kind;
  draw(true);
  try {
    const old = (db.proposals || []).filter(p => IDEA_KINDS.includes(p.kind)),
      r = await askForJson(
        `You are ${callName(db.boss)}, the boss of a team of AIs. ${SCOUTS[kind].ask()}\n\n${old.length ? `Already suggested, so don't repeat them:\n${old.slice(0, 30).map(p => `- ${p.title}${p.state === 'no' ? ' (I said no)' : ''}`).join('\n')}\n\n` : ''}Give at most 3, the strongest first, and fewer if there aren't 3 good ones. Be honest about the weak side of each. Only use facts written here, and never invent numbers. Reply with JSON only:\n{"ideas": [{"title": "short name", "what": "what it is, in one or two plain sentences", "why": "why it is worth doing", "evidence": "which facts above point to it, or 'a guess'", "gain": "what I would get", "against": "the best reason not to", "effort": "small, medium or large", "next": "the first step"}]}`
      ),
      found = (Array.isArray(r.ideas) ? r.ideas : []).filter(x => x && textBit(x.title, 80) && textBit(x.what, 400)).slice(0, 3);
    let added = 0;
    for (const x of [...found].reverse()) {
      if (old.some(p => sameThing(p.title, x.title))) continue;
      newItem('proposals', {
        kind,
        state: 'new',
        title: textBit(x.title, 80),
        what: textBit(x.what, 400),
        why: textBit(x.why, 300),
        evidence: textBit(x.evidence, 300),
        gain: textBit(x.gain, 240),
        against: textBit(x.against, 240),
        effort: (String(x.effort).match(/small|medium|large/i) || [''])[0].toLowerCase(),
        next: textBit(x.next, 240)
      });
      added++;
    }
    save();
    say(added ? `${plural(added, 'new idea')}.` : 'Nothing new worth suggesting right now.');
  } catch (e) {
    say(e.message);
  }
  scouting = '';
  if (inOffice()) draw(true);
}

/* ----- Research, on its own. Two messages, with real pages ----- */
async function lookInto(about) {
  if (scouting) return;
  scouting = 'research';
  draw(true);
  const signal = new AbortController().signal;
  try {
    const { urls, wiki } = await findPages(about, signal),
      r = await ask(
        `You are ${nameOfRole('Researcher')}, the researcher on my team.${craftOf('Researcher')}\n\nFind out: ${about}\n\nOpen the pages below and any others whose address you are sure of, and answer from what they say. Put the page's full address after each claim. If no page you opened shows it, write [unchecked] after it. Never write an address you did not open.${urls.length ? `\n\nOpen these:\n${urls.join('\n')}` : ''}${wiki.length ? `\n\nAlready opened for you:\n${wiki.map(w => `${w.url}\n${w.text}`).join('\n\n')}` : ''}\n\nUnder 350 words of plain text: what you found, the best case against it, what is still unknown, and what I could do with it.`,
        signal,
        'Gemini',
        JOB_TURN,
        { tools: [{ urlContext: {} }], whole: true }
      ),
      real = new Set([...openedIn(r), ...wiki.map(w => w.url)].map(sameLink));
    newItem('proposals', { kind: 'research', state: 'new', title: cutTo(firstUpper(about), 100), text: r.text, links: pagesIn(r.text).map(url => ({ url, ok: real.has(sameLink(url)) })) });
    save();
    say('The research is in.');
  } catch (e) {
    say(e.message);
  }
  scouting = '';
  if (inOffice()) draw(true);
}

/* ----- An experiment: the same thing made two ways. Kept apart from projects ----- */
async function runTrial(goal, ways, page) {
  if (scouting) return;
  scouting = 'experiment';
  draw(true);
  const signal = new AbortController().signal,
    ai = waysFor('Gemini', {})[0],
    made = [];
  try {
    for (const way of ways) {
      const began = Date.now(),
        text = await ask(
          `This is a small experiment, to compare two ways of doing the same thing.\n\nWhat it is: ${goal}\n\nDo it this way, and do it properly: ${way}\n\n${page ? `Make the smallest version that shows this way working. House rules: ${PAGE_RULES}\n\nTwo sentences on what this way is good and bad at, then the whole page as one complete HTML file in a single html code block.` : 'Under 300 words of plain text. End with one line on what this way is bad at.'}`,
          signal,
          ai,
          JOB_TURN
        ),
        p = page && findPage(text),
        html = p && !p.cut ? p.html : '';
      made.push({ way, text: p ? withoutMarks(p.verdict.replace(/```\w*/g, '')) : text, html, secs: Math.round((Date.now() - began) / 1000), ...(html && { test: await tryOut(html, signal) }) });
    }
    newItem('proposals', { kind: 'experiment', state: 'new', title: cutTo(firstUpper(goal), 100), page, made });
    let kept = 0;
    for (const p of db.proposals) if (p.kind === 'experiment' && p.made.some(m => m.html) && ++kept > PAGES_IN_TRIALS) p.made = p.made.map(m => ({ ...m, html: '' }));
    save();
    say('Both versions are ready to compare.');
  } catch (e) {
    say(e.message);
  }
  scouting = '';
  if (inOffice()) draw(true);
}

/* ----- My answer ----- */
function answerIdea(p, state, done) {
  const x = inList('proposals', p.id);
  if (!x) return;
  x.state = state;
  x.at = Date.now();
  save();
  draw(true);
  say(done);
}
function startFrom(p, text, more = {}) {
  if (running) return say('They are still working on a project. Wait for that, or stop it first.');
  const x = inList('proposals', p.id);
  if (x) Object.assign(x, { state: 'yes', at: Date.now() });
  draftJob(text, 'Check it, change what you like, then give it to the boss. She plans it, and you say yes to the plan.', { idea: p.id, ...more });
}
function proposalCard(p) {
  const line = (name, text) => (text ? h('p', null, h('b', null, name + ' '), text) : null),
    yes = {
      research: () => startFrom(p, `${p.title}\n\nUse this research, and check anything marked unchecked:\n${p.text}`),
      homebase: () => startFrom(p, `${p.title}\n\n${p.what}\n\nWhy: ${p.why}\nFirst step: ${p.next}`, { type: 'homebase' })
    }[p.kind] || (() => startFrom(p, `${p.title}\n\n${p.what}${p.why ? `\n\nWhy: ${p.why}` : ''}${p.next ? `\nFirst step: ${p.next}` : ''}`)),
    what = { idea: 'An idea', homebase: 'For Homebase', skill: 'For the team', research: 'Research', experiment: 'An experiment' }[p.kind];
  return h(
    'div',
    { className: 'change-card proposal' },
    soft(`${what}, ${shortDate(p.day)}${p.effort ? `. ${firstUpper(p.effort)} job` : ''}`),
    h('h3', null, p.title),
    p.what ? h('p', null, p.what) : null,
    line('Why.', p.why),
    line('What points to it.', p.evidence),
    line('What you get.', p.gain),
    line('The case against.', p.against),
    line('First step.', p.next),
    p.text ? h('details', { open: p.state === 'new' }, h('summary', null, 'What was found'), h('div', { className: 'md', innerHTML: markdown(p.text) }), p.links && p.links.length ? h('ul', { className: 'map-list' }, ...p.links.map(l => h('li', null, h('a', { href: l.url, target: '_blank', rel: 'noopener' }, short(l.url.replace(/^https?:\/\/(www\.)?/, ''), 70)), l.ok ? ' really opened' : ' not opened, so unchecked'))) : null) : null,
    p.made
      ? h(
          'div',
          { className: 'trial' },
          ...p.made.map((m, i) =>
            h(
              'div',
              null,
              h('b', null, `${i ? 'B' : 'A'}. ${m.way}`),
              m.html ? thumb({ steps: [{ agent: 'x', out: m.html }] }) : null,
              h('div', { className: 'md', innerHTML: markdown(cutTo(m.text, 1800)) }),
              soft(`Took ${m.secs} seconds.${m.test ? ` Pixel tested it: ${m.test.problems.length ? m.test.problems[0] : 'nothing broke'}.` : p.page && !m.html ? ' No page to open any more, or it was cut off.' : ''}`),
              h(
                'div',
                { className: 'row' },
                m.html ? h('button', { className: 'quiet', onclick: () => giveFile(`${i ? 'B' : 'A'}.html`, m.html, 'text/html') }, 'Get the page') : null,
                h('button', { className: 'quiet', onclick: () => startFrom(p, `${p.title}\n\nWe tried two ways, and I want this one: ${m.way}`, { fromTrial: i }) }, 'Go with this one')
              )
            )
          )
        )
      : null,
    h(
      'div',
      { className: 'row' },
      p.made || p.state === 'yes' ? null : h('button', { className: 'solid', onclick: yes }, 'Yes, plan it'),
      p.state === 'later' ? null : h('button', { className: 'quiet', onclick: () => answerIdea(p, 'later', 'Kept for later.') }, 'Later'),
      p.state === 'no' ? null : h('button', { className: 'quiet', onclick: () => answerIdea(p, 'no', "Okay. They won't suggest it again.") }, p.made ? 'Put it away' : 'No')
    )
  );
}
// The version picked from an experiment goes in with the project, so nobody starts again
const trialCode = step => {
  const p = db.job.idea && inList('proposals', db.job.idea),
    m = p && p.made && p.made[db.job.fromTrial];
  return m && m.html && !step.kind && stageOf(step.agent) === 2 ? `\n\nThe version from the experiment. Build on it:\n\n\`\`\`html\n${m.html.slice(0, 60000)}\n\`\`\`` : '';
};

/* ----- The page ----- */
let ideaDraft = { about: '', goal: '', a: '', b: '', page: true };
function drawIdeas(view) {
  wasInOffice = true;
  const can = !!(brain() || keys.openrouter),
    fresh = proposalsIn('new'),
    later = proposalsIn('later'),
    past = [...proposalsIn('yes'), ...proposalsIn('no')].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 20),
    left = leftoverIdeas(),
    pairs = couldJoin(),
    keep = (key, props) => {
      const box = h(props.rows ? 'textarea' : 'input', { ...props, value: ideaDraft[key], oninput: () => (ideaDraft[key] = box.value) });
      box.setAttribute('aria-label', props.placeholder);
      return box;
    },
    busy = (kind, text) => (scouting === kind ? 'Working on it' : text),
    page = h('input', { type: 'checkbox', checked: ideaDraft.page, onchange: () => (ideaDraft.page = page.checked) });
  view.append(
    h(
      'div',
      { className: 'page hq-page' },
      officeTop('ideas'),
      h('button', { className: 'quiet', onclick: () => go('office', 'command') }, '‹ Command'),
      h('h1', null, 'Ideas and research'),
      soft('Nothing here runs until you press it, and nothing is built until you say yes.'),
      can
        ? h('div', { className: 'scouts' }, ...Object.entries(SCOUTS).map(([k, s]) => h('div', null, h('button', { className: 'hq-button main', disabled: !!scouting, onclick: () => scout(k) }, busy(k, s.button)), soft(`${s.does} 1 message.`))))
        : soft('Looking for ideas needs an AI that answers by itself. A free Gemini key in Settings does it.'),
      ...(fresh.length ? [h('h2', null, 'Waiting for your answer'), ...fresh.map(proposalCard)] : []),
      ...(left.length
        ? [
            h('h2', null, 'Left over from projects'),
            soft('Somebody on the team wrote these down and left them out, because you had not asked for them.'),
            ...left.map(x =>
              h(
                'div',
                { className: 'lesson' },
                h('span', null, x.text, h('i', null, ` ${nameOfRole(x.by)}, on ${projectName(x.job, 40)}`)),
                h(
                  'span',
                  { className: 'row' },
                  h('button', { className: 'quiet', onclick: () => startFrom(newItem('proposals', { kind: 'idea', state: 'new', title: x.text, from: x.job.id }), x.text, jobPage(x.job).html ? { reuse: [x.job.id] } : {}) }, 'Do it'),
                  h('button', { className: 'quiet', onclick: () => answerIdea(newItem('proposals', { kind: 'idea', state: 'new', title: x.text, from: x.job.id }), 'no', 'Okay, gone.') }, 'No')
                )
              )
            )
          ]
        : []),
      ...(pairs.length
        ? [
            h('h2', null, 'These look connected'),
            ...pairs.map(([a, b]) =>
              h(
                'div',
                { className: 'lesson' },
                h('span', null, `${projectName(a, 50)} and ${projectName(b, 50)}`),
                h(
                  'span',
                  { className: 'row' },
                  h('button', { className: 'quiet', onclick: () => startFrom(newItem('proposals', { kind: 'idea', state: 'new', title: `Join ${projectName(a, 40)} and ${projectName(b, 40)}`, pair: [a.id, b.id].sort().join() }), `Bring these two together into one thing:\n1. ${projectName(a, 90)}\n2. ${projectName(b, 90)}\n\nKeep what works in each, and tell me first if they are better apart.`, { reuse: [a, b].filter(j => jobPage(j).html).map(j => j.id) }) }, 'Join them'),
                  h('button', { className: 'quiet', onclick: () => answerIdea(newItem('proposals', { kind: 'idea', state: 'new', title: `Join ${projectName(a, 40)} and ${projectName(b, 40)}`, pair: [a.id, b.id].sort().join() }), 'no', 'Okay, kept apart.') }, "They aren't")
                )
              )
            )
          ]
        : []),
      ...(brain() === 'Gemini'
        ? [
            h('h2', null, `Have ${nameOfRole('Researcher')} look into something`),
            keep('about', { rows: 2, placeholder: 'Such as: free ways to host a small game' }),
            h('button', { className: 'quiet', disabled: !!scouting, onclick: () => (ideaDraft.about.trim() ? lookInto(ideaDraft.about.trim()) : say('Say what to look into first.')) }, busy('research', 'Look into it (2 messages)'))
          ]
        : []),
      ...(can
        ? [
            h('h2', null, 'Try it two ways'),
            soft('Makes a small version of each and tests both, away from your projects.'),
            h('div', { className: 'form one' }, h('label', null, 'What it is', keep('goal', { placeholder: 'Such as: a flashcard screen' })), h('label', null, 'One way', keep('a', { placeholder: 'Such as: swipe left or right' })), h('label', null, 'The other way', keep('b', { placeholder: 'Such as: type the answer' }))),
            h('label', { className: 'tick' }, page, ' Make pages I can open'),
            h(
              'button',
              {
                className: 'quiet',
                disabled: !!scouting,
                onclick: () => {
                  const { goal, a, b } = ideaDraft;
                  if (![goal, a, b].every(x => x.trim())) return say('Fill in all three first.');
                  runTrial(goal.trim(), [a.trim(), b.trim()], ideaDraft.page);
                }
              },
              busy('experiment', 'Try both (2 messages)')
            )
          ]
        : []),
      later.length ? h('details', null, h('summary', null, `Kept for later (${later.length})`), ...later.map(proposalCard)) : null,
      past.length ? h('details', null, h('summary', null, `Answered (${past.length})`), ...past.map(p => h('div', { className: 'lesson' }, h('span', null, p.title, h('i', null, p.state === 'yes' ? ' You said yes.' : ' You said no.')), h('button', { className: 'quiet', onclick: () => answerIdea(p, 'new', 'It is back at the top.') }, 'Bring it back')))) : null
    )
  );
}
