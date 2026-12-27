// A file or folder I gave the team has its own page in Projects, with what they said about it. It shows in the
// team's Projects and in Homebase's, and can belong to one of my own projects, like the horse app.
'use strict';

const FILE_WORDS = new Set('the for and team code file files folder final copy new project projects backup export main master source notes'.split(' '));
const wordsIn = text => (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).filter(w => !FILE_WORDS.has(w));
const fileTitle = f => f.title || firstUpper(f.name.replace(/\.\w{1,5}$/, '').replace(/[-_]+/g, ' ').trim()) || f.name;
const openFilePage = f => go('office', `projects/${f.id}`);

/* ----- Which of my own projects it's for. Guessed from its name until I pick ----- */
const myProjects = () => (OWN_APP ? [] : inFolder('Projects').filter(t => !db.notes[t].parent));
function projectOfFile(f) {
  const mine = myProjects();
  if (f.note === '' || mine.includes(f.note)) return f.note;
  const words = wordsIn(fileTitle(f)),
    // Its name counts most, then how often the project's note says it
    score = t => words.reduce((n, w) => n + (t.toLowerCase().includes(w) ? 100 : 0) + db.notes[t].text.toLowerCase().split(w).length - 1, 0),
    best = mine.map(t => [t, score(t)]).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] ? best[0] : '';
}

/* ----- What the team said about it ----- */
const hasRead = m => m.turns.some(t => t.read);
const isReview = (f, m) => m.comb && [f.id, ...(f.was || [])].includes(m.comb) && hasRead(m);
function talksAbout(f) {
  const words = [...new Set([...wordsIn(fileTitle(f)), ...wordsIn(projectOfFile(f))])],
    said = m => `${titleOf(m)} ${m.topic} ${m.turns.map(t => t.text).join(' ')}`.toLowerCase();
  return everyMeeting().filter(m => !m.forgotten && m.turns.some(t => !t.me) && (isReview(f, m) || (m.day >= (f.first || f.day) && words.some(w => said(m).includes(w)))));
}
// The boss's written verdict. A call or another question can come after it in the same meeting, and what
// was said there isn't the verdict. Older ones aren't marked, but come straight after the reading, before I speak again
function summaryIn(m) {
  const marked = [...m.turns].reverse().find(t => t.verdict);
  if (marked) return marked;
  let reading = false,
    found = null;
  for (const t of m.turns) {
    if (t.me) reading = false;
    else if (t.read) reading = true;
    else if (reading && t.name === 'Boss' && !t.second) {
      found = t;
      reading = false;
    }
  }
  return found;
}
function fileState(f) {
  const talks = talksAbout(f),
    m = talks.find(x => isReview(f, x));
  if (m && m === db.meeting && m.combing) return 'The team is going through it';
  if (m) return summaryIn(m) ? `Gone through ${shortDate(m.day)}` : 'Not finished, no verdict yet';
  return talks.length ? `Talked about ${shortDate(talks[0].day)}` : 'Not gone through yet';
}
function saidByEach(m) {
  const people = [...new Set(m.turns.filter(t => t.read).map(t => t.who))];
  return people.map(who => {
    const turns = m.turns.filter(t => t.read && t.who === who);
    return h(
      'details',
      null,
      h('summary', null, `${who}, on ${plural(turns.reduce((n, t) => n + t.read.length, 0), 'part')}`),
      ...turns.map(t => h('div', { className: 'md', innerHTML: markdown(t.text) }))
    );
  });
}
// A call or something else cut it off. What was read already isn't read again
function finishReview(m) {
  if (meetingBusy) return say('Someone is still writing in a meeting. Pause it first.');
  if (call) return say('Finish the call first.');
  m.queue = [];
  m.paused = null;
  if (m === db.meeting) go('office', 'room');
  else openMeeting(m);
  const now = db.meeting;
  now.combing = true;
  if (combLeft(now).length) return startRound(now, now.people);
  now.queue = ['Boss'];
  save();
  draw();
  runMeeting();
}
function unfinished(f, m) {
  if (m === db.meeting && meetingBusy) return [soft('They are still going through it.')];
  const left = combLeft(m),
    turns = left.length ? combTurns(f, left, m.people.filter(n => n !== 'Boss' && memberOf(n))).length + 1 : 1;
  return [
    soft(`It stopped before ${callName(db.boss)} could sum up, so there is no verdict yet.${left.length ? ` Nobody has read ${plural(left.length, 'part')} of it.` : ' Everything has been read.'} What they found so far is below.`),
    isHere(f) && fileById(m.comb)
      ? h('button', { className: 'solid', id: 'finishReview', onclick: () => finishReview(m) }, `Finish it, about ${plural(turns, 'message')}`)
      : soft('Finish it on the device you gave it from.')
  ];
}

/* ----- Its page ----- */
function projectPicker(f) {
  const mine = myProjects();
  if (!mine.length) return null;
  const now = projectOfFile(f),
    pick = h(
      'select',
      {
        id: 'fileProject',
        onchange: () => {
          fileById(f.id).note = pick.value;
          save();
          draw(true);
          say(pick.value ? `It's in ${pick.value} now.` : "It isn't in one of your projects any more.");
        }
      },
      h('option', { value: '' }, 'None of them'),
      ...mine.map(t => h('option', { value: t, selected: t === now }, t))
    );
  return h(
    'div',
    { className: 'row file-project' },
    h('label', { htmlFor: 'fileProject' }, 'Belongs to'),
    pick,
    now ? h('button', { className: 'quiet', onclick: () => go('note', now) }, `Open ${now}`) : null
  );
}
function drawFilePage(view, id) {
  wasInOffice = true;
  const f = fileById(id),
    page = h('div', { className: 'page hq-page files-page' }, officeTop('projects'));
  view.append(page);
  if (!f) return page.append(h('h1', null, "That one isn't here any more"), h('button', { className: 'solid', onclick: () => go('office', 'projects') }, 'All projects'));
  const talks = talksAbout(f),
    review = talks.find(m => isReview(f, m) && summaryIn(m)) || talks.find(m => isReview(f, m)),
    others = talks.filter(m => m !== review),
    sum = review && summaryIn(review);
  page.append(
    ...[
      h('h1', null, fileTitle(f)),
      soft(`${fileState(f)}. Given ${shortDate(f.day)}.`),
      projectPicker(f),
      fixState(f),
      ...versionPart(f),
      ...writtenPart(writtenForFile(f)),
      ...(review
        ? [
            h('h2', null, sum ? 'The verdict' : 'Not finished'),
            ...(sum ? [h('div', { className: 'md', innerHTML: markdown(sum.text) })] : unfinished(f, review)),
            h(
              'div',
              { className: 'row' },
              fixButton(f, !!sum),
              writeFixesButton(f),
              h('button', { className: 'quiet', onclick: () => openMeeting(review) }, 'Open the meeting and ask more')
            ),
            h('h2', null, 'Pros and cons from each person'),
            ...saidByEach(review)
          ]
        : isAnApp(f)
          ? [h('div', { className: 'row' }, fixButton(f, false))]
          : []),
      ...(others.length
        ? [
            h('h2', null, 'Other calls and meetings about it'),
            ...others.slice(0, 8).map(m => h('button', { className: 'said-last', onclick: () => openMeeting(m) }, h('span', null, titleOf(m)), h('i', null, `${m.call ? 'Call' : 'Meeting'}, ${shortDate(m.day)}`)))
          ]
        : []),
      h('h2', null, review ? 'The files' : 'Go through it'),
      fileCard(f),
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            const name = prompt('What should it be called?', fileTitle(f));
            if (!name || !name.trim()) return;
            fileById(f.id).title = name.trim();
            save();
            draw(true);
          }
        },
        'Change its name'
      )
    ].filter(Boolean)
  );
}

/* ----- The ways in: the team's Projects, Homebase's Projects, and the project's own page ----- */
const fileRow = f => h('button', { className: 'past', onclick: () => openFilePage(f) }, h('b', null, fileTitle(f)), h('span', { className: 'soft' }, ` · ${fileState(f)}`));
const filesInOffice = () => (teamFiles().length ? [h('h2', null, 'What you gave them'), ...teamFiles().map(fileRow)] : []);
const filesOfProject = title => {
  const list = teamFiles().filter(f => projectOfFile(f) === title);
  return [...(list.length ? [h('h2', null, 'With the AI team'), ...list.map(fileRow)] : []), ...writtenPart(writtenForNote(title))];
};
