// The AI team room. You tell the boss what you want, the boss gives each agent a task,
// and the work is passed along until the boss signs it off.
// Roles are kept here, so they don't belong to any one AI's app.
'use strict';

let editingAgent = null;
const workers = () => db.agents.map(a => a.name);
const agentOf = step => (step.kind ? db.boss : db.agents.find(a => a.name === step.agent));
const currentStep = () => db.job && db.job.steps.find(s => !s.out && !s.skipped);

function workSoFar() {
  const done = db.job.steps.filter(s => s.out && s.kind !== 'plan');
  return done.length
    ? `\n\nWork so far:\n\n${done.map(s => `--- ${s.agent} (${s.ai}) ---\n${s.out}`).join('\n\n')}`
    : '';
}
function messageFor(step) {
  const { goal } = db.job;
  if (step.kind === 'plan') {
    const list = db.agents.map(a => `${a.name} (${a.ai}): ${a.brief}`).join('\n');
    return `You are the boss of a team made of different AIs. ${db.boss.brief}\n\nThe job: ${goal}\n\nYour team:\n${list}\n\nGive each agent you need one clear task, in the order they should work. Reply with one line per agent and nothing else, like this:\n${db.agents[0].name}: what they should do`;
  }
  if (step.kind === 'review')
    return `You are the boss of a team made of different AIs. ${db.boss.brief}\n\nThe job: ${goal}${workSoFar()}\n\nPut this together into one finished result. Say if anything is missing or needs to be redone, and by which agent.`;
  return `You are the ${step.agent} on a team made of different AIs. ${agentOf(step).brief}\n\nThe whole job: ${goal}\n\nThe boss wants you to: ${step.task}${workSoFar()}\n\nDo your part only. The next agent will read your answer, so be clear and complete. Answer in text, because pictures can't be passed on. If a chart or graph helps, write it as a Mermaid code block.`;
}

// Reads lines like "Builder: make the page" out of the boss's answer
function readPlan(text) {
  const steps = [];
  for (const line of text.split('\n')) {
    const m = line
      .replace(/[*_#`]/g, '')
      .match(/^\s*(?:\d+[.)]|[-•])?\s*([^:(–]+?)\s*(?:\([^)]*\))?\s*[:–]\s*(.+)$/);
    const agent = m && db.agents.find(a => a.name.toLowerCase() === m[1].trim().toLowerCase());
    if (agent) steps.push({ agent: agent.name, ai: agent.ai, task: m[2].trim(), out: '' });
  }
  return steps;
}

function drawTeam(view) {
  const step = currentStep(),
    box = h('div', { className: 'sky' }),
    panel = h('div', { className: 'desk' });
  const head = corner('tl', '‹ Home', db.job ? short(db.job.goal, 44) : 'AI team room', () => go('home'));
  view.append(h('div', { className: 'team' }, h('div', { className: 'table' }, box, head), panel));
  const planned = db.job && db.job.steps.length > 1;
  const items = db.agents.map(a => {
    const mine = db.job ? db.job.steps.filter(s => s.agent === a.name) : [],
      now = !!step && !step.kind && step.agent === a.name;
    const kind = now
      ? 'now'
      : mine.length && mine.every(s => s.out || s.skipped)
        ? 'life'
        : planned
          ? 'wait'
          : 'projects';
    return {
      key: a.name,
      title: `${a.name}, ${a.ai}`,
      kind,
      first: now,
      size: now ? 12 : 10,
      dive: false,
      open: () => edit(a)
    };
  });
  if (db.agents.length < 10)
    items.push({
      key: 'add',
      title: 'Add an agent',
      kind: 'add',
      size: 6,
      dive: false,
      open: () => edit({ name: '', ai: 'ChatGPT', brief: '' })
    });
  sky = new Orbit(box, {
    centre: { title: `Boss, ${db.boss.ai}`, on: !!step && !!step.kind, open: () => edit(db.boss) },
    rings: [{ name: '', items }],
    margin: [40, 0, 0, 0]
  });
  panel.append(
    ...(editingAgent ? agentForm(editingAgent) : !db.job ? newJob() : step ? turn(step) : finished())
  );
}
function edit(agent) {
  editingAgent = agent;
  draw();
}

function newJob() {
  const goal = h('textarea', { rows: 5, placeholder: 'What do you want done?' }),
    suits = h('p', { className: 'soft' });
  goal.setAttribute('aria-label', 'The job');
  goal.oninput = () => {
    const t = goal.value.trim();
    suits.textContent = t ? `Only need one answer? ${pickAI(t).ai} suits this on its own.` : '';
  };
  const start = () => {
    if (!goal.value.trim()) {
      say('Type the job first.');
      return goal.focus();
    }
    db.job = {
      goal: goal.value.trim(),
      day: dayKey(),
      steps: [{ agent: 'Boss', ai: db.boss.ai, kind: 'plan', out: '' }]
    };
    save();
    draw();
  };
  return [
    h('h1', null, 'Tell the boss'),
    soft('The boss decides who does what.'),
    goal,
    suits,
    h('button', { className: 'solid', onclick: start }, 'Give it to the boss'),
    ...(db.jobs.length
      ? [
          h('h2', null, 'Earlier jobs'),
          ...db.jobs.slice(0, 5).map(j =>
            h(
              'button',
              {
                className: 'past',
                onclick: () => {
                  db.job = j;
                  save();
                  draw();
                }
              },
              j.goal
            )
          )
        ]
      : [])
  ];
}
// Saves an answer and moves on. Returns false if the boss's plan could not be read.
function accept(step, text, by) {
  const { steps } = db.job;
  if (step.kind === 'plan') {
    const tasks = readPlan(text);
    if (!tasks.length) return false;
    steps.push(...tasks, { agent: 'Boss', ai: db.boss.ai, kind: 'review', out: '' });
  }
  step.out = text;
  if (by) step.by = by;
  save();
  return true;
}

// Lets one free AI play every role, one after another
let running = null;
async function runTeam() {
  const job = db.job,
    me = new AbortController();
  running = me;
  const show = () => {
    if (route().page === 'team' && !editingAgent) draw();
  };
  try {
    for (let step = currentStep(), tries = 0; step; step = currentStep()) {
      show();
      say(`${step.agent} is working.`);
      const text = await ask(messageFor(step), me.signal);
      if (db.job !== job) return;
      if (!text) throw new Error(`${step.agent} sent back nothing. Try again.`);
      if (!accept(step, text, brain()) && ++tries > 1)
        throw new Error('The boss did not give a clear plan. Try wording the job differently.');
    }
    running = null;
    show();
    say('The job is finished.');
    if (route().page !== 'team') speak('Your team has finished the job.');
  } catch (e) {
    if (running === me) running = null;
    show();
    say(
      e.name === 'AbortError'
        ? 'Stopped. You can carry on from here.'
        : e instanceof TypeError
          ? 'Could not reach the AI. Check the Wi-Fi and try again.'
          : e.message
    );
  }
}
const stopTeam = () => {
  if (running) running.abort();
  running = null;
};

function answerBox(s, open) {
  const copy = h(
    'button',
    {
      className: 'quiet',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(s.out);
          say('Copied.');
        } catch (e) {
          say('Copying was blocked.');
        }
      }
    },
    'Copy this'
  );
  const body = h('div', { className: 'md', innerHTML: markdown(s.out) });
  drawCharts(body);
  return h(
    'details',
    { open: !!open },
    h('summary', null, s.agent, h('span', { className: 'soft' }, ` ${s.by || s.ai}`)),
    body,
    copy
  );
}
function turn(step) {
  const { steps } = db.job,
    next = steps[steps.indexOf(step) + 1],
    plan = step.kind === 'plan',
    auto = brain();
  const what = plan
    ? 'Splits the job up and picks the agents.'
    : step.kind
      ? 'Checks everything and puts it together.'
      : step.task;
  const top = [
    plan ? soft('First') : soft(`Turn ${steps.indexOf(step)} of ${steps.length - 1}`),
    h('h1', null, step.agent),
    h('p', null, what)
  ];
  const rest = [
    ...(plan
      ? []
      : [
          h('h2', null, 'The plan'),
          ...steps
            .filter(s => s.task)
            .map(s =>
              h(
                'p',
                { className: s.out || s.skipped ? 'soft gone-by' : 'soft' },
                h('b', null, s.agent),
                ' ' + s.task
              )
            )
        ]),
    ...steps
      .filter(s => s.out && !s.kind)
      .reverse()
      .map(s => answerBox(s))
  ];
  if (running)
    return [
      ...top,
      h('p', { className: 'working' }, `${auto} is doing this one`),
      h('button', { className: 'quiet', onclick: stopTeam }, 'Stop here'),
      ...rest
    ];

  const answer = h('textarea', { rows: auto ? 4 : 7, placeholder: `Paste ${step.ai}'s answer here` });
  answer.setAttribute('aria-label', 'Answer');
  const pass = () => {
    const text = answer.value.trim();
    if (!text) return say(`Paste ${step.ai}'s answer first.`);
    if (!accept(step, text))
      return say(
        `I could not find any tasks in that. Each line should start with a name, like "${workers()[0]}: ".`
      );
    draw();
    const now = currentStep();
    say(now ? `${now.agent} is up next.` : 'The job is finished.');
  };
  const copy = h(
    'button',
    {
      className: auto ? 'quiet' : 'solid',
      onclick: () => sendTo(step.ai, messageFor(step), agentOf(step)?.link)
    },
    `Copy and open ${step.ai}`
  );
  return [
    ...top,
    ...(auto
      ? [
          h('button', { className: 'solid', onclick: runTeam }, plan ? 'Run the whole job' : 'Run the rest'),
          soft(`${auto} plays every role. Or do this turn by hand:`),
          copy
        ]
      : [
          copy,
          h('button', { className: 'quiet', onclick: () => go('settings') }, 'Make the team run by itself')
        ]),
    answer,
    h(
      'div',
      { className: 'row' },
      h(
        'button',
        { className: auto ? 'quiet' : 'solid', onclick: pass },
        plan ? 'Hand out the work' : next ? `Pass to ${next.agent}` : 'Finish the job'
      ),
      plan
        ? null
        : h(
            'button',
            {
              className: 'quiet',
              onclick: () => {
                step.skipped = true;
                save();
                draw();
              }
            },
            'Skip'
          ),
      h('button', { className: 'quiet', onclick: dropJob }, 'Stop the job')
    ),
    ...rest
  ];
}
function dropJob() {
  if (confirm('Stop this job and clear its answers?')) {
    stopTeam();
    db.job = null;
    save();
    draw();
  }
}
function finished() {
  const job = db.job,
    parts = job.steps.filter(s => s.out && s.kind !== 'plan').reverse();
  const keep = () => {
    db.jobs = [job, ...db.jobs.filter(j => j.goal !== job.goal)].slice(0, 20);
    db.job = null;
    save();
  };
  const toNote = () => {
    keep();
    say(
      makeNote(
        job.goal.slice(0, 50),
        'Projects',
        null,
        parts.map(s => `## ${s.agent}\n${s.out}`).join('\n\n')
      )
    );
  };
  return [
    h('h1', null, 'Job finished'),
    soft(job.goal),
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid', onclick: toNote }, 'Save as a project'),
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            keep();
            draw();
          }
        },
        'New job'
      )
    ),
    ...parts.map((s, i) => answerBox(s, i === 0))
  ];
}
function agentForm(agent) {
  const boss = agent === db.boss,
    helper = db.helpers.includes(agent),
    isNew = !boss && !helper && !db.agents.includes(agent),
    name = h('input', { value: agent.name, placeholder: 'Such as Tester', disabled: boss || helper }),
    brief = h('textarea', { rows: 5, value: agent.brief, placeholder: 'What this agent does, and how' });
  const link = h('input', {
    type: 'url',
    value: agent.link || '',
    placeholder: 'https://',
    autocapitalize: 'off'
  });
  const ai = h(
      'select',
      null,
      ...Object.keys(AIS).map(x => h('option', { value: x, selected: x === agent.ai }, x))
    ),
    busy = db.job && db.job.steps.some(s => s.agent === agent.name);
  const close = () => {
    editingAgent = null;
    if (helper) go('helper', agent.name);
    else draw();
  };
  const store = () => {
    const to = name.value.replace(/[:()*]/g, '').trim();
    if (!to) return say('Give the agent a name.');
    const url = link.value.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) return say('The project link should start with https://');
    if (
      !boss &&
      !helper &&
      [db.boss, ...db.agents].some(a => a !== agent && a.name.toLowerCase() === to.toLowerCase())
    )
      return say(`You already have a ${to}.`);
    if (db.job && !helper)
      db.job.steps
        .filter(s => s.agent === agent.name)
        .forEach(s => {
          s.agent = to;
          if (!s.out) s.ai = ai.value;
        });
    Object.assign(agent, { name: to, ai: ai.value, brief: brief.value.trim(), link: url });
    if (isNew) db.agents.push(agent);
    save();
    close();
    say(`${to} is ready.`);
  };
  const remove = () => {
    db.agents = db.agents.filter(a => a !== agent);
    save();
    edit(null);
  };
  return [
    h('h1', null, isNew ? 'New agent' : agent.name),
    h(
      'div',
      { className: 'form one' },
      h('label', null, 'Name', name),
      h('label', null, 'Runs on', ai),
      h('label', null, 'Its role', brief),
      h('label', null, 'Project link, so it opens there and not in a blank chat', link)
    ),
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid', onclick: store }, 'Save'),
      h('button', { className: 'quiet', onclick: close }, 'Cancel'),
      !isNew && !boss && !helper && !busy && db.agents.length > 1
        ? h('button', { className: 'quiet', onclick: remove }, 'Remove')
        : null
    )
  ];
}
