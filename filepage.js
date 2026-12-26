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
const isReview = (f, m) => m.comb && [f.id, ...(f.was || [])].includes(m.comb);
function talksAbout(f) {
  const words = [...new Set([...wordsIn(fileTitle(f)), ...wordsIn(projectOfFile(f))])],
    said = m => `${titleOf(m)} ${m.topic} ${m.turns.map(t => t.text).join(' ')}`.toLowerCase();
  return everyMeeting().filter(m => !m.forgotten && m.turns.some(t => !t.me) && (isReview(f, m) || (m.day >= (f.first || f.day) && words.some(w => said(m).includes(w)))));
}
const summaryIn = m => [...m.turns].reverse().find(t => t.name === 'Boss' && !t.second);
function fileState(f) {
  const talks = talksAbout(f),
    m = talks.find(x => isReview(f, x));
  if (m && m === db.meeting && m.combing) return 'The team is going through it';
  if (m) return summaryIn(m) ? `Gone through ${shortDate(m.day)}` : 'Partly gone through';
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
function fixJob(f, m) {
  if (running) return say('They are still working on another project. Stop that one first, or wait for it.');
  draftJob(
    `Fix what the team found in ${fileTitle(f)}\n\nWhat they said when they went through it:\n${summaryIn(m).text}`,
    'Here is what they found. Say which part you want done, then give it to the boss.',
    { meeting: idOf(m) }
  );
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
      ...(review
        ? [
            h('h2', null, sum ? 'The verdict' : 'What they said so far'),
            sum ? h('div', { className: 'md', innerHTML: markdown(sum.text) }) : null,
            h(
              'div',
              { className: 'row' },
              sum ? h('button', { className: 'solid', onclick: () => fixJob(f, review) }, 'Get them to fix it') : null,
              h('button', { className: 'quiet', onclick: () => openMeeting(review) }, 'Open the meeting and ask more')
            ),
            h('h2', null, 'Pros and cons from each person'),
            ...saidByEach(review)
          ]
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
  return list.length ? [h('h2', null, 'With the AI team'), ...list.map(fileRow)] : [];
};
