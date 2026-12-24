// Markdown, links, tasks and quiz questions
'use strict';

const escapeHtml = s =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TASK = /^(\s*[-*]\s+)\[([ xX])\]\s+(.*)$/;
const DUE = /\s*@(\d{4}-\d{2}-\d{2})\b/;

/* Link names ignore capitals, so [[gym]] finds "Gym" */
const findNote = name =>
  Object.hasOwn(db.notes, name)
    ? name
    : Object.keys(db.notes).find(t => t.toLowerCase() === name.trim().toLowerCase());
/* Looser match for commands, so "nosql" finds "NoSQL Data Architectures" */
const guessNote = name =>
  findNote(name) ||
  Object.keys(db.notes).find(t => t.toLowerCase().startsWith(name.toLowerCase())) ||
  Object.keys(db.notes).find(t => name.length > 2 && t.toLowerCase().includes(name.toLowerCase()));
const linksIn = text => [...text.matchAll(/\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/g)].map(m => m[1].trim());
const backlinks = title =>
  Object.keys(db.notes)
    .filter(t => t !== title && linksIn(db.notes[t].text).some(l => findNote(l) === title))
    .sort();
const inFolder = f =>
  Object.keys(db.notes)
    .filter(t => db.notes[t].folder === f)
    .sort();
const linkText = s => s.replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1');
const plain = s => linkText(s).replace(/[*`]/g, '');

const childrenOf = title => Object.keys(db.notes).filter(t => db.notes[t].parent === title);
function deleteNote(title) {
  childrenOf(title).forEach(t => {
    delete db.notes[t].parent;
  });
  delete db.notes[title];
  save();
}

/* ----- Tasks ----- */
function tasksIn(title) {
  const out = [];
  db.notes[title].text.split('\n').forEach((line, i) => {
    const m = line.match(TASK);
    if (!m) return;
    const due = m[3].match(DUE);
    out.push({
      title,
      line: i,
      done: m[2] !== ' ',
      text: plain(m[3].replace(DUE, '')),
      about: linksIn(m[3]).map(findNote),
      due: due ? due[1] : ''
    });
  });
  return out;
}
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999');
const openTasks = () =>
  Object.keys(db.notes)
    .filter(t => t !== 'Study plan')
    .flatMap(tasksIn)
    .filter(t => !t.done)
    .sort(byDue);
const planTasks = () => (db.notes['Study plan'] ? tasksIn('Study plan') : []);
const studyTasks = () =>
  planTasks()
    .filter(t => !t.done && t.due)
    .sort(byDue);
/* A module's tasks are the ones in its own note plus its lines in the study plan */
const moduleTasks = title =>
  tasksIn(title)
    .concat(planTasks().filter(t => t.about.includes(title)))
    .sort(byDue);
function toggleTask(title, line) {
  const lines = db.notes[title].text.split('\n'),
    m = (lines[line] || '').match(TASK);
  if (!m) return;
  const was = typeof halfway === 'function' && halfway(title);
  lines[line] = `${m[1]}[${m[2] === ' ' ? 'x' : ' '}] ${m[3]}`;
  db.notes[title].text = lines.join('\n');
  save();
  if (m[2] === ' ' && typeof tickMoved === 'function') tickMoved(title, was); // Ms Harte might ring
}
/* New tasks go under the last task in the note, so they don't end up below the quiz questions */
function addTask(title, line) {
  const n = db.notes[title] || (db.notes[title] = { folder: 'Life', text: '', stage: 'Idea' }),
    lines = n.text.split('\n');
  let at = lines.findLastIndex(x => TASK.test(x)) + 1;
  if (!at) {
    at = lines.findIndex(x => x.startsWith('## '));
    if (at < 0) at = lines.length;
    lines.splice(at, 0, '', line, '');
  } else lines.splice(at, 0, line);
  n.text = lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  save();
}
function renameNote(from, to) {
  for (const t in db.notes) if (db.notes[t].parent === from) db.notes[t].parent = to;
  db.notes = Object.fromEntries(Object.entries(db.notes).map(([t, n]) => [t === from ? to : t, n]));
  for (const t in db.notes)
    db.notes[t].text = db.notes[t].text.replace(/\[\[([^\]|\n]+)(\|[^\]\n]*)?\]\]/g, (all, name, alias) =>
      name.trim().toLowerCase() === from.toLowerCase() ? `[[${to}${alias || ''}]]` : all
    );
  save();
}

/* ----- Quiz: the bullet points under "Explain it out loud" in a note ----- */
function questionsIn(title) {
  let on = false;
  const out = [];
  for (const line of db.notes[title].text.split('\n')) {
    if (/^#/.test(line)) on = /explain it out loud/i.test(line);
    else if (on && /^\s*[-*]\s+(?!\[)/.test(line))
      out.push({ title, q: plain(line.replace(/^\s*[-*]\s+/, '')) });
  }
  return out;
}
let lastQuestion = '';
function quiz(title) {
  const all = (title ? [title, ...childrenOf(title)] : inFolder('College')).flatMap(questionsIn),
    left = all.filter(x => x.q !== lastQuestion),
    pick = (left.length ? left : all)[Math.floor(Math.random() * (left.length || all.length))];
  if (!pick)
    return 'No questions yet. Add some under a heading called "Explain it out loud" in a college note.';
  lastQuestion = pick.q;
  return `${pick.title}: ${pick.q}`;
}

/* ----- Markdown ----- */
function inline(raw) {
  const code = [];
  let s = escapeHtml(raw.replace(/\u0000/g, '')).replace(/`([^`]+)`/g, (_, c) => {
    code.push(c);
    return `\u0000${code.length - 1}\u0000`;
  });
  s = s
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_, name, alias) => `<a href="#" data-note="${name.trim()}">${alias || name}</a>`
    )
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
}
function markdown(text) {
  const out = [];
  let list = '',
    para = [],
    fence = null,
    mermaid = false;
  const endPara = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
  };
  const endList = () => {
    if (list) out.push(`</${list}>`);
    list = '';
  };
  const end = () => {
    endPara();
    endList();
  };
  const item = (type, html) => {
    endPara();
    if (list !== type) {
      endList();
      out.push(`<${type}>`);
      list = type;
    }
    out.push(html);
  };
  const block = () => {
    out.push(
      `<pre><code${mermaid ? ' class="mermaid-code"' : ''}>${escapeHtml(fence.join('\n'))}</code></pre>`
    );
    fence = null;
  };
  text.split('\n').forEach((line, i) => {
    let m;
    if (fence) {
      if (/^```/.test(line)) block();
      else fence.push(line);
    } else if (/^```/.test(line)) {
      end();
      fence = [];
      mermaid = /^```\s*mermaid/i.test(line);
    } else if ((m = line.match(TASK))) {
      const due = m[3].match(DUE),
        done = m[2] !== ' ';
      item(
        'ul',
        `<li class="task${done ? ' done' : ''}"><button data-line="${i}" aria-pressed="${done}"><span class="box"></span><span>${inline(linkText(m[3].replace(DUE, '')))}${due ? ` <span class="soft">${shortDate(due[1])}</span>` : ''}</span></button></li>`
      );
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      end();
      out.push('<hr>');
    } else if ((m = line.match(/^\s*[-*]\s+(.*)$/))) item('ul', `<li>${inline(m[1])}</li>`);
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) item('ol', `<li>${inline(m[1])}</li>`);
    else if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
      end();
      out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      end();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else if (!line.trim()) end();
    else {
      endList();
      para.push(line);
    }
  });
  if (fence) block();
  end();
  return out.join('');
}
