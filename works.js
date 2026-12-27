// The portfolio is for finished things that open: websites, apps and games. Fixes and other written work go on
// the page of the project they belong to, so everything about Yardstick is together under Yardstick.
// Nothing is saved twice. It's worked out from the project each time, so older ones moved by themselves.
'use strict';

/* ----- What kind of thing it is ----- */
const isFixJob = j => typeof j.fixes === 'string' || (/^\s*(?:please\s+)?fix\b/i.test(j.goal) && !jobPage(j).html);
const opensUp = j => !isFixJob(j) && !!jobPage(j).html;
const workKind = j => (isFixJob(j) ? 'Fixes' : !jobPage(j).html ? 'Written work' : (j.delivered || {}).kind || 'Website or app');
const inPortfolio = () => deliveredOnes().filter(opensUp);
// Written work that's done, and fixes from the moment they start
const writtenOnes = () =>
  [db.job, ...(db.jobs || [])]
    .filter(j => j && j.stage !== 'dropped' && (isFixJob(j) || (!openStep(j) && !opensUp(j))))
    .sort((a, b) => lastMoved(b) - lastMoved(a));

/* ----- Which project it belongs to. Worked out from what it's about, until I pick ----- */
const DULL_WORDS = new Set('website page game build make made something everything'.split(' '));
const namedIn = (title, words) => {
  const its = wordsIn(title).filter(w => !DULL_WORDS.has(w));
  return its.length && its.filter(w => words.has(w)).length / its.length >= 0.5;
};
function homeOf(j) {
  const [kind, ...rest] = (j.home || '').split(':'),
    picked = rest.join(':'),
    withNote = t => ({ file: teamFiles().find(f => projectOfFile(f) === t), note: t }),
    withFile = f => ({ file: f, note: projectOfFile(f) || '' });
  if (kind === 'none') return {};
  if (kind === 'note' && myProjects().includes(picked)) return withNote(picked);
  const byId = id => teamFiles().find(f => f.id === id || (f.was || []).includes(id)),
    own = (kind === 'file' && byId(picked)) || (typeof j.fixes === 'string' && byId(j.fixes)) || (j.makes && byId(j.makes));
  if (own) return withFile(own);
  const words = new Set(wordsIn(`${(j.delivered || {}).name || ''} ${j.goal.slice(0, 400)}`)),
    f = teamFiles().find(x => namedIn(fileTitle(x), words));
  if (f) return withFile(f);
  const note = myProjects().find(t => namedIn(t, words));
  return note ? withNote(note) : {};
}
// What I gave the team is called what I call it, such as Yardstick. Otherwise it's my project's own name
function homeName(j) {
  const { file, note } = homeOf(j),
    said = j.home !== 'none' && j.goal.match(/^Fix (?:everything|what) the team found in (.+)/);
  return (file && fileTitle(file)) || note || (said ? said[1].trim() : '');
}
function goHome(j) {
  const { file, note } = homeOf(j);
  if (file) openFilePage(file);
  else if (note) go('note', note);
  else go('office', 'projects');
}
const writtenForNote = title => writtenOnes().filter(j => homeOf(j).note === title);
const writtenForFile = f => {
  const mine = projectOfFile(f);
  return writtenOnes().filter(j => {
    const home = homeOf(j);
    return home.file === f || (mine && home.note === mine);
  });
};

/* ----- What's shown ----- */
function writtenRow(j) {
  const day = shortDate(dayKey(new Date(lastMoved(j) || Date.now()))),
    name = isFixJob(j) ? `Fixes, ${openStep(j) ? 'started ' + shortDate(j.day) : day}` : (j.delivered || {}).name || projectName(j, 80),
    now = isWorkingOn(j) ? 'Working on it now' : isLinedUp(j) ? 'Next up' : openStep(j) ? stateOf(j) : isFixJob(j) ? 'Finished' : `Written work, ${day}`;
  return h(
    'div',
    { className: 'past-row' },
    h('button', { className: 'past', onclick: () => (j.delivered && !openStep(j) ? go('office', 'portfolio/' + j.id) : openProject(j.id)) }, h('b', null, name), h('span', { className: 'soft' }, ` · ${now}`)),
    isWorkingOn(j) ? null : deleteButton(j)
  );
}
// On the page of the project they belong to
const writtenPart = list => {
  const fixes = list.filter(isFixJob),
    rest = list.filter(j => !isFixJob(j));
  return [...(fixes.length ? [h('h2', null, 'Fixes'), ...fixes.map(writtenRow)] : []), ...(rest.length ? [h('h2', null, 'Written work'), ...rest.map(writtenRow)] : [])];
};
// In the team's Projects: all of it, one project after another
function writtenInOffice() {
  const groups = new Map();
  for (const j of writtenOnes().filter(x => !openStep(x))) {
    const name = homeName(j);
    groups.set(name, [...(groups.get(name) || []), j]);
  }
  if (!groups.size) return [];
  const named = [...groups].filter(([name]) => name),
    other = groups.get('');
  return [
    h('h2', { id: 'written' }, 'Fixes and written work'),
    ...named.flatMap(([name, list]) => [
      homeOf(list[0]).file || homeOf(list[0]).note ? h('button', { className: 'written-home', onclick: () => goHome(list[0]) }, `${name} ›`) : h('p', { className: 'written-home' }, name),
      ...list.slice(0, 4).map(writtenRow),
      list.length > 4 && (homeOf(list[0]).file || homeOf(list[0]).note) ? soft(`${list.length - 4} more on its page.`) : null,
      ...(homeOf(list[0]).file || homeOf(list[0]).note ? [] : list.slice(4).map(writtenRow))
    ]),
    ...(other ? [named.length ? h('p', { className: 'written-home' }, 'Not part of a project') : null, ...other.map(writtenRow)] : [])
  ].filter(Boolean);
}
// The way there from the portfolio
function writtenLink() {
  const n = writtenOnes().filter(j => !openStep(j)).length;
  return n
    ? h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            go('office', 'projects');
            setTimeout(() => $('written') && $('written').scrollIntoView({ block: 'start' }), 60);
          }
        },
        `Fixes and written work (${n})`
      )
    : null;
}
// If it was put with the wrong project
function homePicker(j) {
  const { file, note } = homeOf(j),
    now = j.home && j.home !== 'none' && j.home.startsWith('note:') ? `note:${note}` : file ? `file:${file.id}` : note ? `note:${note}` : 'none',
    options = [...teamFiles().map(f => [`file:${f.id}`, fileTitle(f)]), ...myProjects().map(t => [`note:${t}`, t])];
  if (!options.length) return null;
  const pick = h(
    'select',
    {
      id: 'workHome',
      onchange: () => {
        const job = anyJob(j.id);
        if (!job) return;
        job.home = pick.value;
        save();
        draw(true);
        say(pick.value === 'none' ? "It isn't part of a project any more." : `It's with ${homeName(job)} now.`);
      }
    },
    h('option', { value: 'none' }, 'None of them'),
    ...options.map(([v, t]) => h('option', { value: v, selected: v === now }, t))
  );
  return h('div', { className: 'row file-project' }, h('label', { htmlFor: 'workHome' }, 'Belongs to'), pick);
}
