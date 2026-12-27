// The team vote: one question goes to everyone, their answers sit side by side,
// then they vote for the best one. Nobody can vote for their own.
//
// Everyone who shares an AI is asked in one message, so with only the Gemini key a whole vote
// is usually two messages: one for the answers and one for the votes. DeepSeek, Mistral and Llama
// answer and vote as themselves with the OpenRouter key. Gemini also writes a spare for them, which
// is used if they don't reply in time, and it always says who really wrote what.
'use strict';

const VOTES_KEPT = 12;
let voting = null; // { id, stop, note } while they're answering or voting
let counting = null; // { id, n, timer } while the votes are being counted on the screen
let voteDraft = ''; // the question being typed
let pasting = ''; // whose real answer is being pasted in
// Looked up every time, because syncing can swap everything for a new copy
const voteById = id => (db.votes || []).find(v => v.id === id);
const shuffled = list => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/* ----- Who answers ----- */
// Speaks for everyone who can't answer by themselves
const voteStandIn = () => (brain() === 'My PC' ? 'My PC' : keys.gemini ? 'Gemini' : '');
const voteSource = agent => (orCan(aiFor(agent)) ? aiFor(agent) : voteStandIn());
const byLine = (by, meant) => (by === meant ? by : `${by}, for ${meant}`);
const voteAgents = v => v.people.map(p => memberOf(p.name)).filter(Boolean);

// Stops waiting after a while, even if the request itself hangs
async function askInTime(work, signal, ms) {
  const one = new AbortController(),
    quit = () => one.abort(),
    timer = setTimeout(quit, ms);
  signal.addEventListener('abort', quit);
  if (signal.aborted) quit();
  try {
    return await Promise.race([
      work(one.signal),
      new Promise((_, fail) => {
        const late = () => fail(new Error(signal.aborted ? 'Stopped' : 'They took too long to reply. Try again.'));
        if (one.signal.aborted) late();
        one.signal.addEventListener('abort', late);
      })
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', quit);
  }
}
// Google's quickest models. They hold hundreds of free goes a day, and barely stop to think.
const QUICK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
// Gemini is held to a form (shape) with a box for every person, so nobody can be left out or pick
// their own answer. The reply is read as it's written, so part(raw) can show each answer early.
async function quickGemini(prompt, shape, part, signal) {
  for (const model of QUICK_MODELS) {
    const one = new AbortController(),
      quit = () => one.abort();
    let timer = setTimeout(quit, 12000); // now and then one hangs, so the next gets a go
    signal.addEventListener('abort', quit);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        signal: one.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys.gemini },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', responseJsonSchema: shape }
        })
      });
      if (r.ok || isBusy(r)) countMessage('Gemini', isBusy(r));
      if (!r.ok) continue;
      const reader = r.body.getReader(),
        words = new TextDecoder();
      let left = '',
        raw = '';
      for (;;) {
        const { done, value } = await reader.read();
        clearTimeout(timer);
        left += done ? '\n' : words.decode(value, { stream: true });
        const lines = left.split('\n');
        left = lines.pop();
        for (const line of lines)
          if (line.startsWith('data:'))
            for (const p of JSON.parse(line.slice(5)).candidates?.[0]?.content?.parts || []) if (!p.thought) raw += p.text || '';
        if (done) break;
        if (part) part(raw);
        timer = setTimeout(quit, 12000);
      }
      if (Object.keys(readJSON(raw)).length) return raw;
    } catch (e) {
      if (signal.aborted) throw e;
      if (e instanceof TypeError && !navigator.onLine) throw e;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', quit);
    }
  }
  // The slower way, which tries every model and says what's wrong if none of them can
  return askGemini(prompt, signal, { json: true, perModel: 40000, models: [...new Set([...QUICK_MODELS, ...MODELS])] });
}
const OWN_WAIT = 15000; // the same as on a call
function askSource(source, prompt, signal, { shape, part }) {
  if (source === 'My PC') return askInTime(async s => ({ raw: await askPC(prompt, s), by: 'My PC' }), signal, TOO_LONG);
  if (source === 'Gemini') return askInTime(async s => ({ raw: await quickGemini(prompt, shape, part, s), by: 'Gemini' }), signal, 150000);
  return askInTime(
    s => askOpenRouter(source, prompt, s).then(raw => ({ raw, by: orMaker(orLast) })),
    signal,
    voteStandIn() ? OWN_WAIT : 120000 // there's a spare to use, so no need to wait long
  );
}
// Asks each AI once, for everyone it speaks for. put(name, what, by) is called as each one comes in.
// Anyone in tired didn't answer in time earlier, so their stand-in goes straight ahead.
async function askEveryone(agents, signal, { prompt, shape, read, put, early, tired }) {
  const stand = voteStandIn(),
    own = new Map(),
    done = new Set(),
    alone = a => orCan(aiFor(a)) && !(stand && tired.has(aiFor(a)));
  let trouble = null;
  const use = (who, from) => {
    for (const a of who) {
      const x = !signal.aborted && !done.has(a.name) && from.get(a.name);
      if (!x) continue;
      done.add(a.name);
      put(a.name, x.what, x.by);
    }
    return who.filter(a => !done.has(a.name));
  };
  const get = (source, who, first) => {
    const sort = (raw, by) => new Map([...read(raw, who, first, by)].map(([name, what]) => [name, { what, by }])),
      // Only for the ones it stands in for. The others still have time to answer as themselves.
      part = early && source === 'Gemini' ? raw => use(who.filter(a => !alone(a)), sort(raw, source)) : null;
    return askSource(source, prompt(who, first), signal, { shape: shape(who, first), part }).then(({ raw, by }) => sort(raw, by));
  };
  const nothing = e => {
    trouble = trouble || e;
    return new Map();
  };
  for (const a of agents) if (alone(a)) own.set(aiFor(a), [...(own.get(aiFor(a)) || []), a]);
  const spare = stand ? get(stand, agents, true).catch(nothing) : Promise.resolve(new Map());
  await Promise.all([
    spare.then(got => use(agents.filter(a => !alone(a)), got)),
    ...[...own].map(async ([ai, who], i) => {
      const left = use(
        who,
        await get(ai, who, !stand && i === 0).catch(e => {
          tired.add(ai);
          return nothing(e);
        })
      );
      if (left.length) use(left, await spare);
    })
  ]);
  // Anyone still missing gets one more go
  const left = agents.filter(a => !done.has(a.name));
  if (stand && left.length && done.size && !signal.aborted) use(left, await get(stand, left, false).catch(nothing));
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
  return trouble;
}
function readJSON(raw) {
  try {
    return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) || {};
  } catch (e) {
    return {};
  }
}
// Each person has a short code in the message, p1, p2 and so on, so names can't get mixed up
const codeOf = i => 'p' + (i + 1);
const formFor = (agents, box) => ({
  type: 'object',
  properties: Object.fromEntries(agents.map((a, i) => [codeOf(i), box(a)])),
  required: agents.map((a, i) => codeOf(i))
});
const tidyWhy = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/* ----- The answers ----- */
const castList = agents =>
  agents.map((a, i) => `- ${codeOf(i)}: ${callName(a)}, the ${a.name}. ${a.brief}${CAST[a.name] ? ` Their way: ${CAST[a.name].way}.` : ''}`).join('\n');
function answersPrompt(v, agents) {
  const many = agents.length > 1;
  return `I'm asking everyone on my team of AIs the same question. ${many ? 'You speak for the people below. Answer once as each of them.' : `You are ${callName(agents[0])}. Answer as yourself.`} After this the team votes for the best answer.

${castList(agents)}

The question: ${v.question.slice(0, 6000)}${aboutMe(v.question)}${rememberedFor(v.question)}${experienceOf(agents, v.question, 2)}${filesPrompt(v.question, 16000)}

- Start with a straight answer to the question, then the reason. Under 70 words each, in plain text, in the first person.
- Answer from that person's own role and way of thinking.${many ? ' They are different people, so they should reach different answers where the question allows it. Never write the same answer twice in other words.' : ''}
- Be honest. If my question is based on a bad idea, say so and say what's better.
- You can't look anything up, so never say you did. If a fact could be out of date, say so.

Reply with JSON only, with ${many ? `all ${agents.length} people in it, by their codes` : 'your code'}:
{${agents.map((a, i) => `"${codeOf(i)}": "..."`).join(', ')}}`;
}
const answersForm = agents => formFor(agents, () => ({ type: 'string' }));
function readAnswers(raw, agents) {
  const out = new Map();
  agents.forEach((a, i) => {
    // Looks for each finished answer, so it works while the rest is still being written
    const m = raw.match(new RegExp(`"${codeOf(i)}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`, 's'));
    if (!m) return;
    let text;
    try {
      text = JSON.parse(m[1].replace(/\n/g, '\\n'));
    } catch (e) {
      return;
    }
    if (text.trim() && text.trim() !== '...') out.set(a.name, text.trim().slice(0, 1500));
  });
  // Free models sometimes just answer, which is fine when there's only one person
  if (!out.size && agents.length === 1 && raw.trim() && !/^\s*(```|\{)/.test(raw)) out.set(agents[0].name, raw.trim().slice(0, 1500));
  return out;
}

/* ----- The votes ----- */
// The answer numbers somebody can vote for, which is all of them but their own
const choices = (agent, order) => order.map((n, i) => i + 1).filter(i => order[i - 1] !== agent.name);
// The answers are shuffled for each AI, because AIs lean towards whatever comes first
function votesPrompt(v, agents, order, boss) {
  const many = agents.length > 1;
  return `My team of AIs all answered the same question. Now they vote for the best answer. ${many ? 'You vote for each of the people below, one at a time.' : `You are ${callName(agents[0])}.`}

${castList(agents)}

The question: ${v.question.slice(0, 6000)}

The answers:

${order.map((n, i) => `Answer ${i + 1}: ${v.answers[n].text}`).join('\n\n')}

- Each person has one vote, for the answer that would help me most, judged by what somebody in their role cares about.
- Nobody can vote for their own answer. ${agents.map((a, i) => `${callName(a)} (${codeOf(i)}) picks from ${choices(a, order).join(', ')}`).join('. ')}.
- Vote honestly.${many ? " Don't spread the votes out to be nice, and don't make everyone agree if they wouldn't." : ''}
- "why" is their reason in their own words, under 20 words. Don't mention answer numbers in it.${boss ? `\n- "order" is ${callName(db.boss)}'s own ranking of every answer number, best first. ${callName(db.boss)} runs the team, and it only counts if there's a tie.` : ''}

Reply with JSON only, with ${many ? `all ${agents.length} votes in it, by their codes` : 'your vote in it'}. "vote" is just the answer number:
{${agents.map((a, i) => `"${codeOf(i)}": {"why": "...", "vote": ${choices(a, order)[0]}}`).join(', ')}${boss ? `, "order": [${order.map((n, i) => i + 1).join(', ')}]` : ''}}`;
}
const votesForm = (agents, order, boss) => {
  const form = formFor(agents, a => ({
    type: 'object',
    properties: { why: { type: 'string' }, vote: { type: 'integer', enum: choices(a, order) } },
    required: ['why', 'vote']
  }));
  if (boss) {
    form.properties.order = { type: 'array', items: { type: 'integer' } };
    form.required.push('order');
  }
  return form;
};
function readVotes(raw, agents, order) {
  const j = readJSON(raw),
    votes = new Map(),
    selfish = [],
    at = n => order[Math.round(Number(String(n).replace(/\D/g, ''))) - 1];
  agents.forEach((a, i) => {
    const x = j[codeOf(i)],
      pick = x && at(x.vote);
    if (!pick) return;
    if (pick === a.name) selfish.push(a.name);
    else votes.set(a.name, { for: pick, why: tidyWhy(x.why, 200) });
  });
  return { votes, selfish, ranking: [...new Set((Array.isArray(j.order) ? j.order : []).map(at).filter(Boolean))] };
}
// Counts them. A tie goes to whichever of the tied answers Gemma ranked highest.
function countUp(v) {
  const count = Object.fromEntries(Object.keys(v.answers).map(n => [n, 0]));
  let cast = 0;
  for (const x of Object.values(v.votes || {}))
    if (x.for in count) {
      count[x.for]++;
      cast++;
    }
  const most = Math.max(0, ...Object.values(count)),
    top = most ? Object.keys(count).filter(n => count[n] === most) : [],
    chosen = top.length > 1 ? ((v.boss || {}).order || []).find(n => top.includes(n)) : top[0];
  return { count, cast, most, top, tie: top.length > 1, winner: chosen || '' };
}

/* ----- Running it ----- */
function startVote(question, names) {
  if (voting) return say('They are still on the last one. Stop it first, or give them a minute.');
  const people = names.map(memberOf).filter(Boolean),
    v = {
      id: Date.now().toString(36),
      question,
      day: dayKey(),
      people: people.map(a => ({ name: a.name, who: callName(a), ai: aiFor(a) })),
      answers: {},
      votes: null
    };
  db.votes = [v, ...(db.votes || [])].slice(0, VOTES_KEPT);
  save();
  voteDraft = '';
  runVote(v.id);
  go('vote', v.id);
}
const showVote = id => {
  const r = route();
  if (r.page === 'vote' && r.title === id) draw(true);
};
// Puts one answer in without drawing the page again, so it doesn't jump while you're reading
function showAnswer(id, name) {
  const r = route(),
    v = voteById(id),
    old = [...document.querySelectorAll('.vote .answer')].find(el => el.dataset.who === name);
  if (old && r.page === 'vote' && r.title === id) old.replaceWith(answerCard(v, v.people.find(p => p.name === name), 0, null));
}
async function runVote(id) {
  if (voting || !voteById(id)) return;
  const stop = new AbortController(),
    signal = stop.signal,
    change = fn => {
      const v = voteById(id);
      if (!v || signal.aborted) return;
      fn(v);
      save();
      showVote(id);
    };
  counting = null;
  pasting = '';
  voting = { id, stop, note: 'Everyone is writing their answer…' };
  change(v => delete v.why);
  const tired = new Set(); // AIs that were too slow or busy to answer as themselves
  let why = '';
  try {
    let v = voteById(id),
      trouble = null;
    const missing = voteAgents(v).filter(a => !v.answers[a.name]);
    if (missing.length)
      trouble = await askEveryone(missing, signal, {
        prompt: agents => answersPrompt(v, agents),
        shape: answersForm,
        read: readAnswers,
        early: true,
        tired,
        put: (name, text, by) => {
          const now = voteById(id);
          if (!now) return;
          now.answers[name] = { text, by };
          save();
          showAnswer(id, name);
        }
      });
    v = voteById(id);
    if (!v) return;
    if (Object.keys(v.answers).length < 2) throw trouble || new Error("There weren't enough answers to vote on. Try again.");

    voting.note = 'The answers are in. Now they are voting…';
    showVote(id);
    const orders = new Map(),
      votes = {},
      selfish = new Set();
    let boss = null;
    trouble = await askEveryone(voteAgents(v), signal, {
      prompt: (agents, first) => {
        orders.set(agents, shuffled(Object.keys(v.answers)));
        return votesPrompt(v, agents, orders.get(agents), first);
      },
      shape: (agents, first) => votesForm(agents, orders.get(agents), first),
      tired,
      read: (raw, agents, first, by) => {
        const got = readVotes(raw, agents, orders.get(agents));
        if (first && got.ranking.length) boss = { order: got.ranking, by };
        got.selfish.forEach(n => selfish.add(n));
        return got.votes;
      },
      put: (name, vote, by) => (votes[name] = { ...vote, by })
    });
    if (!Object.keys(votes).length) throw trouble || new Error("The votes came back in a mess, so they couldn't be counted. Try again.");
    change(now => {
      now.votes = votes;
      now.selfish = [...selfish].filter(n => !votes[n]);
      now.boss = boss;
      now.counted = false;
    });
  } catch (e) {
    why = signal.aborted ? 'Stopped.' : e instanceof TypeError ? 'Could not reach the AI. Check the Wi-Fi and try again.' : e.message;
  } finally {
    voting = null;
    const v = voteById(id);
    if (v && why) {
      v.why = why;
      save();
    }
    showVote(id);
    if (v && !why && route().title !== id) say('The team has voted. Open AI team, then Team vote, to see who won.');
  }
}

/* ----- Counting them on the screen, one at a time ----- */
const ballots = v => v.people.filter(p => (v.votes || {})[p.name]);
const nameIn = (v, name) => (v.people.find(p => p.name === name) || { who: name }).who;
function startCount(v) {
  stopCount();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return endCount(v.id);
  counting = { id: v.id, n: 0, timer: 0 };
  draw();
  counting.timer = setTimeout(nextBallot, 500);
}
function stopCount() {
  if (counting) clearTimeout(counting.timer);
  counting = null;
}
function endCount(id) {
  stopCount();
  const v = voteById(id);
  if (!v) return;
  v.counted = true;
  save();
  draw();
}
function nextBallot() {
  const c = counting,
    v = c && voteById(c.id),
    call = document.querySelector('.vote .vote-call');
  if (!v || !call) return stopCount(); // left the page, so it can be counted again later
  const p = ballots(v)[c.n];
  if (!p) {
    const { tie, winner } = countUp(v);
    if (tie && winner && !c.tied) {
      c.tied = true;
      call.textContent = `It's a tie! ${callName(db.boss)} has the casting vote…`;
      c.timer = setTimeout(nextBallot, 1800);
    } else endCount(v.id);
    return;
  }
  c.n++;
  const x = v.votes[p.name],
    card = [...document.querySelectorAll('.vote .answer')].find(el => el.dataset.who === x.for);
  call.textContent = `${p.who} votes for ${nameIn(v, x.for)}${x.why ? `: “${x.why}”` : '.'}`;
  if (card) {
    const n = card.querySelector('.tally');
    n.textContent = +n.textContent + 1;
    card.querySelector('.voters').append(voterChip(p));
    card.classList.remove('hit');
    void card.offsetWidth; // starts the flash again
    card.classList.add('hit');
  }
  c.timer = setTimeout(nextBallot, c.n === ballots(v).length ? 1400 : 1100);
}
window.addEventListener('hashchange', stopCount);

/* ----- On the page ----- */
const voteFace = who => h('span', { className: 'face', 'aria-hidden': 'true' }, who.slice(0, 2).toUpperCase());
const voterChip = p => h('span', { className: 'voter' }, voteFace(p.who), p.who);
function answerCard(v, p, shown, result) {
  const a = v.answers[p.name],
    voters = ballots(v).slice(0, shown).filter(b => v.votes[b.name].for === p.name),
    won = result && result.winner === p.name,
    open = pasting === p.name;
  const body = h('div', { className: 'md' });
  if (a) body.innerHTML = markdown(a.text);
  return h(
    'article',
    { className: 'answer' + (won ? ' won' : '') + (a ? '' : ' none'), 'data-who': p.name },
    won ? h('p', { className: 'won-by' }, 'Winner') : null,
    h(
      'header',
      null,
      voteFace(p.who),
      h('b', null, p.who),
      h('span', { className: 'soft' }, p.who === p.name ? '' : p.name),
      a ? h('span', { className: 'soft' }, byLine(a.by, p.ai)) : null
    ),
    a ? body : soft(voting && voting.id === v.id ? 'Writing…' : "Didn't answer."),
    v.votes && (counting || result) && a
      ? h('footer', null, h('span', { className: 'tally' }, voters.length), h('span', { className: 'voters' }, ...voters.map(voterChip)))
      : null,
    !voting && !counting && !open && (!a || a.by !== p.ai) && AIS[p.ai]
      ? h('button', { className: 'quiet small', onclick: () => ((pasting = p.name), draw(true)) }, `Paste ${p.ai}'s real answer`)
      : null,
    open ? pasteAnswer(v, p) : null
  );
}
// For the ones a free key can't reach, like Claude and ChatGPT. Never needed, so it never holds anyone up.
function pasteAnswer(v, p) {
  const agent = memberOf(p.name) || { name: p.name, brief: '' },
    box = h('textarea', { rows: 4, placeholder: `Paste ${p.ai}'s answer here` });
  box.setAttribute('aria-label', `${p.ai}'s answer`);
  return h(
    'div',
    { className: 'paste' },
    h(
      'button',
      {
        className: 'quiet',
        onclick: () =>
          sendTo(p.ai, answersPrompt(v, [agent]).replace(/Reply with JSON only[\s\S]*$/, 'Reply with only the answer.'), p.ai === agent.ai ? agent.link : '')
      },
      `Copy and open ${p.ai}`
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
            const text = box.value.trim(),
              now = voteById(v.id);
            if (!text) return say(`Paste ${p.ai}'s answer first.`);
            if (!now) return;
            now.answers[p.name] = { text: text.slice(0, 3000), by: p.ai };
            now.votes = null; // they voted on the old answer
            now.why = '';
            pasting = '';
            save();
            draw(true);
            say('Added. Paste any others, then let them vote again.');
          }
        },
        'Use this answer'
      ),
      h('button', { className: 'quiet', onclick: () => ((pasting = ''), draw(true)) }, 'Cancel')
    )
  );
}
// Says plainly how many different AIs were really behind it
function whoWrote(v) {
  const by = {};
  for (const a of Object.values(v.answers)) by[a.by] = (by[a.by] || 0) + 1;
  const names = Object.keys(by).sort((a, b) => by[b] - by[a]);
  if (!names.length) return '';
  if (names.length === 1)
    return `All of these came from ${names[0]}, playing each person, so it's one AI looking at it from different sides. ${
      keys.openrouter ? '' : 'A free OpenRouter key in Settings lets DeepSeek, Mistral and Llama answer and vote as themselves.'
    }`;
  return `Who really wrote them: ${names.map(n => `${n} ${by[n]}`).join(', ')}. Answers from the same AI are more likely to agree.`;
}
function resultWords(v, r) {
  if (!r.winner) return `It's a tie between ${r.top.map(n => nameIn(v, n)).join(' and ')}, with ${plural(r.most, 'vote')} each.`;
  const who = nameIn(v, r.winner);
  return r.tie
    ? `${who} wins. It was a tie with ${r.top.filter(n => n !== r.winner).map(n => nameIn(v, n)).join(' and ')} on ${plural(r.most, 'vote')} each, and ${callName(db.boss)} picked ${who}.`
    : `${who} wins with ${r.most} of the ${plural(r.cast, 'vote')}.`;
}
const voteText = (v, r) =>
  `**The question:** ${v.question}\n\n**Result:** ${resultWords(v, r)}\n\n` +
  v.people.filter(p => v.answers[p.name]).map(p => `**${p.who}** (${byLine(v.answers[p.name].by, p.ai)}, ${plural(r.count[p.name], 'vote')}): ${v.answers[p.name].text}`).join('\n\n') +
  `\n\n**Who voted for whom**\n\n${ballots(v).map(p => `- ${p.who} for ${nameIn(v, v.votes[p.name].for)}: ${v.votes[p.name].why}`).join('\n')}`;

function drawVote(view, id) {
  const v = id && voteById(id),
    page = h('div', { className: 'page vote' }, h('button', { className: 'quiet', onclick: () => go(v ? 'vote' : 'office') }, v ? '‹ Team vote' : '‹ The office'));
  view.append(page);
  if (!v) return drawVoteStart(page);
  const busy = voting && voting.id === id,
    count = counting && counting.id === id ? counting : null,
    r = v.votes && v.counted && !count ? countUp(v) : null,
    people = r ? [...v.people].sort((a, b) => (b.name === r.winner) - (a.name === r.winner) || (r.count[b.name] ?? -1) - (r.count[a.name] ?? -1)) : v.people;
  page.append(h('h1', { className: v.question.length > 90 ? 'long' : '' }, v.question));

  if (busy)
    page.append(
      h('p', { className: 'working' }, voting.note),
      h('button', { className: 'quiet', onclick: () => voting && voting.stop.abort() }, 'Stop')
    );
  else if (count) {
    const call = h('p', { className: 'vote-call' }, 'Counting the votes…');
    call.setAttribute('aria-live', 'polite');
    page.append(call);
  } else if (r) page.append(h('p', { className: 'vote-result' }, resultWords(v, r)));
  else if (v.votes)
    page.append(
      h('p', { className: 'vote-result' }, 'The votes are in.'),
      h('div', { className: 'row' }, h('button', { className: 'solid', id: 'countVotes', onclick: () => startCount(v) }, 'Count the votes'))
    );
  else {
    const all = Object.keys(v.answers).length === v.people.length;
    page.append(
      v.why ? soft(v.why) : '',
      h('div', { className: 'row' }, h('button', { className: 'solid', id: 'runVote', onclick: () => runVote(id) }, all ? 'Let them vote' : Object.keys(v.answers).length ? 'Carry on' : 'Try again'))
    );
  }

  page.append(h('div', { className: 'answers' + (count ? ' counting' : '') }, ...people.map(p => answerCard(v, p, count ? count.n : Infinity, r))));
  if (count) return page.append(h('button', { className: 'quiet', onclick: () => endCount(id) }, 'Skip to the result'));
  if (busy) return;
  if (r)
    page.append(
      h('h2', null, 'Who voted for whom'),
      h(
        'ul',
        { className: 'ballots' },
        ...v.people.map(p => {
          const x = v.votes[p.name];
          return h(
            'li',
            null,
            voteFace(p.who),
            h(
              'div',
              null,
              x ? h('b', null, `${p.who} voted for ${nameIn(v, x.for)}`) : h('b', null, `${p.who} has no vote`),
              x
                ? h('span', null, x.why)
                : h('span', null, (v.selfish || []).includes(p.name) ? "Tried to vote for their own answer, so it doesn't count." : "The vote didn't come through."),
              x ? h('span', { className: 'soft' }, byLine(x.by, p.ai)) : null
            )
          );
        })
      )
    );
  const honest = whoWrote(v);
  if (honest) page.append(soft(honest));
  if (r) {
    const best = v.answers[r.winner];
    page.append(
      h(
        'div',
        { className: 'row' },
        h('button', { className: 'quiet', onclick: () => speak(sayable(`${resultWords(v, r)} ${best ? best.text : ''}`)) }, 'Read the result out'),
        h('button', { className: 'quiet', onclick: () => startCount(v) }, 'Watch the count again'),
        h('button', { className: 'quiet', onclick: () => say(makeNote('Team vote: ' + short(v.question, 50), 'Projects', null, voteText(v, r))) }, 'Save as a note'),
        best
          ? h(
              'button',
              {
                className: 'quiet',
                onclick: () => {
                  draftJob(
                    `${v.question}\n\nThe answer the team voted for:\n${best.text}`,
                    'Here is the winning answer. Check it, then give it to the boss.'
                  );
                }
              },
              'Make this a team job'
            )
          : null
      )
    );
  }
  page.append(h('div', { className: 'row' }, h('button', { className: r ? 'solid' : 'quiet', onclick: () => go('vote') }, 'Ask them something else')));
}

function drawVoteStart(page) {
  if (!picked_people) picked_people = new Set([...regulars().map(a => a.name), VISUALISER.name]);
  const stand = voteStandIn(),
    box = h('textarea', { rows: 3, value: voteDraft, placeholder: 'Such as: what should I build next?', oninput: () => (voteDraft = box.value) }),
    able = db.agents.filter(voteSource),
    picked = () => able.filter(a => picked_people.has(a.name));
  box.setAttribute('aria-label', 'Your question');
  page.append(
    h('h1', null, 'Team vote'),
    soft(`Everyone answers the same question, side by side. Then they vote for the best one, and nobody can vote for their own. If it's a tie, ${callName(db.boss)} decides.`),
    box
  );
  if (!able.length)
    page.append(
      soft('Add your free Gemini key in Settings on this device first, so the team can answer.'),
      h('button', { className: 'solid', onclick: () => go('settings', 'AI team') }, 'Open Settings')
    );
  else
    page.append(
      h(
        'button',
        {
          className: 'solid',
          id: 'startVote',
          onclick: () => {
            const q = box.value.trim();
            if (!q) {
              say('Type your question first.');
              return box.focus();
            }
            if (picked().length < 3) return say('Pick at least three people, so there is something to vote on.');
            startVote(q, picked().map(a => a.name));
          }
        },
        'Ask everyone'
      ),
      soft('Tap someone to leave them out.'),
      h(
        'div',
        { className: 'desks' },
        ...able.map(a => {
          const el = h(
            'button',
            {
              className: 'person' + (picked_people.has(a.name) ? ' in' : ''),
              onclick: () => {
                picked_people.has(a.name) ? picked_people.delete(a.name) : picked_people.add(a.name);
                el.classList.toggle('in', picked_people.has(a.name));
                el.setAttribute('aria-pressed', String(picked_people.has(a.name)));
              },
              'aria-pressed': String(picked_people.has(a.name))
            },
            voteFace(callName(a)),
            h('b', null, callName(a)),
            h('span', null, a.name),
            h('span', null, byLine(orCan(aiFor(a)) ? aiFor(a) : stand, aiFor(a)))
          );
          return el;
        })
      ),
      stand ? soft(`${stand} answers for anyone who can't answer by themselves, and it says so on their answer. ${stand === 'Gemini' ? 'A vote uses about two of your free Gemini messages.' : ''}`) : ''
    );
  if ((db.votes || []).length)
    page.append(
      h('h2', null, 'Earlier votes'),
      ...db.votes.map(v => {
        const won = v.votes && v.counted && countUp(v).winner;
        return h(
          'button',
          { className: 'past', onclick: () => go('vote', v.id) },
          `${short(v.question, 70)} (${shortDate(v.day)}${won ? `, ${nameIn(v, won)} won` : voting && voting.id === v.id ? ', on now' : v.votes ? ', not counted yet' : ', not finished'})`
        );
      })
    );
}

/* ----- Ways in ----- */
// Takes whatever you've typed in the office, or what the meeting is about, across with it
const voteButton = () =>
  h(
    'button',
    {
      className: 'to-boss',
      id: 'toVote',
      onclick: () => {
        const typed = document.querySelector('.office textarea[aria-label="What to discuss"]'),
          m = db.meeting;
        voteDraft = (typed && typed.value.trim()) || (m && m.kind !== 'debrief' ? m.topic : '') || voteDraft;
        go('vote');
      }
    },
    'Team vote ›'
  );
function voteCommand(c) {
  const m =
    c.match(/^(?:ask|get|let|have|make) (?:the |my )?(?:ai |whole )*(?:team|office|agents|everyone|everybody) (?:to )?vote\b(?:\s+(?:on|about)\b)?[\s:,]*(.*)$/i) ||
    c.match(/^(?:(?:the |a )?team )?vote\b(?:\s+(?:on|about)\b)?[\s:,]*(.*)$/i);
  if (!m) return null;
  if (voting) return 'They are still on the last one. Give them a minute.';
  let q = firstUpper(m[1].trim());
  if (/^(?:what|which|who|when|where|why|how|should|is|are|do|does|did|can|could|would|will)\b/i.test(q) && !/^(?:wh\w+|how) (?:i|we|you|my|the)\b/i.test(q)) q += '?';
  const people = db.agents.filter(voteSource);
  if (!q || people.length < 3) {
    voteDraft = q || voteDraft;
    go('vote');
    return q ? 'Add your free Gemini key in Settings first, so the team can answer.' : 'What should they vote on?';
  }
  startVote(q, people.map(a => a.name));
  return "I've asked them all. Their answers will come up on the screen, then they'll vote.";
}
