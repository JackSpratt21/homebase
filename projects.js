// The team's projects. Several can be open at once. Each keeps its plan, every finished answer and what
// has happened to it, so it carries on from where it stopped, on any device and in either app.
// db.job is the one in front of you on this device. The rest are in db.jobs.
'use strict';

const JOBS_KEPT = 20; // finished or abandoned. Open ones are never dropped
const ASK_FIRST = 4; // from this many turns up, the boss's plan waits for my yes

const openStep = j => j.steps.find(s => !s.out && !s.skipped);
const waitsForMe = j => !!(j.launch && !j.launch.ok);
const isHeld = j => !!j.stage || waitsForMe(j); // nobody works on it for now
const isOver = j => j.stage === 'dropped' || !openStep(j);
const lastMoved = j => (j.log && j.log.length ? j.log[j.log.length - 1].at : j.at || 0);
const openProjects = () => [db.job, ...(db.jobs || [])].filter(j => j && !isOver(j));

// Only things that really happened go in here
function logJob(job, text) {
  job.log = [...(job.log || []), { at: Date.now(), text }].slice(-60);
}
function stateOf(j) {
  if (j.stage === 'dropped') return 'Abandoned';
  if (j.delivered && !openStep(j)) return 'In the portfolio';
  if (!openStep(j)) return 'Finished';
  if (j.stage === 'paused') return 'Paused';
  if (waitsForMe(j)) return 'Waiting for your yes';
  const turns = j.steps.filter(s => !s.skipped);
  return `${turns.filter(s => s.out).length} of ${turns.length} turns done, ${openStep(j).agent} next`;
}
const FULL_ONES = 8; // the newest finished projects keep every version of their page
// Pages are long and this device only has room for so much, so old projects keep just the last version
function slimJob(j, i, all) {
  if (!isOver(j) || j.slim || all.filter(isOver).indexOf(j) < FULL_ONES) return j;
  const { html } = jobPage(j),
    keep = [...j.steps].reverse().find(s => s.out && s.kind !== 'plan' && (findPage(s.out) || {}).html === html);
  if (!html) return j;
  return { ...j, slim: true, steps: j.steps.map(s => (s === keep || !s.out || s.kind === 'plan' || !findPage(s.out) ? s : { ...s, out: `${findPage(s.out).verdict.replace(/```\w*/g, '').trim()}\n(An earlier version of the page. Only the last one is kept.)` })) };
}
function keepJobs(list) {
  let over = 0;
  // Finished projects in the portfolio always stay
  return list.filter(j => !isOver(j) || j.delivered || ++over <= JOBS_KEPT).map(slimJob);
}

/* ----- Moving between them ----- */
function parkJob() {
  stopTeam();
  if (db.job) db.jobs = keepJobs([db.job, ...db.jobs.filter(j => j.id !== db.job.id)]);
  db.job = null;
  save();
}
function openJob(id) {
  parkJob();
  const j = db.jobs.find(x => x.id === id);
  if (!j) return say("That project isn't here any more.");
  db.jobs = db.jobs.filter(x => x !== j);
  db.job = j;
  save();
  draw();
}
// Puts the words in the box for a new project, and keeps the one that was open
function draftJob(text, done, from) {
  parkJob();
  db.jobFrom = from || null;
  db.jobDraft = text;
  save();
  go('team');
  say(done);
}
function projectList() {
  const all = [...(db.jobs || [])].sort((a, b) => lastMoved(b) - lastMoved(a)),
    row = j => h('button', { className: 'past', onclick: () => openJob(j.id) }, short(j.goal, 90), h('span', { className: 'soft' }, ` · ${stateOf(j)}`)),
    open = all.filter(j => !isOver(j)),
    over = all.filter(isOver);
  return [
    ...(open.length ? [h('h2', null, 'Open projects'), ...open.map(row)] : []),
    ...(over.length ? [h('h2', null, 'Earlier projects'), ...over.map(row)] : [])
  ];
}

/* ----- The launch brief: it comes with the plan, so it costs no extra message ----- */
const BRIEF_PARTS = { Result: 'What you get', Approach: 'How', Risks: 'What could go wrong', Unknown: "What we don't know yet", Needs: 'What I need from you', Reuse: 'Starts from' };
const BRIEF_RULES = `Start with these five lines, one short sentence each:
Result: what I will have at the end
Approach: how the team will get there
Risks: what is most likely to go wrong
Unknown: what you would have to find out first, or "nothing"
Needs: anything you need from me first, or "nothing"`;
function readBrief(text) {
  const brief = {};
  for (const line of text.split('\n')) {
    const m = line.replace(/[*_#`]/g, '').match(/^\s*(?:[-•]\s*)?(Result|Approach|Risks?|Unknown|Needs|Reuse)\s*:\s*(.+)$/i);
    if (!m) continue;
    const key = firstUpper(m[1].toLowerCase()).replace(/^Risk$/, 'Risks');
    if (!brief[key]) brief[key] = m[2].trim();
  }
  return brief;
}
function approvePlan() {
  db.job.launch.ok = true;
  logJob(db.job, 'You said yes to the plan');
  save();
  carryOn();
}
function changePlan(text) {
  const job = db.job;
  job.steps = [{ agent: 'Boss', ai: aiFor(db.boss), kind: 'plan', ask: text, had: job.steps[0].out, out: '', round: 0 }];
  delete job.launch;
  logJob(job, `You asked for a different plan: ${text}`);
  save();
  carryOn();
}
const briefLines = j =>
  Object.keys(BRIEF_PARTS)
    .filter(k => j.launch && j.launch.brief[k])
    .map(k => h('p', null, h('b', null, BRIEF_PARTS[k] + '. '), j.launch.brief[k]));
// Who in the plan can't answer by themselves, and whether somebody stands in for them
function standInTick(job, turns) {
  const ais = [...new Set(turns.map(s => s.ai).filter(ai => !doesItself(ai)))];
  if (!ais.length) return [];
  if (!standsIn()) return [soft(`${ais.join(' and ')} can't answer by themselves here, so you would copy those turns across. A free Gemini key in Settings fixes that.`)];
  const box = h('input', {
    type: 'checkbox',
    checked: job.standIn !== false,
    onchange: () => {
      job.standIn = box.checked;
      save();
    }
  });
  return [h('label', { className: 'tick' }, box, ` Let ${standsIn() === 'My PC' ? 'my PC' : standsIn()} stand in for ${ais.join(' and ')}, so it runs by itself. Untick it to copy those turns across by hand.`)];
}
function launchPanel() {
  const job = db.job,
    turns = job.steps.filter(s => !s.kind),
    change = h('textarea', { rows: 3, placeholder: 'What should be different?' });
  change.setAttribute('aria-label', 'What to change in the plan');
  return [
    h('h1', null, 'The plan'),
    soft(job.goal),
    ...briefLines(job),
    h('h2', null, 'Who does what'),
    ...turns.map(s => h('p', { className: 'soft' }, h('b', null, s.agent), s.temp ? ' (just for this project)' : null, ' ' + s.task)),
    soft(`That is ${plural(turns.length + 1, 'more message')}, counting the boss at the end.${job.type === 'answer' ? '' : ` Pixel's test is free. If something breaks, the team fixes it by itself, which is up to ${FIXES} more.`}${turns.some(canLook) ? ' Looking for web pages is one small extra each time.' : ''}`),
    ...standInTick(job, turns),
    h('button', { className: 'solid', onclick: approvePlan }, 'Start the work'),
    change,
    h(
      'button',
      { className: 'quiet', onclick: () => (change.value.trim() ? changePlan(change.value.trim()) : say('Type what to change first.')) },
      'Change the plan'
    )
  ];
}

/* ----- Pausing and abandoning. Only I can do either ----- */
function setStage(stage) {
  const job = db.job;
  if (stage) job.stage = stage;
  else delete job.stage;
  logJob(job, stage === 'paused' ? 'You paused it' : stage === 'dropped' ? 'You abandoned it' : 'You started it again');
  save();
}
function stoppedPanel() {
  const job = db.job,
    left = job.steps.filter(s => !s.out && !s.skipped);
  return [
    h('h1', null, job.stage === 'dropped' ? 'Abandoned' : 'Paused'),
    soft(job.goal),
    left.length ? soft(`Still to do: ${left.map(s => s.agent).join(', ')}. Everything that was done is kept.`) : null,
    h(
      'button',
      {
        className: 'solid',
        onclick: () => {
          setStage('');
          carryOn();
        }
      },
      job.stage === 'dropped' ? 'Bring it back' : 'Carry on'
    ),
    ...job.steps.filter(s => s.out && s.kind !== 'plan').reverse().map(s => answerBox(s))
  ].filter(Boolean);
}
// Gemma's view before I decide. One message, and only when I ask for it.
let advising = '';
async function askWhetherToStop() {
  const job = db.job,
    id = job.id;
  if (advising) return;
  advising = id;
  draw(true);
  try {
    const text = await ask(
      `You are ${callName(db.boss)}, the boss of a team made of different AIs. I'm thinking of abandoning this project.\n\n${handoverOf(job)}\n\nTell me honestly, in under 200 words of plain text: what works already, what is left and what's in the way, another way to do it if there is one, if pausing would be better, and what you would do. It's my decision, not yours. Only use what is written here.`,
      new AbortController().signal,
      aiFor(db.boss)
    );
    // Looked up again, because syncing can swap it for a new copy
    const now = [db.job, ...db.jobs].find(j => j && j.id === id);
    if (now && text) {
      now.advice = { text, day: dayKey() };
      logJob(now, `${callName(db.boss)} gave a view on stopping it`);
      save();
    }
  } catch (e) {
    say(e.message);
  }
  advising = '';
  if (route().page === 'team' && !editingAgent) draw(true);
}

/* ----- The handover: made from what's saved, so it costs nothing and can't make things up ----- */
function handoverOf(job) {
  const done = job.steps.filter(s => s.out && s.kind !== 'plan'),
    left = job.steps.filter(s => !s.out && !s.skipped),
    skipped = job.steps.filter(s => s.skipped),
    brief = job.launch ? job.launch.brief : {},
    mine = (job.log || []).filter(x => x.text.startsWith('You ')),
    what = s => s.task || (s.ask ? `change it: ${s.ask}` : s.kind === 'plan' ? 'make the plan' : 'put it all together'),
    part = (title, lines) => (lines.length ? `\n\n## ${title}\n${lines.map(x => `- ${x}`).join('\n')}` : ''),
    line = s => `${s.agent}: ${what(s)}`;
  return (
    `# ${short(job.goal.split('\n')[0], 90)}\n\n${job.goal}\n\n**Where it is:** ${stateOf(job)}. Started ${shortDate(job.day)}.` +
    part('The brief', Object.keys(BRIEF_PARTS).filter(k => brief[k]).map(k => `${BRIEF_PARTS[k]}: ${brief[k]}`)) +
    part('What I decided', mine.map(x => `${x.text.replace(/\s+/g, ' ')} (${shortDate(dayKey(new Date(x.at)))})`)) +
    part('Done', done.map(s => `${line(s)} (${s.by || s.ai})`)) +
    part('Still to do', left.map(line)) +
    part('Skipped, so nobody checked these', skipped.map(line)) +
    part('Tested by opening it', testOf(job) ? [`${testOf(job).did.join(', ')}.`, ...testOf(job).problems] : []) +
    part('Worth knowing', warningsOf(job)) +
    (jobPage(job).html ? '\n\nThere is a page that opens. It is saved with the project.' : '')
  );
}
// The files are only made when it's opened
function folderHolder(job) {
  const box = h('div');
  setTimeout(() => {
    const d = box.closest('details');
    if (d) d.addEventListener('toggle', () => d.open && !box.firstChild && box.append(folderList(job)));
  });
  return box;
}
function projectTools() {
  const job = db.job,
    text = handoverOf(job),
    body = h('div', { className: 'md', innerHTML: markdown(text) }),
    over = isOver(job),
    full = () => `${text}\n\n## The answers in full\n\n${job.steps.filter(s => s.out).map(s => `### ${s.agent}\n${s.out}`).join('\n\n')}`;
  return h(
    'div',
    { className: 'project-tools' },
    h(
      'details',
      { id: 'handover' },
      h('summary', null, 'Handover'),
      body,
      h(
        'button',
        {
          className: 'quiet',
          onclick: async () => {
            let ok = copyNow(full());
            if (!ok)
              try {
                await navigator.clipboard.writeText(full());
                ok = true;
              } catch (e) {
                /* says so below */
              }
            say(ok ? 'Copied, with every answer in full. Any AI can carry on from it.' : 'Copying was blocked.');
          }
        },
        'Copy it with every answer'
      )
    ),
    (job.log || []).length
      ? h(
          'details',
          null,
          h('summary', null, 'What has happened'),
          ...[...job.log].reverse().map(x => soft(`${shortDate(dayKey(new Date(x.at)))} ${new Date(x.at).toTimeString().slice(0, 5)}. ${x.text}`))
        )
      : null,
    job.steps.length > 1 && job.stage !== 'dropped' ? outsideBox(job) : null,
    job.steps.length > 1 ? h('details', null, h('summary', null, 'Project folder'), soft('Everything made so far, with Word copies. Tap one to get it.'), h('button', { className: 'quiet', onclick: () => downloadFolder(job) }, 'Get the whole folder'), folderHolder(job)) : null,
    over ? null : h('details', null, h('summary', null, 'How urgent is it?'), h('div', { className: 'row' }, firstButton(job), dueBox(job))),
    over
      ? null
      : h(
          'details',
          { open: !!(job.advice || advising === job.id) },
          h('summary', null, 'Pause or abandon'),
          job.advice ? h('div', { className: 'md', innerHTML: markdown(job.advice.text) }) : null,
          h(
            'div',
            { className: 'row' },
            job.stage === 'paused'
              ? null
              : h(
                  'button',
                  {
                    className: 'quiet',
                    onclick: () => {
                      setStage('paused');
                      parkJob();
                      draw();
                      say('Paused. It is in your open projects.');
                    }
                  },
                  'Pause it'
                ),
            h(
              'button',
              {
                className: 'quiet',
                onclick: () => {
                  if (!confirm('Abandon this project? The work so far is kept, and you can bring it back.')) return;
                  setStage('dropped');
                  parkJob();
                  draw();
                  say('Abandoned. It is under Earlier projects if you change your mind.');
                }
              },
              'Abandon it'
            ),
            doesItself(aiFor(db.boss)) && !running
              ? h('button', { className: 'quiet', disabled: advising === job.id, onclick: askWhetherToStop }, advising === job.id ? `${callName(db.boss)} is thinking` : `Ask ${callName(db.boss)} first`)
              : null
          )
        )
  );
}
