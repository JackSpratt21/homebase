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
  'Systems architect': 'Atlas',
  'Data analyst': 'Nova',
  Tester: 'Pixel', // opens and presses what the team makes, see quality.js
  Writer: 'Wren',
  Visualiser: 'Iris' // she draws the ideas, see pictures.js
};
const personOf = a => (a && (a.person || PEOPLE[a.name])) || '';
const whoIs = a => (personOf(a) ? `${personOf(a)}, ${a.name}` : a.name);
const memberOf = name => (name === 'Boss' ? db.boss : name === VISUALISER.name ? VISUALISER : db.agents.find(a => a.name === name));
let meetingBusy = null;

// What the team is sent about the meeting so far. A long meeting is cut down to Gemma's last
// summary and what came after it, so free models stay quick.
const lineOf = t =>
  t.me ? `Me: ${t.text}` : `${t.who}${t.second ? ` (second opinion on ${t.second})` : ''}: ${t.text.slice(0, t.ideas ? 6000 : 1500)}`;
function meetingSoFar(m) {
  const all = m.turns.slice(1),
    text = all.map(lineOf).join('\n\n');
  if (text.length < 7000) return text;
  const at = all.map(t => t.name === 'Boss' && !t.second).lastIndexOf(true),
    after = at >= 0 ? all.slice(at + 1) : all;
  return [
    at >= 0 ? `Gemma's summary so far:\n${all[at].text}` : '(Earlier parts of the meeting are left out to keep this short.)',
    ...after.slice(-12).map(lineOf)
  ].join('\n\n');
}
// If I've added something since the start, that's what they should answer first
function latest(m) {
  const me = [...m.turns].reverse().find(t => t.me);
  return me && me !== m.turns[0] ? `\n\nWhat I just said, so answer this first: ${me.text}` : '';
}
function meetingPrompt(agent, m) {
  if (combing(m)) return combPrompt(agent, m); // going through a whole file (teamfiles.js)
  const boss = agent === db.boss,
    said = meetingSoFar(m) || '(Nobody has spoken yet.)',
    team = m.people.map(n => whoIs(memberOf(n))).join('; ');
  const job = boss && m.kind === 'debrief'
    ? `Give me the weekly debrief in under 180 words: what went well, what slipped, and the three things to focus on next week across college, gym and projects. Use what the team said. Be straight with me if I slacked.`
    : m.kind === 'debrief' && !boss
      ? `From your role only, look back at my week in under 80 words: one thing that went well, one thing to fix, and one thing you'd do next week. If my week has nothing for your role, say so in one line.`
      : boss
    ? `Sum up the meeting for me: where the team agrees, where it disagrees, and what you recommend I do, in under 150 words. Name who said what when it matters. Be honest if the idea is weak.${ideasIn(m).length ? ` ${personOf(VISUALISER)} has drawn the numbered ideas and I'm looking at the pictures, so call each idea by its number and name, and say which one or two you'd do first.` : ''}`
    : `Give me your own honest opinion from your role, in under 120 words. Speak as yourself, in the first person. If you disagree with someone, say who and why. Don't repeat what others already said. If the idea is a bad one, say so plainly.`;
  return `You are ${personOf(agent) || agent.name}, the ${agent.name} in my team of AIs. Your role: ${agent.brief}\n\nWe're having a team meeting. In the room: ${team}, and ${whoIs(db.boss)} running it.\n\nWhat I want your opinions on: ${m.topic}${m.kind === 'debrief' ? '' : aboutMe(m.topic)}${rememberedIn(m)}${filesPrompt(`${m.topic} ${lastFromMe(m)}`, 40000)}${experienceOf([agent], `${m.topic} ${lastFromMe(m)}`)}${numbersAsk(agent, m)}\n\nThe meeting so far:\n\n${said}${latest(m)}\n\n${job}\n\nReply in plain text only, in one short message, with no headings and no images.`;
}

// Answers by itself if its own AI is connected, or if you let Gemini stand in for the rest
const canAuto = (agent, m) => agent === VISUALISER ? canDraw() : doesItself(aiFor(agent)) || (!!brain() && !!m.gemini);
const nextUp = m => m.queue[0] && memberOf(m.queue[0]);

function addTurn(m, agent, text, by) {
  m.turns.push({ who: whoIs(agent), name: agent.name, text: text.trim(), ai: by || aiFor(agent), meant: aiFor(agent), ...(m.numbers ? { nums: numbersGiven(agent, m) } : {}), ...(combing(m) ? (agent === db.boss ? { verdict: true } : { read: shareOf(m) }) : {}) });
  if (agent === db.boss) m.combing = false;
  m.queue.shift();
  m.paused = null;
  save();
}
// Remembers whose turn was paused, so Unpause can put the same person back to work.
// inPlace means Gemini was standing in for them.
function pauseTurn(m, a, inPlace) {
  if (db.meeting !== m) return; // ended, not paused
  m.paused = { name: a.name, inPlace };
  save();
}
const isPaused = (m, a) => !!(m.paused && a && m.paused.name === a.name);
function unpause(m, a) {
  if (meetingBusy) return;
  const inPlace = isPaused(m, a) && m.paused.inPlace;
  m.paused = null;
  save();
  say('');
  return inPlace ? standIn(m, a) : runMeeting();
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
      if (a === VISUALISER) {
        // Whatever goes wrong with the pictures, Gemma still gets to sum up
        try {
          if (!(await visualise(m, me.signal))) say('There were no new ideas to draw.');
        } catch (e) {
          if (me.signal.aborted) {
            pauseTurn(m, a, false);
            throw e;
          }
          m.skipped = [...(m.skipped || []), `${personOf(a)}: ${e.message}`];
          say(`${personOf(a)} couldn't draw the ideas. ${e.message}`);
        }
        m.queue.shift();
        save();
        continue;
      }
      const ai = aiFor(a),
        own = doesItself(ai);
      m.since = Date.now();
      let text = '';
      try {
        // A speaker gets two and a half minutes, then the meeting moves on without them
        text = await ask(meetingPrompt(a, m), me.signal, own ? ai : undefined, 150000);
      } catch (e) {
        if (e.name === 'AbortError' && me.signal.aborted) {
          pauseTurn(m, a, false);
          throw e;
        }
        if (!e.late && !e.busy && !/busy|took too long|would answer|no free/i.test(e.message)) throw e;
        m.queue.shift();
        m.skipped = [...(m.skipped || []), `${personOf(a) || a.name}: ${e.message}`];
        save();
        say(`Skipped ${personOf(a) || a.name}. ${e.message}`);
        continue;
      }
      if (!text) {
        m.queue.shift();
        save();
        continue;
      }
      addTurn(m, a, text, own ? answeredBy(ai) : brain());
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

// The ones that answer by themselves go first, then the ones you copy and paste, so those
// (like Claude and ChatGPT) see everyone else's view. The boss always sums up last.
// Just this one turn, when their own AI is out of messages
async function standIn(m, a) {
  if (meetingBusy) return;
  const me = new AbortController();
  meetingBusy = me;
  try {
    draw();
    const text = await ask(meetingPrompt(a, m), me.signal, undefined, 150000);
    if (text) addTurn(m, a, text, brain());
  } catch (e) {
    const stopped = e.name === 'AbortError';
    if (stopped) pauseTurn(m, a, true);
    say(stopped ? 'Paused the meeting.' : e.message);
  } finally {
    meetingBusy = null;
    draw();
  }
  // Paused means paused, even if they could answer by themselves
  if (!isPaused(m, a)) runMeeting();
}
/* ----- Second opinion: someone on a different AI checks one answer ----- */
// Picks a person whose AI answers by itself and isn't the AI that gave the answer.
// The Reviewer and Fact checker go first, because checking is their job.
function secondFor(m, t) {
  const order = ['Reviewer', 'Fact checker', 'Security checker', 'Second coder', 'Boss'],
    all = [db.boss, ...db.agents]
      .filter(x => x.name !== t.name && doesItself(aiFor(x)))
      .sort((x, y) => (order.indexOf(x.name) + 1 || 99) - (order.indexOf(y.name) + 1 || 99)),
    other = all.find(x => aiFor(x) !== t.ai && aiFor(x) !== t.meant);
  return other || all[0] || null;
}
const secondPrompt = (m, t, who) =>
  `You are ${personOf(who) || who.name}, the ${who.name} in my team of AIs. Your role: ${who.brief}

We're in a team meeting about: ${m.topic}

${t.who} said:

${t.text}

Give me an honest second opinion on just that answer, in under 90 words. Say plainly if you agree or not. Think about what fits me: I'm a student building things for myself, so call out anything that is overkill, wrong or missing. Plain text only.`;
function addSecond(m, t, who, text, by) {
  let at = m.turns.indexOf(t) + 1;
  while (m.turns[at] && m.turns[at].second === t.who) at++;
  m.turns.splice(at, 0, {
    who: whoIs(who),
    name: who.name,
    text: text.trim(),
    ai: by,
    meant: aiFor(who),
    second: t.who
  });
  save();
}
let secondAsk = null; // a second opinion you're getting by hand: { m, t, who }
// Pick anyone on the team. The ones whose AI answers by itself go straight away,
// the others (like Claude and ChatGPT) get copy and paste, like any other turn.
function secondPicker(m, t, best) {
  const people = [db.boss, ...db.agents].filter(x => x.name !== t.name),
    pick = h(
      'select',
      null,
      ...people.map(x =>
        h(
          'option',
          { value: x.name, selected: x === best },
          `${personOf(x) || x.name} (${aiFor(x)}${doesItself(aiFor(x)) ? '' : ', by hand'})`
        )
      )
    );
  pick.setAttribute('aria-label', 'Who gives the second opinion');
  return h(
    'div',
    { className: 'row second-pick' },
    h(
      'button',
      {
        className: 'quiet small',
        onclick: () => {
          const who = memberOf(pick.value);
          if (!who) return;
          if (doesItself(aiFor(who))) return secondOpinion(m, t, who);
          secondAsk = { m, t, who };
          draw();
        }
      },
      'Get a second opinion from'
    ),
    pick
  );
}
function secondByHand(m, t, who) {
  const ai = aiFor(who),
    box = h('textarea', { rows: 4, placeholder: `Paste ${ai}'s answer here` });
  box.setAttribute('aria-label', 'Second opinion');
  return h(
    'div',
    { className: 'second-hand' },
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid', onclick: () => sendTo(ai, secondPrompt(m, t, who), ai === who.ai ? who.link : '') }, `Copy and open ${ai}`),
      h('button', { className: 'quiet', onclick: () => ((secondAsk = null), draw()) }, 'Cancel')
    ),
    box,
    h(
      'button',
      {
        className: 'solid',
        onclick: () => {
          if (!box.value.trim()) return say(`Paste ${ai}'s answer first.`);
          addSecond(m, t, who, box.value, ai);
          secondAsk = null;
          draw();
        }
      },
      `Add ${personOf(who) || who.name}'s second opinion`
    )
  );
}
let busyNote = ''; // who is writing outside the normal turns, like a second opinion
async function secondOpinion(m, t, who) {
  if (meetingBusy) return;
  const me = new AbortController(),
    ai = aiFor(who);
  meetingBusy = me;
  busyNote = `${personOf(who) || who.name} is writing a second opinion on ${t.who}…`;
  draw();
  try {
    const text = await ask(secondPrompt(m, t, who), me.signal, orCan(ai) ? ai : undefined, 150000);
    if (text) addSecond(m, t, who, text, answeredBy(ai));
    else say(`${personOf(who) || who.name} sent back nothing. Try someone else.`);
    if (text) say('');
  } catch (e) {
    say(e.name === 'AbortError' ? 'Stopped. Pick someone else if you like.' : `${e.message} Pick someone else if you like.`);
  } finally {
    meetingBusy = null;
    busyNote = '';
    draw();
  }
}

/* ----- Reading the whole meeting out ----- */
let reading = null; // { turn, who, voices, timer } while it's being read
// Links and symbols sound awful out loud
const sayable = text =>
  plain(text)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'a link')
    .replace(/^\s*(?:#+|[-+>])\s+/gm, '')
    .replace(/\s*\|\s*/g, ', ');
// Browsers can cut off one very long speech, so it goes in a few sentences at a time
function inPieces(text) {
  const out = [];
  for (const line of text.split(/\n+/)) {
    let piece = '';
    for (const word of line.split(/\s+/).filter(Boolean)) {
      const ended = /[.!?]$/.test(piece) && piece.length > 120;
      if (piece && (ended || piece.length + word.length > 240)) {
        out.push(piece);
        piece = '';
      }
      piece += (piece ? ' ' : '') + word;
    }
    if (piece) out.push(piece);
  }
  return out;
}
function turnAloud(m, t) {
  if (t === m.turns[0]) return m.kind === 'debrief' ? 'Your weekly debrief.' : `The meeting was about this. ${sayable(t.text)}`;
  return `${t.me ? 'You said' : t.who + (t.second ? `, with a second opinion on ${t.second}` : '')}.\n${sayable(t.text)}`;
}
function readMeeting(m) {
  if (!window.speechSynthesis) return say('This browser cannot read out loud.');
  stopReading();
  stopRadio();
  speechSynthesis.cancel();
  const mine = { turn: m.turns[0], who: 'Starting', voices: [], quiet: 0 };
  reading = mine;
  for (const t of m.turns)
    for (const piece of inPieces(turnAloud(m, t))) {
      const u = new SpeechSynthesisUtterance(piece);
      u.lang = 'en-GB';
      u.onstart = () => {
        if (reading !== mine) return;
        mine.turn = t;
        mine.who = t.me ? 'You' : t.who;
        showReading();
      };
      mine.voices.push(u); // kept, because Safari can lose the ones nothing points at
      speechSynthesis.speak(u); // all of them now, while it still counts as your tap
    }
  // Checks if it's finished, because Safari sometimes forgets to say
  mine.timer = setInterval(() => {
    mine.quiet = speechSynthesis.speaking || speechSynthesis.pending ? 0 : mine.quiet + 1;
    if (mine.quiet > 3) stopReading();
  }, 500);
  showReading();
}
function stopReading() {
  if (!reading) return;
  clearInterval(reading.timer);
  reading = null;
  speechSynthesis.cancel();
  showReading();
}
// Changes the page without drawing it again, so a reply you're typing isn't lost
function showReading() {
  const page = document.querySelector('.page.office');
  if (!page) return;
  tvShow();
  const at = reading && db.meeting ? String(db.meeting.turns.indexOf(reading.turn)) : '';
  page.querySelectorAll('.turn').forEach(el => el.classList.toggle('aloud', !!at && el.dataset.turn === at));
  const said = page.querySelector('.said');
  if (said && at && said.querySelector('.aloud')) said.open = true;
  let bar = page.querySelector('.reading');
  if (!reading) return bar && bar.remove();
  if (!bar) {
    bar = h('div', { className: 'reading' }, h('span'), h('button', { className: 'solid', onclick: stopReading }, 'Stop reading'));
    page.append(bar);
  }
  bar.firstChild.textContent = `Reading out: ${reading.who}`;
}
window.addEventListener('hashchange', () => {
  roomAt = {};
  if (location.hash !== '#office/room') stopReading();
});
window.addEventListener('pagehide', stopReading);

function startRound(m, people) {
  stopReading();
  roomAt = {}; // back up to the TV
  let rest = people.filter(n => n !== 'Boss' && memberOf(n));
  if (m.combing) {
    // Nobody is asked to read nothing
    const todo = combLeft(m);
    if (todo.length) {
      const auto = rest.filter(n => canAuto(memberOf(n), m));
      rest = combTurns(fileById(m.comb), todo, auto.length ? auto : rest);
    }
    else m.combing = false;
  }
  m.skipped = [];
  m.paused = null;
  m.queue = [
    ...rest.filter(n => canAuto(memberOf(n), m)),
    ...rest.filter(n => !canAuto(memberOf(n), m)),
    ...(m.pictures && canDraw() ? [VISUALISER.name] : []),
    'Boss'
  ];
  save();
  draw();
  runMeeting();
}

// Turns what the meeting agreed into a job for the team, with the boss's summary as the plan
function toJob(m) {
  const sum = m.comb && hasRead(m) ? summaryIn(m) : [...m.turns].reverse().find(t => t.name === 'Boss' && !t.second),
    mine = m.turns.filter(t => t.me).slice(1).map(t => '- ' + t.text);
  draftJob(
    `${m.kind === 'debrief' ? 'Next week, from our debrief' : m.topic}\n\nWhat we agreed in the team meeting:\n${sum ? sum.text : m.turns.filter(t => !t.me).map(t => `${t.who}: ${t.text}`).join('\n')}` +
    (mine.length ? `\n\nWhat I added:\n${mine.join('\n')}` : ''),
    'Here is the plan from the meeting. Check it, pick what it should be, then give it to the boss.',
    { meeting: idOf(m) }
  );
}
function endMeeting() {
  stopReading();
  if (meetingBusy) meetingBusy.abort();
  const m = db.meeting;
  if (m && m.turns.some(t => !t.me)) {
    db.meetings = keepMeetings([m, ...(db.meetings || [])]);
    dropOldPictures();
  }
  db.meeting = null;
  save();
  draw();
  // So the team remembers what was agreed, and not only what was suggested
  if (m && keys.gemini && m.kind !== 'debrief' && notesDue(m)) writeNotes(idOf(m));
}

// Everyone in the meeting, and whose turn it is
function whoIsIn(m) {
  return h(
    'div',
    { className: 'in-room' },
    ...inMeeting(m).map(a => {
      const now = m.queue[0] === a.name,
        spoke = m.turns.some(t => t.name === a.name);
      return h(
        'div',
        { className: now ? 'now' : spoke ? 'spoke' : '' },
        h('b', null, callName(a)),
        h('i', null, now ? (meetingBusy ? (a === VISUALISER ? 'Drawing' : 'Talking') : isPaused(m, a) ? 'Paused' : canAuto(a, m) ? 'Up next' : 'Your turn to ask') : spoke ? 'Spoke' : 'Listening')
      );
    })
  );
}
// What one person said
function turnCard(m, t) {
  const body = h('div', { className: 'md' });
  if (t.me && m.kind === 'debrief' && t === m.turns[0])
    return h('details', { className: 'turn me', 'data-turn': m.turns.indexOf(t) }, h('summary', null, 'What the team was given about your week'), h('div', { className: 'md' }, t.text));
  if (t.me) body.textContent = t.text;
  else if (t.ideas) body.append(ideaGallery(m, t));
  else body.innerHTML = markdown(t.text);
  const second = !t.me && !t.ideas && !t.second && !meetingBusy && secondFor(m, t),
    asking = secondAsk && secondAsk.m === m && secondAsk.t === t ? secondAsk.who : null;
  return h(
    'div',
    { className: 'turn' + (t.me ? ' me' : '') + (t.second ? ' second' : '') + (t.nums ? ' brought' : ''), 'data-turn': m.turns.indexOf(t) },
    t.nums && memberOf(t.name) ? smallRadar(t.name) : null,
    t.second ? soft(`Second opinion on ${t.second}`) : null,
    t.me ? h('b', null, 'You') : h('b', null, `${t.who}`, h('span', { className: 'soft' }, ` · ${t.ai}${t.meant ? (t.ai !== t.meant ? ` standing in for ${t.meant}` : '') : t.ai === 'Gemini' && memberOf(t.name)?.ai !== 'Gemini' ? ' standing in' : ''}`)),
    body,
    t.nums ? h('details', { className: 'nums' }, h('summary', null, 'The numbers they were given'), h('p', { className: 'soft' }, t.nums)) : null,
    asking ? secondByHand(m, t, asking) : !t.me && !t.ideas && !t.second && !meetingBusy ? secondPicker(m, t, second) : null
  );
}

let picked_people = null;
let roomAt = {}; // the meeting on screen and how far down you were: { m, top }
let saidOpen = false; // the earlier answers stay open while the meeting carries on
function drawOffice(view, part) {
  if (part === 'projects') return drawProjects(view);
  if (/^projects\//.test(part)) return drawFilePage(view, part.slice(9));
  if (part === 'command') return drawCommand(view);
  if (part === 'doing') return drawDoing(view);
  if (part === 'ideas') return drawIdeas(view);
  if (/^portfolio(\/|$)/.test(part)) return drawPortfolio(view, part.slice(10));
  if (/^own(\/|$)/.test(part)) return drawOwn(view, part.slice(4));
  if (part === 'diary') return drawDiary(view);
  if (part === 'files') return drawTeamFiles(view);
  if (/^data(\/|$)/.test(part)) return drawData(view, part.slice(5));
  if (part !== 'room') return drawFloor(view);
  const m = db.meeting;
  wasInOffice = true;
  if (!picked_people) picked_people = new Set([...regulars().map(a => a.name), VISUALISER.name]);
  const pick = picked_people,
    main = h('div', { className: 'room-main' }),
    side = h('aside');
  // Everything below goes in the main column
  const page = { append: (...x) => main.append(...x.filter(y => y !== '' && y !== null)) };
  const vote = voteButton(),
    ring = callButton(m ? 'Call them about this' : 'Call the team');
  vote.textContent = 'Vote on it';
  vote.className = ring.className = 'hq-button';
  const chosen = () => [...[...db.agents, VISUALISER].filter(a => pick.has(a.name)), db.boss],
    room = tvRoom(m, m ? inMeeting(m) : chosen(), m ? roomButtons(m) : null),
    back = h('button', { className: 'hq-button', onclick: () => go('office') }, '‹ Office'),
    whole = h(
      'div',
      { className: 'page office' },
      room,
      h('header', { className: 'room-top' }, back, m ? h('h1', null, m.kind === 'debrief' ? 'Weekly debrief' : titleOf(m, 140)) : null),
      m
        ? whoIsIn(m)
        : h(
            'div',
            { className: 'who', role: 'group', 'aria-label': 'Who is in the meeting' },
            ...[...db.agents, VISUALISER].map(a =>
              h(
                'button',
                {
                  'aria-pressed': String(pick.has(a.name)),
                  onclick: e => {
                    pick.has(a.name) ? pick.delete(a.name) : pick.add(a.name);
                    e.currentTarget.setAttribute('aria-pressed', String(pick.has(a.name)));
                    room.sit(chosen());
                  }
                },
                callName(a),
                h('i', null, a === VISUALISER ? (canDraw() ? 'Draws the ideas' : 'Needs a Gemini key') : a.name)
              )
            )
          ),
      h('div', { className: 'room-body' }, main, side)
    );
  view.append(whole);
  fitRoom(whole, room);
  main.append(h('div', { className: 'row room-more' }, vote, meetingBusy ? null : ring));
  if (m) {
    tvShow();
    // A new answer draws the page again. If you were reading further down, you stay there
    const top = roomAt.m === m ? roomAt.top : 0;
    roomAt = { m, top };
    queueMicrotask(() => {
      whole.scrollTop = top;
      whole.onscroll = () => (roomAt = { m, top: whole.scrollTop });
    });
  }

  if (!m) {
    const topic = h('textarea', { rows: 4, placeholder: 'Such as: should my portfolio be one page or several?' }),
      gemini = h('input', { type: 'checkbox', checked: false }),
      numbers = h('input', { type: 'checkbox', checked: !!statsStart() });
    topic.setAttribute('aria-label', 'What to discuss');
    page.append(
      // The debrief is about college, the gym and projects, which only Homebase knows
      OWN_APP
        ? ''
        : h(
            'button',
            { className: 'quiet', onclick: startDebrief },
            debriefDue() ? 'Start the weekly debrief ›' : `Run the weekly debrief again (last one ${shortDate(db.lastDebrief)}) ›`
          ),
      topic,
      h('label', { className: 'tick' }, numbers, ' Everyone brings their numbers. They back up what they say with what they’ve really done. No extra messages.'),
      brain()
        ? h(
            'label',
            { className: 'tick' },
            gemini,
            ` Let ${brain()} stand in for the AIs that can't answer by themselves. Faster, but they won't be real second opinions.`
          )
        : '',
      filesLine(),
      soft(
        keys.openrouter
          ? 'Gemini, DeepSeek, Mistral and Llama answer by themselves. For Claude, ChatGPT and the others you copy the question across and paste their answer back.'
          : 'Add a free OpenRouter key in Settings and DeepSeek, Mistral and Llama answer by themselves. For the others you copy the question across and paste their answer back.'
      ),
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
            const fix = toldToFix(t, null);
            if (fix) return openFilePage(fix), startFixing(fix, [], { said: t });
            const people = db.agents.map(a => a.name).filter(n => pick.has(n));
            if (!people.length && !pick.has('Boss')) return say('Pick at least one person.');
            db.meeting = { topic: t, day: dayKey(), people, gemini: gemini.checked, numbers: numbers.checked, pictures: pick.has(VISUALISER.name), turns: [{ me: true, text: t }], queue: [] };
            startRound(db.meeting, people);
          }
        },
        'Start the meeting'
      )
    );
    if ((db.meetings || []).length)
      side.append(
        h('h2', null, 'Earlier meetings'),
        soft('Tap one to carry on right where you left it.'),
        ...db.meetings.map(old =>
          h(
            'button',
            {
              className: 'past',
              onclick: () => openMeeting(old)
            },
            `Continue: ${titleOf(old)} (${shortDate(old.day)}, ${plural(old.turns.filter(t => !t.me).length, 'answer')})`
          )
        )
      );
    side.append(memoryList());
    return;
  }

  // The newest answer is the big one. New ideas and second opinions stay beside it, the rest folds away
  const top = [...m.turns].reverse().find(t => !t.me && !t.ideas && !t.second),
    ideas = [...m.turns].reverse().find(t => t.ideas),
    mine = [...m.turns].reverse().find(t => t.me),
    seconds = top ? m.turns.filter((t, i) => t.second === top.who && i > m.turns.indexOf(top)) : [],
    shown = [top, ideas, ...seconds].filter(Boolean),
    // With numbers, everyone's answer from this round stays open, each beside their radar
    round = m.numbers ? m.turns.slice(m.turns.indexOf(mine) + 1).filter(t => t !== top && !t.me && !t.ideas && !t.second) : [],
    rest = m.turns.filter(t => !shown.includes(t) && !round.includes(t));
  if (mine && mine !== m.turns[0]) page.append(h('p', { className: 'soft' }, `You said: ${short(mine.text, 200)}`));
  page.append(...round.map(t => turnCard(m, t)));
  if (top) {
    const card = turnCard(m, top);
    card.classList.add('newest');
    page.append(card, ...seconds.map(t => turnCard(m, t)));
  }
  if (ideas) page.append(turnCard(m, ideas));
  const answers = rest.filter(t => !t.me).length;
  if (answers || m.kind === 'debrief' || rest.length > 1)
    page.append(
      h(
        'details',
        { className: 'said', open: saidOpen, ontoggle: e => (saidOpen = e.target.open) },
        h('summary', null, answers ? `Read what was said before (${plural(answers, 'answer')})` : 'Read what you said'),
        ...rest.map(t => turnCard(m, t))
      )
    );
  side.append(notesInOffice(m) || '', inMind(m) || '');

  if ((m.skipped || []).length)
    page.append(soft('Skipped because their AI was too slow or busy: ' + m.skipped.map(x => x.split(':')[0]).join(', ') + '.'));
  const a = nextUp(m);
  if (meetingBusy && busyNote) {
    page.append(
      h('p', { className: 'working' }, busyNote),
      soft('If it takes over two and a half minutes, it stops by itself.'),
      h('button', { className: 'quiet', onclick: () => meetingBusy && meetingBusy.abort() }, 'Stop')
    );
  } else if (meetingBusy && a === VISUALISER) {
    page.append(
      h('p', { className: 'working' }, `${personOf(a)} is getting ready to draw…`),
      soft('A full set takes a few minutes. The pictures appear above as they finish.'),
      h('button', { className: 'quiet', onclick: () => meetingBusy && meetingBusy.abort() }, 'Pause')
    );
  } else if (a === VISUALISER) {
    const name = personOf(a);
    page.append(
      h('h2', null, isPaused(m, a) ? `${name} is paused` : `${whoIs(a)}'s turn`),
      canDraw() ? '' : soft('Add your free Gemini key in Settings on this device, and she can draw the ideas.'),
      h(
        'div',
        { className: 'row' },
        canDraw()
          ? h('button', { className: 'solid', id: 'unpause', onclick: () => unpause(m, a) }, isPaused(m, a) ? `Unpause ${name}` : `Let ${name} draw`)
          : h('button', { className: 'solid', onclick: () => go('settings') }, 'Open Settings'),
        h(
          'button',
          {
            className: 'quiet',
            onclick: () => {
              m.queue.shift();
              m.paused = null;
              m.turns.forEach(t => delete t.drawing);
              save();
              draw();
              runMeeting();
            }
          },
          'Skip the pictures'
        )
      )
    );
  } else if (meetingBusy && a) {
    page.append(
      h('p', { className: 'working', id: 'talking' }, `${personOf(a) || a.name} is writing…`),
      soft('If it takes over two and a half minutes, they get skipped and the meeting carries on.'),
      h('button', { className: 'quiet', onclick: () => meetingBusy && meetingBusy.abort() }, 'Pause')
    );
  } else if (a) {
    const name = personOf(a) || a.name,
      paused = isPaused(m, a),
      again = canAuto(a, m) || (paused && m.paused.inPlace && !!brain()), // can go back to writing it, so by hand is only a backup
      box = h('textarea', { rows: 5, placeholder: `Paste ${aiFor(a)}'s answer here` });
    box.setAttribute('aria-label', 'Answer');
    const copy = h(
        'button',
        {
          className: again || brain() ? 'quiet' : 'solid',
          onclick: () => sendTo(aiFor(a), meetingPrompt(a, m), aiFor(a) === a.ai ? a.link : '')
        },
        `Copy and open ${aiFor(a)}`
      ),
      add = h(
        'button',
        {
          className: 'solid',
          onclick: () => {
            if (!box.value.trim()) return say(`Paste ${name}'s answer first.`);
            roomAt = {};
            addTurn(m, a, box.value);
            draw();
            runMeeting();
          }
        },
        'Add their answer'
      ),
      skip = h('button', { className: 'quiet', onclick: () => { m.queue.shift(); m.paused = null; save(); draw(); runMeeting(); } }, 'Skip them'),
      gemini =
        brain() && !(paused && m.paused.inPlace)
          ? h('button', { className: again ? 'quiet' : 'solid', onclick: () => standIn(m, a) }, `Let ${brain()} stand in`)
          : null;
    page.append(h('h2', { id: 'theirTurn' }, paused && again ? `${name} is paused` : `${whoIs(a)}'s turn`));
    if (again)
      page.append(
        h(
          'div',
          { className: 'row' },
          h('button', { className: 'solid', id: 'unpause', onclick: () => unpause(m, a) }, paused ? `Unpause ${name}` : `Let ${name} answer`),
          gemini,
          skip
        ),
        h('details', { className: 'by-hand' }, h('summary', null, 'Or do it by hand'), h('div', { className: 'row' }, copy), box, h('div', { className: 'row' }, add))
      );
    else page.append(h('div', { className: 'row' }, gemini, copy), box, h('div', { className: 'row' }, add, skip));
  } else {
    const last = [...m.turns].reverse().find(t => !t.me && !t.ideas);
    const reply = h('textarea', { id: 'teamReply', rows: 3, placeholder: 'Reply to the team, or ask a follow-up' });
    reply.setAttribute('aria-label', 'Your reply');
    page.append(
      fixLine(m) || '',
      combRest(m) || '',
      h(
        'div',
        { className: 'row' },
        last ? h('button', { className: 'quiet', onclick: () => speak(plain(last.text)) }, 'Read the summary out') : null,
        last ? h('button', { className: 'quiet', onclick: () => readMeeting(m) }, 'Read the whole meeting out') : null,
        last && canDraw() && m.kind !== 'debrief'
          ? h(
              'button',
              {
                className: 'quiet',
                id: 'drawIdeas',
                onclick: () => {
                  m.queue = [VISUALISER.name];
                  save();
                  runMeeting();
                }
              },
              ideasIn(m).length ? 'Draw any new ideas' : 'Draw the ideas'
            )
          : null,
        h(
          'button',
          {
            className: 'quiet',
            onclick: () => {
              const text = (notesText(m) ? notesText(m) + '\n\n## What was said\n\n' : '') + m.turns.map(t => `**${t.me ? 'Me' : t.who}:** ${t.text}`).join('\n\n');
              say(makeNote('Meeting: ' + titleOf(m, 50), 'Projects', null, text));
            }
          },
          'Save as a note'
        ),
        last ? copyButton([idOf(m)]) : null,
        canSort(m) ? h('button', { className: 'quiet', onclick: e => sortByTopic(idOf(m), e.target) }, 'Split it by topic') : null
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
              const fix = toldToFix(t, m);
              if (fix) return startFixing(fix, [idOf(m)]);
              startRound(m, m.people);
            }
          },
          'Ask everyone again'
        ),
        h('button', { className: 'quiet', onclick: () => toJob(m) }, 'Make this a team job'),
        h('button', { className: 'quiet', onclick: endMeeting }, 'End and save the meeting')
      )
    );
  }
  showReading(); // still going if the page was drawn again
}

/* ----- Weekly debrief: the team looks back at college, gym and projects ----- */
const weekAgo = () => {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return dayKey(d);
};
const taskKey = t => `${t.title}: ${t.text}`;
const debriefDue = () => !db.lastDebrief || daysUntil(db.lastDebrief) <= -6;

function weekFacts() {
  const since = weekAgo(),
    all = Object.keys(db.notes)
      .filter(t => db.notes[t].folder !== 'Daily')
      .flatMap(tasksIn),
    before = new Set(db.debriefDone || []),
    doneNow = all.filter(t => t.done && !before.has(taskKey(t))),
    open = all.filter(t => !t.done),
    soon = open.filter(t => t.due && daysUntil(t.due) <= 7),
    area = f => t => db.notes[t.title] && db.notes[t.title].folder === f,
    list = (ts, none) => (ts.length ? ts.map(t => `- ${t.title}: ${t.text}${t.due ? ` (due ${t.due})` : ''}`).join('\n') : none);
  const weights = (db.weights || []).filter(w => w.day >= since).sort((a, b) => a.day.localeCompare(b.day)),
    gym = [
      `Next session: ${SPLIT[db.gym.next]}. Last session logged: ${db.gym.last || 'none'}.`,
      weights.length
        ? `Weigh-ins this week: ${weights.map(w => `${w.day} ${w.kg} kg`).join(', ')}.`
        : 'No weigh-ins this week.',
      (() => {
        const ws = (db.workouts || []).filter(w => w.day >= since);
        return ws.length
          ? `Workouts this week: ${ws.map(w => `${w.day} ${w.split} (${w.sets.length} sets)`).join(', ')}.`
          : 'No workouts logged this week.';
      })(),
      db.settings.goal ? `Goal: ${db.settings.goal} kg${db.settings.goalDate ? ' by ' + db.settings.goalDate : ''}.` : ''
    ].join(' ');
  const projects = inFolder('Projects')
    .filter(t => !db.notes[t].parent && !t.startsWith('Meeting:'))
    .map(t => {
      const ts = tasksIn(t);
      return `- ${t} (${db.notes[t].stage || 'Idea'}): ${ts.filter(x => x.done).length} of ${ts.length} tasks done`;
    })
    .join('\n');
  const jobs = (db.jobs || []).filter(j => j.day >= since).map(j => `- ${j.goal}`);
  return `It's ${dayKey()}. ${db.lastDebrief ? `Last debrief was ${db.lastDebrief}.` : 'This is our first weekly debrief.'}

College, done since last debrief:
${list(doneNow.filter(area('College')), '- nothing ticked off')}
College, due in the next week or overdue:
${list(soon.filter(area('College')), '- nothing')}

Gym: ${gym}

Projects:
${projects || '- none'}
Projects, done since last debrief:
${list(doneNow.filter(t => !area('College')(t)), '- nothing ticked off')}
Due in the next week or overdue:
${list(soon.filter(t => !area('College')(t)), '- nothing')}

Jobs the AI team did this week:
${jobs.join('\n') || '- none'}`;
}

function startDebrief() {
  const people = regulars().map(a => a.name);
  db.meeting = {
    kind: 'debrief',
    topic: 'Weekly debrief: look back at my week and help me plan the next one.\n\n' + weekFacts(),
    day: dayKey(),
    people,
    gemini: false,
    turns: [],
    queue: []
  };
  db.meeting.turns.push({ me: true, text: db.meeting.topic });
  db.lastDebrief = dayKey();
  db.debriefDone = Object.keys(db.notes)
    .flatMap(tasksIn)
    .filter(t => t.done)
    .map(taskKey);
  save();
  go('office', 'room');
  startRound(db.meeting, people);
}
