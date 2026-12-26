// Typed and spoken commands
'use strict';

const firstUpper = s => s.charAt(0).toUpperCase() + s.slice(1);
// The better voices only show up if they're installed, like on the iPad under Settings,
// Accessibility, Spoken Content, Voices. Otherwise the device picks its usual one.
function bestVoice() {
  const good = speechSynthesis.getVoices().filter(v => /enhanced|premium|natural/i.test(v.name + v.voiceURI) && /^en[-_](IE|GB)/i.test(v.lang));
  return good.find(v => /IE/i.test(v.lang)) || good[0];
}
function speak(text) {
  if (!window.speechSynthesis) return;
  stopReading(); // the meeting, if it was being read out
  stopRadio();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = bestVoice();
  if (voice) u.voice = voice;
  u.lang = voice ? voice.lang : 'en-GB';
  speechSynthesis.speak(u);
}
function greeting() {
  const hr = new Date().getHours();
  return (
    (hr < 5 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') +
    (db.settings.name ? ', ' + db.settings.name : '')
  );
}
function briefing() {
  const w = db.weather,
    s = studyTasks()[0],
    t = openTasks().filter(x => !db.notes[x.title].calls),
    doing = inFolder('Projects').filter(x => db.notes[x].stage === 'Doing'),
    out = [greeting()];
  if (isSick()) return `${greeting()}. It's a sick day, so rest. Nothing else matters today.`;
  if (betsForfeit()) out.push(betsForfeit());
  if (w && w.day === dayKey()) out.push(`It is ${w.temp} degrees, ${w.sky}`);
  out.push(s && s.due <= dayKey() ? `Study today is ${s.text}` : 'No study planned today');
  out.push(
    t.length
      ? `${plural(t.length, 'task')} open. First is ${t[0].text}${t[0].due ? ', due ' + dueText(t[0].due) : ''}`
      : 'Your task list is clear'
  );
  if (doing.length) out.push(`You are working on ${doing.join(' and ')}`);
  if (digNews()) out.push(digNews());
  out.push(`Next gym session is ${SPLIT[db.gym.next].toLowerCase()}`);
  return out.join('. ') + '.';
}
function gymDone() {
  const was = SPLIT[db.gym.next];
  db.gym = { next: (db.gym.next + 1) % SPLIT.length, last: dayKey() };
  save();
  return `${was} done. Next is ${SPLIT[db.gym.next].toLowerCase()}.`;
}
function runHoover() {
  location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(db.settings.hoover);
  return `Running your "${db.settings.hoover}" shortcut.`;
}

// "I've put Homebase on GitHub" should find the task "Put it on GitHub Pages" in the Homebase note
const SKIP = new Set(
  'the a an it is on in to of for and my with i ive have just finished completed done did up off that this'.split(
    ' '
  )
);
const words = s =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !SKIP.has(w))
    .map(w => (w.length > 4 ? w.replace(/(ing|ed|s)$/, '') : w));
function finish(said) {
  const heard = words(said);
  if (!heard.length) return 'What did you finish?';
  const hits = list => list.filter(w => heard.includes(w)).length;
  const project = inFolder('Projects').find(
    t => db.notes[t].stage !== 'Done' && words(t).join(' ') === heard.join(' ')
  );
  if (project) {
    remember();
    db.notes[project].stage = 'Done';
    save();
    if (typeof stageMoved === 'function') stageMoved(project);
    return `${project} is finished. Nice one.`;
  }
  const scored = openTasks()
    .concat(studyTasks())
    .map(t => {
      const own = words(t.text),
        inTask = hits(own),
        inAll = hits([...new Set(own.concat(words(t.title)))]);
      return { t, score: inTask ? inAll / heard.length + inTask / own.length : 0, inAll };
    })
    .filter(x => x.score >= 1 && (x.inAll > 1 || heard.length === 1))
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return `I could not find a task like "${said}". Open its note and tick it there.`;
  const close = scored.filter(x => x.score === scored[0].score);
  if (close.length > 1)
    return `Which one: ${close
      .slice(0, 3)
      .map(x => `"${x.t.text}" in ${x.t.title}`)
      .join(', or ')}?`;
  remember();
  toggleTask(scored[0].t.title, scored[0].t.line);
  return `Ticked off "${scored[0].t.text}" in ${scored[0].t.title}. Say undo if that is wrong.`;
}
let before = null;
function remember() {
  before = JSON.stringify(db);
}
function undo() {
  if (!before) return 'Nothing to undo.';
  db = { ...JSON.parse(before), visits: db.visits, facts: db.facts }; // the rare ghost and what the team has done can't be undone
  before = null;
  save();
  if (route().page === 'office' && !meetingBusy) draw(); // like a meeting split by topic
  return 'Undone.';
}

function makeNote(name, folder, parent, text) {
  const t = cleanTitle(firstUpper(name)),
    old = t && findNote(t);
  if (!t) return 'Give it a name.';
  if (old) {
    go('note', old);
    return `You already have "${old}", so I opened it.`;
  }
  const start =
    text ||
    (parent
      ? ''
      : folder === 'Projects'
        ? 'What it does:\n\n- [ ] Decide the first small version\n'
        : folder === 'College'
          ? '## Explain it out loud\n- '
          : '');
  db.notes[t] = { folder: parent ? db.notes[parent].folder : folder, stage: 'Idea', text: start };
  if (parent) db.notes[t].parent = parent;
  save();
  go('note', t, true);
  return `Made "${t}".`;
}

function runCommand(raw) {
  const c = raw
      .trim()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[.!?]+$/, ''),
    l = c.toLowerCase();
  let m;
  if (!c) return '';
  if (/^undo/.test(l)) return undo();
  const known = memoryCommand(c);
  if (known !== null) return known;
  const ping = pingCommand(c);
  if (ping !== null) return ping;
  const lifted = setsCommand(c, l);
  if (lifted !== null) return lifted;
  const rare = rareCommand(l);
  if (rare !== null) return rare;
  const boo = ghostCommand(l);
  if (boo !== null) return boo;
  const games = typeof gamesCommand === 'function' ? gamesCommand(l) : null; // not in the team's own app
  if (games !== null) return games;
  const charts = dataCommand(l);
  if (charts !== null) return charts;
  const dug = digCommand(c);
  if (dug !== null) return dug;
  const ill = sickCommand(c);
  if (ill !== null) return ill;
  const job = matchCommand(c);
  if (job !== null) return job;
  const help = typeof helpCommand === 'function' ? helpCommand(c) : null; // not in the team's own app
  if (help !== null) return help;
  const design = lookCommand(l);
  if (design !== null) return design;
  const ring = callCommand(l);
  if (ring !== null) return ring;
  const harte = typeof interviewCommand === 'function' ? interviewCommand(c) : null; // not in the team's own app
  if (harte !== null) return harte;
  const papers = filesCommand(l);
  if (papers !== null) return papers;
  const poll = voteCommand(c);
  if (poll !== null) return poll;
  const bets = betsCommand(l);
  if (bets !== null) return bets;
  const forest = jarCommand(l);
  if (forest !== null) return forest;
  const outside = winCommand(l);
  if (outside !== null) return outside;
  const tuned = radioCommand(l);
  if (tuned !== null) return tuned;
  const town = cityCommand(c, l);
  if (town !== null) return town;
  if (/gym|workout/.test(l) && /done|finished/.test(l) && l.split(' ').length < 6) {
    remember();
    return gymDone();
  }
  if (
    (m = c.match(
      /^(?:i(?:'ve| have)?\s+)?(?:just\s+)?(?:finished|completed|done(?: with)?|tick off)\s+(.+)$/i
    )) ||
    (m = c.match(/^i(?:'ve| have)\s+(?:just\s+)?(.+)$/i))
  )
    return finish(m[1]);
  if ((m = c.match(/^note\s*:?\s+(.+)$/i))) {
    const n = todayNote();
    n.text = n.text.trimEnd() + '\n- ' + firstUpper(m[1]);
    save();
    return "Added to today's note.";
  }
  if (
    (m = c.match(/^(?:new|add)(?: an?)? (?:lecture|topic)\s*:?\s+(.+?)\s+(?:in|to|for)\s+(.+)$/i)) &&
    guessNote(m[2])
  )
    return makeNote(m[1], 'College', guessNote(m[2]));
  if ((m = c.match(/^(?:new|create|make)(?: an?)? (note|project|module)\s*:?\s*(?:called\s+)?(.+)$/i)))
    return makeNote(m[2], { note: 'Life', project: 'Projects', module: 'College' }[m[1].toLowerCase()]);
  if ((m = c.match(/^(?:add|remind me to)\s+(.+)$/i))) {
    const p = m[1].match(/^(.+)\s+(?:due|by)\s+(.+)$/i),
      due = p && parseDate(p[2]);
    let text = p ? p[1] : m[1],
      into = 'Inbox';
    if (p && !due) return `I did not understand the date "${p[2]}". Try "due 11 Jan" or "due Friday".`;
    const to = text.match(/^(.+)\s+to\s+(.+)$/i),
      place = to && guessNote(to[2]);
    if (place) {
      text = to[1];
      into = place;
    }
    addTask(into, `- [ ] ${firstUpper(text)}${due ? ' @' + due : ''}`);
    return `Added "${firstUpper(text)}" to ${into}${due ? ', due ' + dueText(due) : ''}.`;
  }
  if ((m = l.match(/^quiz(?: me)?(?: on (.+))?$/))) {
    const t = m[1] && guessNote(m[1]);
    return m[1] && !t ? `There is no note called "${m[1]}".` : quiz(t);
  }
  if ((m = l.match(/^(?:log\s+)?(?:my\s+)?weigh(?:t|ed)?\s*(?:is\s+|in\s+(?:at\s+)?)?(\d{2,3}(?:\.\d+)?)/)))
    return logWeight(+m[1]);
  if (/^stop/.test(l)) {
    stopTimer();
    return 'Timer stopped.';
  }
  if (
    (m = l.match(/^(?:start |set )?(?:a )?(?:timer|focus)\D*(\d{1,3})?/)) ||
    (m = l.match(/^(\d{1,3}) minutes?$/))
  ) {
    const n = +(m[1] || 25) || 25;
    startTimer(n);
    return `${plural(n, 'minute')} on the clock.`;
  }
  if (/^(start|run|turn on).*(hoover|vacuum)/.test(l) || l === 'hoover') return runHoover();
  if (/^(brief|(read )?(me )?my day|good morning)/.test(l)) {
    morning();
    return '';
  }
  if (/\bdemos?\b|^show (a|the|my) visitors?/i.test(c)) {
    const name = c.replace(/^(?:open|show|play|start|run|give)\b/i, '').replace(/\b(?:me|a|an|the|my|of|for|demos?|visitors?|all|projects?)\b/gi, ' ').replace(/\s+/g, ' ').trim(),
      t = name && findDemo(name);
    if (t || !name) {
      go('demo', t || '');
      return '';
    }
  }
  if ((m = c.match(/^(?:open|show|go to)\s+(?:my |the )?(.+)$/i))) {
    const name = m[1].toLowerCase(),
      t = guessNote(name);
    if (['home', 'find', 'office', 'settings'].includes(name)) {
      go(name);
      return '';
    }
    if (name === 'orbit') {
      go('home');
      return '';
    }
    const helper = db.helpers.find(a => a.name.toLowerCase() === name);
    if (helper) {
      go('helper', helper.name);
      return '';
    }
    if (/^(ai )?(team|agents)/.test(name)) {
      go('office');
      return '';
    }
    const area = FOLDERS.find(f => f.toLowerCase() === name);
    if (area && area !== 'Daily') {
      go('area', area);
      return '';
    }
    if (/^today/.test(name)) {
      todayNote();
      go('note', dayKey());
      return '';
    }
    if (t) {
      go('orbit', t);
      return '';
    }
  }
  return null;
}
