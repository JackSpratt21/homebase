// The AI team as an app of its own (team.html). It does what app.js does for Homebase:
// draws each page and handles taps. It's the same team as in Homebase: the people, meetings, votes,
// memory and projects are shared (sync.js). Settings and saved notes are its own.
'use strict';

let editing = false; // the note you're writing in
const cleanTitle = t =>
  t
    .replace(/[\[\]|#\\/*`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
const soft = t => h('p', { className: 'soft' }, t);
const field = (label, props) => h('label', null, label, h('input', props));
function say(text) {
  $('reply').textContent = text;
  $('offer').textContent = '';
}

// Homebase has a radio that has to stop when somebody talks. There isn't one here.
let radioNext = '';
function stopRadio() {}

/* ----- What the team knows about me: only what I write in Settings ----- */
const aboutText = () => (db.settings.about || '').trim();
function aboutMe() {
  return aboutText() ? `\n\nAbout me: ${aboutText()}` : '';
}
function aboutToday() {
  const d = new Date();
  return [
    `Now: ${DAYS[d.getDay()]} ${dayKey()} ${pad(d.getHours())}:${pad(d.getMinutes())}.`,
    db.settings.name && `My name: ${db.settings.name}`,
    !db.meeting && aboutText() && `About me: ${aboutText()}` // a meeting has it already
  ]
    .filter(Boolean)
    .join('\n');
}

/* ----- Pages ----- */
function go(page, title) {
  say('');
  editing = false;
  const to = '#' + page + (title ? '/' + encodeURIComponent(title) : '');
  if (location.hash === to) draw();
  else location.hash = to;
}
function route() {
  const [page, ...rest] = location.hash.slice(1).split('/');
  let title = '';
  try {
    title = decodeURIComponent(rest.join('/'));
  } catch (e) {
    /* bad link */
  }
  return { page: Object.hasOwn(PAGES, page) ? page : 'office', title };
}
const PAGES = {
  office: drawOffice,
  person: drawPerson,
  vote: drawVote,
  bets: drawBets,
  team: drawTeam,
  app: drawApp,
  solo: drawApp,
  saved: drawSaved,
  note: drawSavedNote,
  settings: drawSettings
};
function draw(keep) {
  const view = $('view'),
    r = route(),
    old = view.querySelector('.page'),
    top = keep === true && old ? old.scrollTop : 0;
  view.textContent = '';
  document.body.classList.toggle('in-app', r.page === 'app' || r.page === 'solo');
  PAGES[r.page](view, r.title);
  const page = view.querySelector('.page');
  if (page) page.scrollTop = top;
  const on = { app: 'team', note: 'saved', person: 'office' }[r.page] || r.page;
  document.querySelectorAll('.tools [data-to]').forEach(b => {
    b.classList.toggle('on', b.dataset.to === on);
    if (b.dataset.to === on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

/* ----- Saved: meetings and votes kept as notes, and the things the team made ----- */
function drawSaved(view) {
  const all = Object.keys(db.notes).sort();
  view.append(
    h(
      'div',
      { className: 'page' },
      h('h1', null, 'Saved'),
      soft(all.length ? 'What the team made, and the meetings and votes you kept.' : 'Nothing yet. Finished projects, and meetings or votes you save as a note, go here.'),
      ...all.map(t => h('button', { className: 'past', onclick: () => go('note', t) }, db.notes[t].app ? `${t} (app)` : t))
    )
  );
}
function drawSavedNote(view, title) {
  const note = Object.hasOwn(db.notes, title) ? db.notes[title] : null,
    page = h('div', { className: 'page' }, h('button', { className: 'quiet', onclick: () => go('saved') }, '‹ Saved'), h('h1', null, title));
  view.append(page);
  if (!note) return page.append(soft("This one isn't here any more."));
  if (note.app) {
    page.append(
      h('button', { className: 'solid', onclick: () => go('app', title) }, 'Open it'),
      h('div', { className: 'preview' }, runPage(note.app, note)),
      keyBox(note.app, note, () => draw(true)) || ''
    );
  }
  if (editing) {
    const box = h('textarea', {
      rows: 16,
      value: note.text,
      oninput: () => {
        note.text = box.value;
        save();
      }
    });
    box.setAttribute('aria-label', 'Note text');
    page.append(box);
  } else {
    const body = h('div', { className: 'md', innerHTML: markdown(note.text) });
    drawCharts(body);
    body.onclick = e => {
      const b = e.target.closest('[data-line]');
      if (!b) return;
      toggleTask(title, +b.dataset.line);
      draw(true);
    };
    page.append(body);
    if (note.clash) page.append(clashBox(title));
  }
  page.append(
    h(
      'div',
      { className: 'row' },
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            editing = !editing;
            draw(true);
          }
        },
        editing ? 'Done' : 'Edit'
      ),
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            if (!confirm(`Delete "${title}"?`)) return;
            deleteNote(title);
            go('saved');
          }
        },
        'Delete'
      )
    )
  );
}

/* ----- Settings ----- */
function drawSettings(view) {
  const s = db.settings,
    name = h('input', { value: s.name }),
    about = h('textarea', {
      rows: 5,
      value: s.about || '',
      placeholder: "Such as: I'm a software student in Cork, and I like building things that are free to run."
    }),
    code = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Paste the code from Homebase' });
  view.append(
    h(
      'div',
      { className: 'page' },
      h('h1', null, 'Settings'),
      soft("The team's own app. It's the same team, meetings, votes and projects as in Homebase. Saved notes and these settings are only here."),
      h(
        'form',
        {
          onsubmit: e => {
            e.preventDefault();
            s.name = name.value.trim();
            s.about = about.value.trim();
            save();
            say('Saved.');
          }
        },
        h('div', { className: 'form one' }, h('label', null, 'Your name', name), h('label', null, 'What the team should know about you', about)),
        soft('They see this in every meeting, vote, call and project.'),
        h('button', { className: 'solid' }, 'Save')
      ),
      h(
        'form',
        {
          onsubmit: e => {
            e.preventDefault();
            const setup = readSetup(code.value);
            if (!setup) return say("That isn't the whole setup code. Copy it again in Homebase, under Settings.");
            useSetup(setup);
            draw();
            say('Your team and keys are in.');
            syncNow();
          }
        },
        h('h2', null, 'Bring the team over from Homebase'),
        soft('In Homebase, open Settings and tap Copy the setup code. It fills in the same people and the keys below, in one go.'),
        h('div', { className: 'form one' }, h('label', null, 'Setup code', code)),
        h('button', { className: 'solid' }, 'Use this code')
      ),
      brainSettings(),
      opinionSettings(),
      syncSettings(),
      backupSettings(),
      siteSettings()
    )
  );
}

/* ----- The box at the bottom ----- */
// Starts a meeting, or carries on the one that's open
function askTeam(text) {
  if (meetingBusy) return say('Someone is still writing. Pause the meeting first, or wait for them.');
  const m = db.meeting;
  if (m && m.queue.length) {
    go('office', 'room');
    return say(`${personOf(nextUp(m)) || 'Someone'} still has a turn. Finish or skip it first, then ask.`);
  }
  const people = m ? m.people : (picked_people ? db.agents : regulars()).map(a => a.name).filter(n => !picked_people || picked_people.has(n));
  if (!people.length) return say('Pick at least one person in the office first.');
  if (m) m.turns.push({ me: true, text });
  const fix = toldToFix(text, m);
  if (fix) {
    m ? go('office', 'room') : openFilePage(fix);
    return startFixing(fix, m ? [idOf(m)] : [], { said: m ? '' : text });
  }
  if (!m)
    db.meeting = {
      topic: text,
      day: dayKey(),
      people,
      gemini: false,
      pictures: !picked_people || picked_people.has(VISUALISER.name),
      turns: [{ me: true, text }],
      queue: []
    };
  go('office', 'room');
  startRound(db.meeting, people);
}
$('ask').onsubmit = e => {
  e.preventDefault();
  const box = $('command'),
    text = box.value.trim();
  if (!text) return;
  const ring = callCommand(text.toLowerCase().replace(/[.!?]+$/, '')),
    answer = ring ?? filesCommand(text.toLowerCase().replace(/[.!?]+$/, '')) ?? voteCommand(text) ?? betsCommand(text) ?? dataCommand(text.toLowerCase().replace(/[.!?]+$/, ''));
  if (answer === null) askTeam(text);
  else if (answer) say(answer);
  // Kept if it couldn't be asked yet, so it doesn't have to be typed again
  if (answer !== null || (db.meeting && db.meeting.turns.some(t => t.me && t.text === text))) box.value = '';
  box.blur();
};
document.querySelectorAll('.tools [data-to]').forEach(b => (b.onclick = () => go(b.dataset.to)));
$('ring').onclick = startCall;

// Called by sync.js when another device changed something. Never over something half typed.
function teamSynced() {
  const typed = [...document.querySelectorAll('#view textarea')].some(x => x.value);
  if (!meetingBusy && !(route().page === 'team' && isWorkingOn(db.job)) && !voting && !typed && !editingAgent && ['office', 'person', 'team', 'saved', 'note'].includes(route().page)) draw(true);
}

window.onhashchange = () => {
  if (!location.hash.startsWith('#note')) editing = false;
  if (!location.hash.startsWith('#team')) editingAgent = cameFrom = null;
  draw();
};
draw();
tidyKeys();
say(greeting() + (brain() || keys.openrouter ? '.' : '. Add your keys in Settings, and the team can answer by themselves.'));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
