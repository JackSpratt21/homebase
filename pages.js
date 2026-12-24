// What goes on each orbit: home, an area like College, and inside a single note
'use strict';

const HIDDEN = ['Study plan', 'Inbox', 'Start here'];
const RING_NAMES = ['This week', 'This month', 'Later'];
let sky = null,
  picked = null;
const openTasksOf = title =>
  (db.notes[title].folder === 'College' ? moduleTasks(title) : tasksIn(title).sort(byDue)).filter(
    t => !t.done
  );
const ringFor = due => {
  const n = daysUntil(due);
  return n <= 7 ? 0 : n <= 31 ? 1 : 2;
};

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
    ring: due ? ringFor(due) : doing ? 1 : 2,
    rank: due ? daysUntil(due) : doing ? 100 : 900,
    label: `${title}${next ? '. Next: ' + next.text : ''}`,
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
      ring: 0,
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
          ring: ringFor(t.due),
          rank: daysUntil(t.due),
          open: () => go('orbit', 'Inbox')
        })
      );
  return items.sort((a, b) => a.rank - b.rank);
}
// Full rings push their least urgent dots outwards, and the top job always sits on the inner ring
function ringsFrom(items, room) {
  const jobs = items.filter(i => i.title !== 'Gym'),
    first = jobs.find(i => i.due && i.rank <= 7) || jobs.find(i => i.doing && !i.due) || jobs[0];
  if (first) {
    first.first = true;
    first.ring = 0;
    first.size = 9;
  }
  const rings = [[], [], []];
  items.forEach(i => rings[i.ring].push(i));
  rings[0].sort((a, b) => !!b.first - !!a.first);
  for (let r = 0; r < 2; r++) rings[r + 1].unshift(...rings[r].splice(room[r]));
  const extra = rings[2].splice(room[2]).length;
  return {
    first,
    rings: rings.map((list, r) => ({
      name: RING_NAMES[r] + (r === 2 && extra ? `, and ${extra} more` : ''),
      items: list
    }))
  };
}
function linksBetween(items) {
  const at = new Map(items.map(i => [i.title, i])),
    seen = new Set(),
    out = [];
  items.forEach(
    a =>
      db.notes[a.title] &&
      linksIn(db.notes[a.title].text).forEach(l => {
        const b = at.get(findNote(l)),
          id = b && [a.title, b.title].sort().join('|');
        if (b && a !== b && !seen.has(id)) {
          seen.add(id);
          out.push([a, b]);
        }
      })
  );
  return out;
}

const corner = (cls, top, under, onclick) =>
  h(
    onclick ? 'button' : 'div',
    { className: 'corner ' + cls, onclick: onclick || null },
    h('b', null, top),
    h('span', null, under)
  );
function shell(view, ...extra) {
  const box = h('div', { className: 'sky' });
  view.append(h('div', { className: 'orbit' }, box, ...extra));
  return box;
}
function areaNav(now) {
  return h(
    'nav',
    { className: 'areas' },
    ...['Everything', 'College', 'Projects', 'Life'].map(a =>
      h(
        'button',
        {
          className: a.toLowerCase() + (a === now ? ' on' : ''),
          onclick: () => (a === 'Everything' ? go('home') : go('area', a))
        },
        a
      )
    ),
    now === 'Everything' ? h('button', { onclick: () => go('window') }, 'Window') : null
  );
}
const isWide = () => innerWidth > 700;
const homeMargin = () => (isWide() ? [0, 104, 0, 0] : [52, 0, 0, 0]);
const homeAvoid = (w, ht) =>
  isWide()
    ? [
        [0, 0, 260, 70],
        [w - 220, 0, w, 70],
        [0, ht - 66, 260, ht],
        [w - 170, ht - 160, w, ht]
      ]
    : [];

function homeScene() {
  const { first, rings } = ringsFrom(homeItems(), isWide() ? [4, 6, 8] : [2, 4, 5]);
  return {
    first,
    scene: {
      centre: { title: '', clock: true },
      rings,
      links: linksBetween(rings.flatMap(r => r.items)),
      // Room for the dig on the left, or under the date when the screen is tall
      margin: innerWidth > 900 ? [0, 104, 0, 104] : homeMargin(),
      avoid: (w, ht) => (isWide() && innerWidth <= 900 ? [...homeAvoid(w, ht), [0, 80, 190, 240], [0, ht - 260, 270, ht]] : homeAvoid(w, ht))
    }
  };
}
function firstCorner(first) {
  return first
    ? corner(
        'first',
        firstUpper(first.next || first.title),
        `${first.title}${first.due ? ', ' + dueText(first.due) : ', do this first'}`,
        first.open
      )
    : corner('first', 'All clear', 'Nothing left to do');
}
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
const todayCorner = first =>
  h(
    'div',
    { className: 'corner first today' },
    h('i', null, 'Today'),
    ...todayRows(first).map(r =>
      h('button', { className: 'today-row', onclick: r.open }, h('b', null, r.top), h('span', null, r.under))
    )
  );
function drawHome(view) {
  if (lookReady()) return drawLook(view);
  const { first, scene } = homeScene(),
    done = db.gym.last === dayKey();
  const box = shell(
    view,
    h('div', { className: 'corner tl' }, h('b', { id: 'date' }), h('span', { id: 'weather' })),
    corner(
      'tr',
      isSick() ? 'No gym today' : done ? 'Gym done' : SPLIT[db.gym.next],
      isSick() ? 'You’re sick' : done ? `Next is ${SPLIT[db.gym.next].toLowerCase()}` : 'Next gym session',
      () => go('note', 'Gym')
    ),
    areaNav('Everything'),
    digCorner(),
    todayCorner(first),
    smallJar()
  );
  sky = new Orbit(box, scene);
  drawDaylight(view);
  drawClock();
  drawWeather();
}
function refreshHome() {
  if (!sky) return redrawLook();
  const { first, scene } = homeScene();
  sky.update(scene);
  drawClock();
  document.querySelector('.corner.first').replaceWith(todayCorner(first));
  document.querySelector('.corner.digging').replaceWith(digCorner());
}

function drawArea(view, area) {
  const items = inFolder(area)
      .filter(t => !db.notes[t].parent && t !== 'Study plan')
      .map(noteItem)
      .sort((a, b) => a.rank - b.rank),
    { first, rings } = ringsFrom(items, isWide() ? [4, 6, 8] : [2, 4, 5]),
    kind = { College: 'module', Projects: 'project', Life: 'note' }[area];
  const add = () => {
    const n = prompt(`Name of the ${kind}`);
    if (n) say(makeNote(n, area));
  };
  const box = shell(
    view,
    corner('tl', '‹ Home', plural(items.length, kind), () => go('home')),
    corner('tr', `New ${kind}`, `Add it to ${area}`, add),
    areaNav(area),
    firstCorner(first),
    area === 'Projects' ? corner('br', 'Show a visitor', '60-second demos', () => go('demo')) : null
  );
  if (area === 'College') rings[0].items.push(...helperItems());
  if (area === 'Projects') rings[0].items.push({ key: 'job match', title: 'Job match', kind: 'life', size: 8, dive: true, open: () => go('match') });
  if (area === 'Life') rings[0].items.push({ key: 'the dig', title: 'The dig', kind: 'life', size: 8, dive: true, open: () => go('dig') }, { key: 'the window', title: 'The window', kind: 'life', size: 8, dive: true, open: () => go('window') });
  sky = new Orbit(box, {
    centre: { title: area },
    rings,
    links: linksBetween(items.filter(i => rings.some(r => r.items.includes(i)))),
    margin: homeMargin(),
    avoid: homeAvoid
  });
}

// Inside a note: its tasks, then its own notes, then everything it links to
function drawInside(view, title) {
  const note = db.notes[title];
  if (!note) return drawNote(view, title);
  const open = openTasksOf(title),
    all = note.folder === 'College' ? moduleTasks(title) : tasksIn(title),
    kids = childrenOf(title),
    clean = t => firstUpper(t.text.replace(title + ': ', '')),
    noteFor = t => kids.find(k => db.notes[k].topic === clean(t)) || findNote(clean(t));
  const linked = [...new Set([...linksIn(note.text).map(findNote), ...backlinks(title)])]
    .filter(t => t && t !== title && !kids.includes(t) && t !== note.parent && db.notes[t].folder !== 'Daily')
    .slice(0, isWide() ? 7 : 4);
  const kid = note.folder === 'College' ? 'lecture' : 'note',
    add = () => {
      const n = prompt(`Name of the ${kid}`);
      if (n) say(makeNote(n, note.folder, title));
    };
  const tasks = open.slice(0, isWide() ? 5 : 3).map((t, i) => ({
    key: 'task ' + t.title + t.line,
    title: clean(t),
    task: t,
    kind: 'task',
    first: i === 0,
    size: i === 0 ? 9 : 7,
    dive: false,
    // A topic with notes opens straight away
    open: () => (noteFor(t) ? go('note', noteFor(t)) : pick(t))
  }));
  // Topics still to do are already dots on the inner ring
  const shown = open.slice(0, tasks.length).map(noteFor);
  const notes = kids
    .filter(t => !shown.includes(t))
    .sort((a, b) => !!db.notes[a].summary - !!db.notes[b].summary)
    .slice(0, 7)
    .map(t => ({ title: t, kind: note.folder.toLowerCase(), open: () => go('note', t) }));
  notes.push({ key: 'add', title: `Add a ${kid}`, kind: 'add', size: 6, dive: false, open: add });
  const detail = h('div', { className: 'corner first detail' }),
    up = note.parent || note.folder;
  function pick(t) {
    const old = t && noteFor(t);
    detail.replaceChildren(
      ...(t
        ? [
            h('b', null, clean(t)),
            h('span', null, t.due ? `Due ${dueText(t.due)}` : 'No date'),
            h(
              'div',
              { className: 'acts' },
              h(
                'button',
                {
                  onclick: () => {
                    remember();
                    toggleTask(t.title, t.line);
                    draw();
                    say(`Ticked off "${clean(t)}". Say undo if that was a slip.`);
                  }
                },
                'Done'
              ),
              h(
                'button',
                { onclick: () => (old ? go('note', old) : say(makeNote(clean(t), note.folder, title))) },
                old ? 'Read notes' : 'Write notes'
              )
            )
          ]
        : [h('b', null, 'No tasks left'), h('span', null, 'Say "add" and a task to make one')])
    );
  }
  pick(open[0]);
  const questions = [title, ...kids].flatMap(questionsIn).length;
  const side = h(
    'nav',
    { className: 'areas' },
    note.app ? h('button', { onclick: () => go('app', title) }, 'Open it') : null,
    title === 'Internships' ? h('button', { onclick: () => go('match') }, 'Job match') : null,
    hasDemo(title) ? h('button', { onclick: () => go('demo', title) }, 'Demo') : null,
    h('button', { onclick: () => go('note', title) }, 'Read'),
    questions
      ? h(
          'button',
          {
            onclick: () => {
              const q = quiz(title);
              say(q);
              speak(q);
            }
          },
          'Quiz me'
        )
      : null,
    note.folder === 'College' ? h('button', { onclick: () => askHelper('Tutor', title) }, 'Tutor') : null,
    note.folder !== 'Life' && note.folder !== 'Daily'
      ? h('button', { onclick: () => askHelper('Tester', title) }, 'Tester')
      : null,
    note.folder === 'Projects'
      ? h(
          'button',
          {
            onclick: () => {
              note.stage = STAGES[(STAGES.indexOf(note.stage) + 1) % 3];
              save();
              stageMoved(title);
              draw();
            }
          },
          note.stage || 'Idea'
        )
      : null,
    isProject(title) ? h('button', { onclick: () => startInterview(title) }, 'Interview') : null,
    title === 'AI team room' ? h('button', { onclick: () => go('office') }, 'Open it') : null
  );
  const done = all.length - open.length,
    box = shell(
      view,
      corner(
        'tl',
        `‹ ${up}`,
        all.length ? `${done} of ${plural(all.length, 'task')} done` : 'No tasks yet',
        () =>
          note.parent
            ? go('orbit', note.parent)
            : note.folder === 'Daily'
              ? go('find')
              : go('area', note.folder)
      ),
      side,
      detail
    );
  sky = new Orbit(box, {
    centre: { title, progress: all.length ? done / all.length : 0, open: () => go('note', title) },
    margin: homeMargin(),
    avoid: homeAvoid,
    rings: [
      { name: 'To do', items: tasks },
      { name: note.folder === 'College' ? 'Topics and lectures' : 'Notes', items: notes },
      {
        name: linked.length ? 'Linked' : '',
        items: linked.map(t => ({
          title: t,
          kind: db.notes[t].folder.toLowerCase(),
          open: () => go('orbit', t)
        }))
      }
    ]
  });
}

// Reading view. The note's neighbours sit along the edge of a ring on the left.
function drawNote(view, title) {
  const note = db.notes[title];
  if (!note) {
    view.append(
      h(
        'div',
        { className: 'read' },
        h(
          'div',
          { className: 'page' },
          h('h1', null, title || 'No note chosen'),
          soft('This note does not exist yet.'),
          title &&
            h('button', { className: 'solid', onclick: () => say(makeNote(title, 'Life')) }, 'Create it')
        )
      )
    );
    return;
  }
  const up = note.parent,
    family = up ? childrenOf(up) : inFolder(note.folder).filter(t => !db.notes[t].parent),
    at = family.indexOf(title),
    from = Math.max(0, Math.min(at - 3, family.length - 7));
  const arc = h(
    'nav',
    { className: 'arc' },
    h(
      'button',
      {
        className: 'up',
        onclick: () => (up ? go('orbit', up) : note.folder === 'Daily' ? go('find') : go('area', note.folder))
      },
      `‹ ${up || note.folder}`
    )
  );
  family.slice(from, from + 7).forEach((t, i, list) => {
    const k = list.length > 1 ? (i / (list.length - 1)) * 2 - 1 : 0,
      b = h(
        'button',
        { className: t === title ? 'on' : '', onclick: () => go('note', t) },
        h('i'),
        h('span', null, t)
      );
    b.style.top = 50 + k * 34 + '%';
    b.style.left = 143 - 320 * (1 - Math.sqrt(1 - (k * 0.453) ** 2)) + 'px';
    b.style.setProperty('--c', `var(--${note.folder.toLowerCase()})`);
    arc.append(b);
  });
  const name = h('input', { className: 'title', value: title });
  name.setAttribute('aria-label', 'Note title');
  name.onchange = () => {
    const to = cleanTitle(name.value),
      clash = findNote(to);
    if (!to || to === title) {
      name.value = title;
      return;
    }
    if (clash && clash !== title) {
      say(`You already have a note called "${clash}".`);
      name.value = title;
      return;
    }
    renameNote(title, to);
    history.replaceState(null, '', '#note/' + encodeURIComponent(to));
    draw();
  };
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
  const page = h(
    'div',
    { className: 'page' + (editing ? ' edit' : '') },
    h(
      'div',
      { className: 'bar' },
      name,
      h(
        'button',
        {
          className: 'quiet',
          onclick: () => {
            editing = !editing;
            draw();
          }
        },
        editing ? 'Done' : 'Edit'
      )
    )
  );
  view.append(h('div', { className: 'read' }, arc, page));
  if (editing) {
    page.append(h('div', { className: 'suggest', id: 'tips' }));
    return drawEditor(page, note);
  }
  if (title === 'Gym') page.append(...gymPanel(), ...workoutPanel());
  if (title === 'Horse app') page.append(...horsePanel());
  if (note.app) {
    page.append(
      h('button', { className: 'solid', onclick: () => go('app', title) }, 'Open it'),
      h('div', { className: 'preview' }, runPage(note.app, note))
    );
    const box = keyBox(note.app, note, () => draw(true));
    if (box) page.append(box);
  }
  if (note.summary) page.append(soft('A general summary. Your lecturer may cover it differently.'));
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
      const t = findNote(a.dataset.note);
      t ? go('note', t) : go('note', a.dataset.note);
    } else if (b) {
      toggleTask(title, +b.dataset.line);
      draw(true);
    }
  };
  const move = h(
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
  // The line for this topic in the study plan, if it has one
  const task =
    note.topic && moduleTasks(up).find(t => firstUpper(t.text.replace(up + ': ', '')) === note.topic);
  const addLecture = () => {
    if (!/^## From the lecture$/m.test(note.text)) note.text = note.text.trim() + '\n\n## From the lecture\n';
    save();
    editing = true;
    draw();
    const area = page.ownerDocument.querySelector('.page textarea');
    if (area) {
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
      area.scrollTop = area.scrollHeight;
    }
  };
  const topicButtons = note.topic
    ? h(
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
                say(
                  task.done
                    ? `"${title}" is back on your study plan.`
                    : `"${title}" is done. Say undo if that was a slip.`
                );
              }
            },
            task.done ? 'Studied, tap to undo' : 'Mark as studied'
          ),
        h('button', { className: 'quiet', onclick: addLecture }, 'Add lecture notes')
      )
    : '';
  page.append(
    body,
    topicButtons,
    h(
      'div',
      { className: 'foot' },
      h('button', { onclick: () => go('orbit', title) }, 'See its orbit'),
      isProject(title) && h('button', { onclick: () => startInterview(title) }, 'Interview me'),
      note.interviews && cvLines(note.text).length > 0 && h('button', { onclick: () => copyCvLines(title) }, 'Copy CV lines'),
      h(
        'button',
        {
          onclick: () => {
            const q = quiz(title);
            say(q);
            speak(q);
          },
          hidden: !questionsIn(title).length
        },
        'Quiz me'
      ),
      move,
      del
    )
  );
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
      h('button', { className: 'quiet', onclick: () => go('home') }, '‹ Home'),
      box,
      list
    )
  );
  show();
}
