// Home, an area like College, and a single note
'use strict';

const HIDDEN = ['Study plan', 'Inbox', 'Start here'];
const openTasksOf = title =>
  (db.notes[title].folder === 'College' ? moduleTasks(title) : tasksIn(title).sort(byDue)).filter(
    t => !t.done
  );
function noteItem(title) {
  const note = db.notes[title],
    next = openTasksOf(title)[0],
    due = next ? next.due : '',
    doing = note.stage === 'Doing';
  return {
    title,
    kind: note.folder.toLowerCase(),
    doing,
    due,
    next: next ? next.text.replace(title + ': ', '') : '',
    rank: due ? daysUntil(due) : doing ? 100 : 900,
    open: () => go(title === 'Horse app' ? 'note' : 'orbit', title)
  };
}
function homeItems() {
  const items = Object.keys(db.notes)
    .filter(t => {
      const n = db.notes[t];
      return (
        n.folder !== 'Daily' &&
        !n.parent &&
        !HIDDEN.includes(t) &&
        !n.calls && // what was agreed on calls stays in Projects
        t !== 'Gym' &&
        n.stage !== 'Done' &&
        // College modules stay in the College tab
        n.folder !== 'College' &&
        openTasksOf(t).length
      );
    })
    .map(noteItem);
  if (db.notes.Gym && db.gym.last !== dayKey())
    items.push({
      title: 'Gym',
      kind: 'life',
      rank: 5,
      next: SPLIT[db.gym.next],
      due: '',
      open: () => go('note', 'Gym')
    });
  if (db.notes.Inbox)
    tasksIn('Inbox')
      .filter(t => !t.done && t.due)
      .forEach(t =>
        items.push({
          title: t.text,
          kind: 'life',
          due: t.due,
          next: t.text,
          rank: daysUntil(t.due),
          open: () => go('orbit', 'Inbox')
        })
      );
  return items.sort((a, b) => a.rank - b.rank);
}
// The one to do first: soon, or else something I've started
function firstOf(items) {
  const jobs = items.filter(i => i.title !== 'Gym');
  return jobs.find(i => i.due && i.rank <= 7) || jobs.find(i => i.doing && !i.due) || jobs[0];
}
const homeFirst = () => firstOf(homeItems());
const isWide = () => innerWidth > 700;

// Home shows the next three things, with nothing from College (modules change each semester)
function todayRows(first) {
  if (isSick()) {
    const n = dueToday().length;
    return [
      { top: 'Sick day', under: 'Rest. See what to do', open: () => go('sick') },
      n && { top: `${plural(n, 'job')} due today`, under: 'Move to tomorrow', open: () => go('sick') }
    ].filter(Boolean);
  }
  const all = homeItems()
      .filter(i => i.kind !== 'college')
      .sort((a, b) => a.rank - b.rank),
    top = first && all.find(i => i.title === first.title),
    next = (top ? [top, ...all.filter(i => i !== top)] : all).slice(0, 3),
    rows = next.map(i => ({
      top: firstUpper(i.next || i.title),
      under: i.next && i.next !== i.title ? `${i.title}${i.due ? ', ' + dueText(i.due) : ''}` : i.due ? dueText(i.due) : '',
      open: i.open
    }));
  if (!rows.length) rows.push({ top: 'All clear', under: 'Nothing left to do', open: null });
  if (debriefDue()) rows.push({ top: 'Weekly debrief', under: 'Your team looks back at the week', open: () => startDebrief() });
  return rows;
}
function drawHome(view) {
  if (lookReady()) return drawLook(view);
  drawHomeView(view);
}
const refreshHome = () => redrawLook();

/* ----- College, Projects and Life ----- */
// Today, a day this week, or the date
function dueWord(k) {
  const n = daysUntil(k);
  return n < 0 ? 'Late' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? DAYS[fromKey(k).getDay()] : shortDate(k);
}
// A task without the name of its module in front, and the note about it if there is one
const topicOf = (title, t) => firstUpper(t.text.replace(title + ': ', ''));
const noteAbout = (title, t) => childrenOf(title).find(k => db.notes[k].topic === topicOf(title, t)) || findNote(topicOf(title, t));
function drawArea(view, area) {
  const items = inFolder(area)
      .filter(t => !db.notes[t].parent && t !== 'Study plan')
      .map(noteItem)
      .sort((a, b) => a.rank - b.rank || (db.notes[a.title].stage === 'Done') - (db.notes[b.title].stage === 'Done')),
    first = items.some(i => i.next) ? firstOf(items.filter(i => i.next)) : null,
    kind = { College: 'module', Projects: 'project', Life: 'note' }[area] || 'note',
    back = backButton('Home', () => go('home'));
  const add = () => {
    const n = prompt(`Name of the ${kind}`);
    if (n) say(makeNote(n, area));
  };
  const link = (text, open) => h('button', { className: 'quiet', onclick: open }, text),
    task = first && openTasksOf(first.title)[0],
    start = () => {
      const t = task && noteAbout(first.title, task);
      t ? go('note', t) : first.open();
    },
    card = first
      ? nextCard(
          first.due ? (area === 'Projects' ? `Next, due ${dueText(first.due)}` : dueWord(first.due)) : 'Do this first',
          firstUpper(first.next),
          first.title,
          area === 'College' ? 'Start' : 'Open',
          start
        )
      : null;
  // What I gave the AI team goes under the project it's for
  const given = f => h('button', { onclick: () => openFilePage(f) }, h('b', null, fileTitle(f)), h('span', null, fileState(f)), h('span', null, 'AI team'), h('em', null, ''));
  if (area === 'Projects')
    return bandPage(
      view,
      { picture: tilePicture('laptop'), at: '50% 14%', back, title: 'Projects', cls: 'projects-page' },
      card,
      h(
        'div',
        { className: 'project-table' },
        h('div', { className: 'heads', 'aria-hidden': 'true' }, ...['Project', 'Next step', 'Stage', 'Due'].map(t => h('span', null, t))),
        ...items.flatMap(i => [
          h(
            'button',
            { className: (i === first ? 'now' : '') + (db.notes[i.title].stage === 'Done' ? ' over' : ''), onclick: i.open },
            h('b', null, i.title),
            h('span', null, i.next ? firstUpper(i.next) : 'Nothing left to do'),
            h('span', null, db.notes[i.title].stage || 'Idea'),
            h('em', null, i.due ? dueWord(i.due) : '')
          ),
          ...teamFiles().filter(f => projectOfFile(f) === i.title).map(given)
        ]),
        ...teamFiles().filter(f => !items.some(i => i.title === projectOfFile(f))).map(given)
      ),
      h('div', { className: 'page-links' }, link('New project', add), link('Work beside me', () => go('beside')), link('Grade it', () => go('grade')), link('Show it the error', () => go('error')), link('Job match', () => go('match')), link('Show a visitor', () => go('demo')))
    );
  splitPage(
    view,
    { picture: tilePicture(area === 'College' ? 'book' : 'life'), at: area === 'College' ? '38% 50%' : '30% 50%', back, title: area, under: plural(items.length, kind) },
    card,
    h(
      'div',
      { className: 'list-rows' },
      ...items.map(i =>
        listRow({
          name: i.title,
          under: i.title === 'Gym' ? SPLIT[db.gym.next] : i.next ? firstUpper(i.next) : area === 'College' ? 'Nothing left to do' : '',
          when: i.due ? dueWord(i.due) : '',
          now: i === first,
          onclick: i.open
        })
      )
    ),
    h('div', { className: 'page-links' }, ...(area === 'College' ? [link('Show it the error', () => go('error')), link('Grade it', () => go('grade')), ...helperItems().map(x => link(x.title, x.open))] : []), link(`Add a ${kind}`, add))
  );
}

/* ----- A note, with everything that belongs to it down the left ----- */
// The same page for a module and for one of its topics. Inside a topic, the left side is still the whole module
const drawInside = (view, title) => drawNote(view, title, true);
function drawNote(view, title, overview = false) {
  const note = db.notes[title];
  if (!note)
    return view.append(
      h(
        'div',
        { className: 'page' },
        backButton('Home', () => go('home')),
        h('h1', null, title || 'No note chosen'),
        soft('This note does not exist yet.'),
        title && h('button', { className: 'solid', onclick: () => say(makeNote(title, 'Life')) }, 'Create it')
      )
    );
  if (title === 'Gym' && !editing) return drawGym(view, note);
  document.body.classList.add('paper');
  const up = note.parent,
    goUp = () => (up ? go('orbit', up) : note.folder === 'Daily' ? go('find') : go('area', note.folder)),
    page = h('article', { className: 'page note-page' + (editing ? ' edit' : '') }),
    act = (text, onclick, cls = '') => h('button', { className: cls, onclick }, text),
    questions = [title, ...childrenOf(title)].flatMap(questionsIn).length;
  view.append(
    h(
      'div',
      { className: 'read-page' + (overview ? ' overview' : '') },
      h(
        'nav',
        { className: 'read-bar' },
        backButton(up || note.folder, goUp),
        h(
          'div',
          null,
          questions && !editing
            ? act('Quiz me', () => {
                const q = quiz(title);
                say(q);
                speak(q);
              })
            : null,
          act(editing ? 'Done' : 'Edit', () => {
            editing = !editing;
            draw();
          })
        )
      ),
      noteSteps(title),
      page
    )
  );
  const name = h('textarea', { className: 'title', value: title, rows: 1 });
  name.setAttribute('aria-label', 'Note title');
  const fit = () => {
    name.style.height = 'auto';
    name.style.height = name.scrollHeight + 'px';
  };
  name.oninput = fit;
  name.onkeydown = e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    name.blur();
  };
  name.onchange = () => {
    const to = cleanTitle(name.value),
      clash = findNote(to);
    if (!to || to === title) {
      name.value = title;
      return fit();
    }
    if (clash && clash !== title) {
      say(`You already have a note called "${clash}".`);
      name.value = title;
      return fit();
    }
    renameNote(title, to);
    history.replaceState(null, '', '#note/' + encodeURIComponent(to));
    draw();
  };
  page.append(name);
  fit();
  if (editing) {
    page.append(h('div', { className: 'suggest', id: 'tips' }));
    return drawEditor(page, note);
  }
  const acts = [
    note.app && act('Open it', () => go('app', title)),
    title === 'AI team room' && act('Open it', () => go('office')),
    title === 'Internships' && act('Job match', () => go('match')),
    hasDemo(title) && act('Demo', () => go('demo', title)),
    note.folder === 'College' && !up && act('Tutor', () => askHelper('Tutor', title)),
    !up && ['College', 'Projects'].includes(note.folder) && act('Tester', () => askHelper('Tester', title)),
    isProject(title) && act('Interview me', () => startInterview(title)),
    note.interviews && cvLines(note.text).length > 0 && act('Copy CV lines', () => copyCvLines(title)),
    note.folder === 'Projects' &&
      !up &&
      act(`Stage: ${note.stage || 'Idea'}`, () => {
        note.stage = STAGES[(STAGES.indexOf(note.stage) + 1) % 3];
        save();
        stageMoved(title);
        draw(true);
      })
  ].filter(Boolean);
  if (acts.length) page.append(h('div', { className: 'note-acts' }, ...acts));
  if (note.clash) page.append(clashBox(title));
  if (title === 'Horse app') page.append(...horsePanel());
  if (note.folder === 'Projects' && !up) page.append(...filesOfProject(title));
  if (note.app) {
    page.append(h('div', { className: 'preview' }, runPage(note.app, note)));
    const box = keyBox(note.app, note, () => draw(true));
    if (box) page.append(box);
  }
  if (note.summary) page.append(soft('A general summary. Your lecturer may cover it differently.'));
  page.append(noteText(title, note));
  // The line for this topic in the study plan, if it has one
  const task = note.topic && up && moduleTasks(up).find(t => topicOf(up, t) === note.topic);
  const addLecture = () => {
    if (!/^## From the lecture$/m.test(note.text)) note.text = note.text.trim() + '\n\n## From the lecture\n';
    save();
    editing = true;
    draw();
    const area = document.querySelector('.note-page textarea:not(.title)');
    if (area) {
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
      area.scrollTop = area.scrollHeight;
    }
  };
  if (note.topic)
    page.append(
      h(
        'div',
        { className: 'row' },
        task &&
          h(
            'button',
            {
              className: task.done ? 'quiet' : 'solid',
              onclick: () => {
                remember();
                toggleTask(task.title, task.line);
                draw(true);
                say(task.done ? `"${title}" is back on your study plan.` : `"${title}" is done. Say undo if that was a slip.`);
              }
            },
            task.done ? 'Studied, tap to undo' : 'I’ve done this one'
          ),
        h('button', { className: 'quiet', onclick: addLecture }, 'Add lecture notes')
      )
    );
  page.append(noteFoot(title, note));
}
// The words of a note. Links open, and boxes tick
function noteText(title, note) {
  const body = h('div', { className: 'md' });
  body.innerHTML = markdown(note.text) || '<p class="soft">Empty note. Tap Edit to start writing.</p>';
  drawCharts(body);
  body.querySelectorAll('[data-note]').forEach(a => {
    if (!findNote(a.dataset.note)) a.classList.add('missing');
  });
  body.onclick = e => {
    const a = e.target.closest('[data-note]'),
      b = e.target.closest('[data-line]');
    if (a) {
      e.preventDefault();
      go('note', findNote(a.dataset.note) || a.dataset.note);
    } else if (b) {
      toggleTask(title, +b.dataset.line);
      draw(true);
    }
  };
  return body;
}
function noteFoot(title, note) {
  const up = note.parent,
    move = h(
      'select',
      {
        onchange: () => {
          note.folder = move.value;
          delete note.parent;
          save();
          draw(true);
        }
      },
      ...FOLDERS.map(f => h('option', { value: f, selected: f === note.folder }, f))
    );
  move.setAttribute('aria-label', 'Folder');
  let sure = false;
  const del = h(
    'button',
    {
      onclick: () => {
        if (!sure) {
          sure = true;
          del.textContent = 'Sure?';
          setTimeout(() => {
            sure = false;
            del.textContent = 'Delete';
          }, 4000);
          return;
        }
        remember();
        deleteNote(title);
        up ? go('orbit', up) : go('home');
        say(`Deleted "${title}". Say undo to get it back.`);
      }
    },
    'Delete'
  );
  return h('div', { className: 'foot' }, h('label', null, 'Kept in ', move), del);
}
// The left side: what's left to do, the notes, and what it links to
function noteSteps(title) {
  const note = db.notes[title],
    kids = childrenOf(title),
    owner = note.parent && db.notes[note.parent] && !kids.length ? note.parent : title,
    from = db.notes[owner],
    open = openTasksOf(owner),
    all = from.folder === 'College' ? moduleTasks(owner) : tasksIn(owner),
    family = childrenOf(owner),
    kid = from.folder === 'College' ? 'lecture' : 'note';
  const step = (name, under, at, onclick, first) =>
    h('button', { className: (at ? 'on' : '') + (first ? ' now' : ''), 'aria-current': at ? 'page' : 'false', onclick }, h('b', null, name), under ? h('span', null, under) : null);
  const tasks = open.map((t, i) => {
    const about = noteAbout(owner, t),
      name = topicOf(owner, t),
      when = t.due ? dueWord(t.due) : '';
    if (about && about !== owner) return step(name, when, about === title, () => go('note', about), i === 0);
    const box = h(
        'div',
        { className: 'step-acts', hidden: true },
        h(
          'button',
          {
            onclick: () => {
              remember();
              toggleTask(t.title, t.line);
              draw(true);
              say(`Ticked off "${name}". Say undo if that was a slip.`);
            }
          },
          'Done'
        ),
        h('button', { onclick: () => say(makeNote(name, from.folder, owner)) }, 'Write notes')
      ),
      b = step(name, when, false, () => (box.hidden = !box.hidden), i === 0);
    return h('div', null, b, box);
  });
  const shown = open.map(t => noteAbout(owner, t)),
    rest = family.filter(t => !shown.includes(t)).sort((a, b) => !!db.notes[a].summary - !!db.notes[b].summary),
    linked = [...new Set([...linksIn(from.text).map(findNote), ...backlinks(owner)])].filter(
      t => t && t !== owner && !family.includes(t) && !shown.includes(t) && t !== from.parent && db.notes[t].folder !== 'Daily'
    );
  // A page on its own, such as a day, has the others like it instead
  const alone = !tasks.length && !rest.length && !linked.length,
    others = alone ? inFolder(from.folder).filter(t => !db.notes[t].parent) : [],
    at = others.indexOf(owner),
    near = others.slice(Math.max(0, Math.min(at - 4, others.length - 9))).slice(0, 9),
    part = (name, list) => (list.length ? [h('h2', null, name), ...list] : []);
  const done = all.length - open.length,
    el = h(
      'aside',
      { className: 'steps' },
      alone ? null : h('button', { className: 'owner', onclick: () => go('orbit', owner), 'aria-current': owner === title ? 'page' : 'false' }, owner),
      all.length ? h('p', null, `${done} of ${plural(all.length, 'task')} done`) : null,
      ...tasks,
      ...part(tasks.length ? (from.folder === 'College' ? 'Topics and lectures' : 'Notes') : '', rest.map(t => step(t, '', t === title, () => go('note', t)))),
      ...part('Linked', linked.map(t => step(t, '', false, () => go('orbit', t)))),
      ...part(alone ? from.folder : '', near.map(t => step(t, '', t === title, () => go('note', t)))),
      from.folder === 'Daily'
        ? null
        : h(
            'button',
            {
              className: 'add-kid',
              onclick: () => {
                const n = prompt(`Name of the ${kid}`);
                if (n) say(makeNote(n, from.folder, owner));
              }
            },
            `Add a ${kid}`
          )
    );
  // Starts with the one that's open in sight
  requestAnimationFrame(() => {
    const on = el.querySelector('button.on');
    if (on && on.offsetTop > el.clientHeight - 80) el.scrollTop = on.offsetTop - el.clientHeight / 2;
  });
  return el;
}
function drawEditor(page, note) {
  const area = h('textarea', { value: note.text, placeholder: 'Start writing' }),
    tips = page.querySelector('#tips');
  area.setAttribute('aria-label', 'Note text');
  const put = (from, text) => {
    area.setRangeText(text, from, area.selectionStart, 'end');
    area.focus();
    changed();
  };
  const atLine = text => {
    const i = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1,
      pos = area.selectionStart + text.length;
    area.setRangeText(text, i, i);
    area.setSelectionRange(pos, pos);
    area.focus();
    changed();
  };
  function changed() {
    note.text = area.value;
    save();
    tips.textContent = '';
    const m = area.value.slice(0, area.selectionStart).match(/\[\[([^\]\n]*)$/);
    if (m)
      Object.keys(db.notes)
        .filter(t => t.toLowerCase().includes(m[1].toLowerCase()))
        .slice(0, 5)
        .forEach(t =>
          tips.append(h('button', { onclick: () => put(area.selectionStart - m[1].length, t + ']]') }, t))
        );
    else
      tips.append(
        h('button', { onclick: () => put(area.selectionStart, '[[') }, 'Link a note'),
        h('button', { onclick: () => atLine('- [ ] ') }, 'Task'),
        h('button', { onclick: () => atLine('## ') }, 'Heading')
      );
  }
  area.oninput = changed;
  area.onclick = changed;
  page.append(area);
  changed();
}

function drawFind(view) {
  const list = h('div', { className: 'found' }),
    box = h('input', {
      type: 'search',
      className: 'big-search',
      placeholder: 'Search your notes',
      oninput: show
    });
  box.setAttribute('aria-label', 'Search your notes');
  function show() {
    const q = box.value.trim().toLowerCase();
    list.textContent = '';
    FOLDERS.forEach(f => {
      const hits = inFolder(f).filter(t => !q || (t + ' ' + db.notes[t].text).toLowerCase().includes(q));
      if (f === 'Daily') hits.reverse();
      if (hits.length) {
        const c = h(
          'div',
          null,
          h('h2', null, f),
          ...hits.slice(0, 30).map(t => h('button', { onclick: () => go('note', t) }, t))
        );
        c.style.setProperty('--c', `var(--${f.toLowerCase()})`);
        list.append(c);
      }
    });
    if (!list.children.length) list.append(soft('No notes match that.'));
  }
  view.append(
    h(
      'div',
      { className: 'page wide' },
      backButton('Home', () => go('home')),
      box,
      list
    )
  );
  show();
}
