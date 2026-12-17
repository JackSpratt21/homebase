// The office: a team meeting where every agent gives their own opinion, then the boss sums up.
'use strict';

// Everyone gets a name, so the team feels like people you can talk to
const PEOPLE = {
  Boss: 'Gemma',
  Planner: 'Priya',
  Researcher: 'Rex',
  'Fact checker': 'Faye',
  Designer: 'Dara',
  Artist: 'Aoife',
  Coder: 'Cian',
  'Second coder': 'Dev',
  Reviewer: 'Rory',
  'Security checker': 'Sam',
  Writer: 'Wren'
};
const personOf = a => (a && (a.person || PEOPLE[a.name])) || '';
const whoIs = a => (personOf(a) ? `${personOf(a)}, ${a.name}` : a.name);
const memberOf = name => (name === 'Boss' ? db.boss : db.agents.find(a => a.name === name));
let meetingBusy = null;

function meetingPrompt(agent, m) {
  const boss = agent === db.boss,
    said = m.turns
      .map(t => (t.me ? `Me: ${t.text}` : `${t.who}: ${t.text}`))
      .join('\n\n'),
    team = m.people.map(n => whoIs(memberOf(n))).join('; ');
  const job = boss
    ? `Sum up the meeting for me: where the team agrees, where it disagrees, and what you recommend I do, in under 150 words. Name who said what when it matters. Be honest if the idea is weak.`
    : `Give me your own honest opinion from your role, in under 120 words. Speak as yourself, in the first person. If you disagree with someone, say who and why. Don't repeat what others already said. If the idea is a bad one, say so plainly.`;
  return `You are ${personOf(agent) || agent.name}, the ${agent.name} in my team of AIs. Your role: ${agent.brief}\n\nWe're having a team meeting. In the room: ${team}, and ${whoIs(db.boss)} running it.\n\nWhat I want your opinions on: ${m.topic}${aboutMe(m.topic)}\n\nThe meeting so far:\n\n${said}\n\n${job}\n\nReply in plain text only, in one short message, with no headings and no images.`;
}

const canAuto = (agent, m) => !!brain() && (m.gemini || doesItself(agent.ai));
const nextUp = m => m.queue[0] && memberOf(m.queue[0]);

function addTurn(m, agent, text, standIn) {
  m.turns.push({ who: whoIs(agent), name: agent.name, text: text.trim(), ai: standIn ? 'Gemini' : agent.ai });
  m.queue.shift();
  save();
}

async function runMeeting() {
  const m = db.meeting;
  if (meetingBusy || !m) return;
  const me = new AbortController();
  meetingBusy = me;
  try {
    let a;
    while (db.meeting === m && (a = nextUp(m)) && canAuto(a, m)) {
      if (route().page === 'office') draw();
      const text = await ask(meetingPrompt(a, m), me.signal);
      if (!text) throw new Error(`${personOf(a)} said nothing. Try again.`);
      addTurn(m, a, text, brain() === 'Gemini' && a.ai !== 'Gemini');
    }
    say('');
  } catch (e) {
    say(
      e.name === 'AbortError'
        ? 'Paused the meeting.'
        : e instanceof TypeError
          ? 'Could not reach the AI. Check the Wi-Fi and try again.'
          : e.message
    );
  }
  meetingBusy = null;
  if (route().page === 'office') draw();
}

function startRound(m, people) {
  m.queue = [...people.filter(n => n !== 'Boss'), 'Boss'];
  save();
  draw();
  runMeeting();
}

function endMeeting() {
  if (meetingBusy) meetingBusy.abort();
  const m = db.meeting;
  if (m && m.turns.some(t => !t.me)) {
    db.meetings = [m, ...(db.meetings || [])].slice(0, 8);
  }
  db.meeting = null;
  save();
  draw();
}

function desk(agent, m, pick) {
  const name = agent.name,
    inRoom = m ? m.people.includes(name) || agent === db.boss : pick.has(name),
    now = m && m.queue[0] === name,
    spoke = m && m.turns.some(t => t.name === name);
  const initials = (personOf(agent) || name)
    .split(/\s+/)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return h(
    'button',
    {
      className: 'person' + (inRoom ? ' in' : '') + (now ? ' now' : '') + (agent === db.boss ? ' boss' : ''),
      onclick: () => {
        if (m || agent === db.boss) return;
        pick.has(name) ? pick.delete(name) : pick.add(name);
        draw();
      },
      'aria-pressed': String(inRoom)
    },
    h('span', { className: 'face' }, initials),
    h('b', null, personOf(agent) || name),
    h('span', null, `${agent === db.boss ? 'Boss' : name} · ${agent.ai}`),
    m && inRoom ? h('i', null, now ? (meetingBusy ? 'Talking…' : 'Your turn to ask') : spoke ? 'Spoke' : 'Listening') : null
  );
}

let picked_people = null;
function drawOffice(view) {
  const m = db.meeting;
  if (!picked_people) picked_people = new Set(db.agents.map(a => a.name));
  const pick = picked_people;
  const page = h(
    'div',
    { className: 'page office' },
    h('button', { className: 'quiet', onclick: () => go('team') }, '‹ AI team'),
    h('h1', null, 'The office'),
    soft(
      m
        ? `Meeting: ${m.topic}`
        : 'Ask the whole team what they think. Everyone gives their own view, then the boss sums it up. Tap someone to leave them out.'
    ),
    h('div', { className: 'desks' }, desk(db.boss, m, pick), ...db.agents.map(a => desk(a, m, pick)))
  );
  view.append(page);

  if (!m) {
    const topic = h('textarea', { rows: 4, placeholder: 'Such as: should my portfolio be one page or several?' }),
      gemini = h('input', { type: 'checkbox', checked: !!brain() });
    topic.setAttribute('aria-label', 'What to discuss');
    page.append(
      topic,
      brain()
        ? h('label', { className: 'tick' }, gemini, ` Let ${brain()} speak for everyone, so it runs by itself. Turn it off to ask each AI yourself.`)
        : soft('Without a Gemini key in Settings, you copy each question to their AI and paste the answer back.'),
      h(
        'button',
        {
          className: 'solid',
          onclick: () => {
            const t = topic.value.trim();
            if (!t) {
              say('Type what you want to discuss first.');
              return topic.focus();
            }
            const people = db.agents.map(a => a.name).filter(n => pick.has(n));
            if (!people.length) return say('Pick at least one person.');
            db.meeting = { topic: t, day: dayKey(), people, gemini: gemini.checked, turns: [{ me: true, text: t }], queue: [] };
            startRound(db.meeting, people);
          }
        },
        'Start the meeting'
      )
    );
    if ((db.meetings || []).length)
      page.append(
        h('h2', null, 'Earlier meetings'),
        ...db.meetings.map(old =>
          h(
            'button',
            {
              className: 'past',
              onclick: () => {
                db.meetings = db.meetings.filter(x => x !== old);
                db.meeting = { ...old, queue: [] };
                save();
                draw();
              }
            },
            `${old.topic} (${shortDate(old.day)})`
          )
        )
      );
    return;
  }

  page.append(
    ...m.turns.map(t => {
      const body = h('div', { className: 'md' });
      if (t.me) body.textContent = t.text;
      else body.innerHTML = markdown(t.text);
      return h(
        'div',
        { className: 'turn' + (t.me ? ' me' : '') },
        t.me ? h('b', null, 'You') : h('b', null, `${t.who}`, h('span', { className: 'soft' }, ` · ${t.ai}${t.ai === 'Gemini' && memberOf(t.name)?.ai !== 'Gemini' ? ' standing in' : ''}`)),
        body
      );
    })
  );

  const a = nextUp(m);
  if (meetingBusy && a) {
    page.append(
      h('p', { className: 'working' }, `${personOf(a) || a.name} is talking`),
      h('button', { className: 'quiet', onclick: () => meetingBusy && meetingBusy.abort() }, 'Pause')
    );
  } else if (a) {
    const box = h('textarea', { rows: 5, placeholder: `Paste ${a.ai}'s answer here` });
    box.setAttribute('aria-label', 'Answer');
    page.append(
      h('h2', null, `${whoIs(a)}'s turn`),
      h(
        'div',
        { className: 'row' },
        brain()
          ? h('button', { className: 'solid', onclick: () => { m.gemini = true; save(); runMeeting(); } }, `Let ${brain()} answer`)
          : null,
        h('button', { className: brain() ? 'quiet' : 'solid', onclick: () => sendTo(a.ai, meetingPrompt(a, m), a.link) }, `Copy and open ${a.ai}`)
      ),
      box,
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'solid',
            onclick: () => {
              if (!box.value.trim()) return say(`Paste ${personOf(a) || a.name}'s answer first.`);
              addTurn(m, a, box.value);
              draw();
              runMeeting();
            }
          },
          'Add their answer'
        ),
        h('button', { className: 'quiet', onclick: () => { m.queue.shift(); save(); draw(); runMeeting(); } }, 'Skip them')
      )
    );
  } else {
    const last = [...m.turns].reverse().find(t => !t.me);
    const reply = h('textarea', { rows: 3, placeholder: 'Reply to the team, or ask a follow-up' });
    reply.setAttribute('aria-label', 'Your reply');
    page.append(
      h(
        'div',
        { className: 'row' },
        last ? h('button', { className: 'quiet', onclick: () => speak(plain(last.text)) }, 'Read the summary out') : null,
        h(
          'button',
          {
            className: 'quiet',
            onclick: () => {
              const text = m.turns.map(t => `**${t.me ? 'Me' : t.who}:** ${t.text}`).join('\n\n');
              say(makeNote('Meeting: ' + short(m.topic, 50), 'Projects', null, text));
            }
          },
          'Save as a note'
        )
      ),
      reply,
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'solid',
            onclick: () => {
              const t = reply.value.trim();
              if (!t) return say('Type your reply first.');
              m.turns.push({ me: true, text: t });
              startRound(m, m.people);
            }
          },
          'Ask everyone again'
        ),
        h('button', { className: 'quiet', onclick: endMeeting }, 'End the meeting')
      )
    );
  }
}
