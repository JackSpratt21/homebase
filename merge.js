// Puts two versions of the same thing together when both changed since the last sync.
// It needs to know what they both started from (db.bases, kept by sync.js until the change has been synced).
'use strict';

const sameAs = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isPlain = x => !!x && typeof x === 'object' && !Array.isArray(x);

// What changed between two lists of lines: [from, to, new lines], counted in the old list
function lineEdits(old, now) {
  let top = 0,
    a = old.length,
    b = now.length;
  while (top < a && top < b && old[top] === now[top]) top++;
  while (a > top && b > top && old[a - 1] === now[b - 1]) a--, b--;
  const n = a - top,
    m = b - top;
  if (!n && !m) return [];
  if (n * m > 4e6) return [[top, a, now.slice(top, b)]]; // too long to go through line by line
  // How many lines the rest of each have in common
  const long = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      long[i][j] = old[top + i] === now[top + j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const out = [];
  let i = 0,
    j = 0,
    open = null;
  const done = () => {
    if (!open) return;
    const [from, to, lines] = open;
    // Lines swapped one for one are separate changes, so ticking two tasks beside each other isn't a clash
    if (to - from === lines.length) lines.forEach((l, k) => out.push([from + k, from + k + 1, [l]]));
    else out.push(open);
    open = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && old[top + i] === now[top + j]) {
      done();
      i++;
      j++;
      continue;
    }
    open = open || [top + i, top + i, []];
    if (j < m && (i === n || long[i][j + 1] >= long[i + 1][j])) open[2].push(now[top + j++]);
    else open[1] = top + ++i;
  }
  done();
  return out;
}
// Both sets of changes in one text, or null if they changed the same lines in different ways
function mergeText(base, mine, theirs) {
  const from = base.split('\n'),
    a = lineEdits(from, mine.split('\n')),
    b = lineEdits(from, theirs.split('\n')).filter(y => !a.some(x => sameAs(x, y)));
  const adds = x => x[0] === x[1];
  for (const x of a)
    for (const y of b) {
      if (adds(x) && adds(y)) continue; // both added something, so both stay
      if (adds(x) || adds(y) ? Math.max(x[0], y[0]) < Math.min(x[1], y[1]) : x[0] < y[1] && y[0] < x[1]) return null;
    }
  const all = [...a, ...b].map((e, i) => ({ e, i })).sort((p, q) => p.e[0] - q.e[0] || p.e[1] - q.e[1] || p.i - q.i),
    out = [];
  let at = 0;
  for (const { e } of all) {
    out.push(...from.slice(at, e[0]), ...e[2]);
    at = e[1];
  }
  return [...out, ...from.slice(at)].join('\n');
}
// The lines two texts share, for when there's nothing they both started from
function sharedLines(a, b) {
  const lines = a.split('\n');
  let at = 0;
  const out = [];
  for (const [from, to] of lineEdits(lines, b.split('\n'))) {
    out.push(...lines.slice(at, from));
    at = to;
  }
  return [...out, ...lines.slice(at)].join('\n');
}

// The same for settings and other saved things. best is whichever changed last
// lost(path, value) hears about anything that had to give way
function mergeValue(base, mine, theirs, best, lost, path = []) {
  if (sameAs(mine, theirs) || sameAs(theirs, base)) return mine;
  if (sameAs(mine, base)) return theirs;
  if (isPlain(mine) && isPlain(theirs)) {
    const from = isPlain(base) ? base : {},
      out = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const v = mergeValue(from[k], mine[k], theirs[k], best, lost, [...path, k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(base || [])) {
    const named = l => l.every(x => isPlain(x) && typeof x.name === 'string') && new Set(l.map(x => x.name)).size === l.length;
    if (mine.length && theirs.length && named(mine) && named(theirs) && named(base || [])) {
      // People, one by one. Somebody changed on one device and taken out on the other stays
      const by = (l, n) => (l || []).find(x => x.name === n),
        [top, other] = best === 'mine' ? [mine, theirs] : [theirs, mine],
        out = [];
      for (const { name } of [...top, ...other.filter(x => !by(top, x.name))]) {
        const [a, b, was] = [by(mine, name), by(theirs, name), by(base, name)];
        if (a && b) out.push(mergeValue(was, a, b, best, lost, [...path, name]));
        else if (!sameAs(a || b, was)) out.push(a || b);
      }
      return out;
    }
    // Only when both just added to it. Otherwise a changed one would be in there twice
    const has = (l, x) => l.some(y => sameAs(x, y));
    if ((base || []).every(x => has(mine, x) && has(theirs, x))) return [...mine, ...theirs.filter(x => !has(mine, x))];
  }
  const [kept, gone] = best === 'mine' ? [mine, theirs] : [theirs, mine];
  if (lost && gone !== undefined && gone !== null && gone !== '') lost(path, gone);
  return kept;
}

/* ----- Who has seen what ----- */
// Everything saved carries v: which windows changed it, and when each last did. If one copy has seen all the
// other's changes, it's simply newer. If neither has, they were changed apart and have to be put together
const WINDOW = Math.random().toString(36).slice(2, 7);
const SEEN_KEPT = 24;
const seenBy = (v, mod = 0) => (v && Math.max(...Object.values(v)) >= mod ? v : { ...v, old: mod }); // changed by a version that didn't keep this
const seenOf = x => seenBy(x.v, x.mod);
function seenBoth(...all) {
  const out = {};
  for (const v of all) for (const k in v || {}) out[k] = Math.max(out[k] || 0, v[k]);
  const kept = Object.entries(out).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, SEEN_KEPT);
  return Object.fromEntries(kept.sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}
function hasSeen(a, b) {
  const all = Object.values(a),
    oldest = all.length >= SEEN_KEPT ? Math.min(...all) : 0;
  return Object.entries(b).every(([k, t]) => !t || (a[k] || 0) >= t || t < oldest);
}
const apart = (a, b) => !hasSeen(a, b) && !hasSeen(b, a);

/* ----- Team projects, meetings and the rest, changed on two devices ----- */
// Each gives back { item, copy }. copy is the other version, when they can't be one
const copyId = x => `${x.id}~${(x.mod || 0).toString(36)}`;
const asCopy = (x, more) => ({ ...x, id: copyId(x), copyOf: x.id, mod: (x.mod || 0) + 1, v: { copy: (x.mod || 0) + 1 }, ...more });
const OTHER = 'Other version: ';
const otherName = t => (t.startsWith(OTHER) ? t : OTHER + t);
function restOf(top, other, but, lost) {
  const out = {};
  for (const k of new Set([...Object.keys(top), ...Object.keys(other)])) {
    if (['id', 'mod', 'v', ...but].includes(k)) continue;
    const v = mergeValue(undefined, top[k], other[k], 'mine', lost, [k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const sameTurn = (a, b) => !!a && !!b && a.agent === b.agent && a.kind === b.kind && a.task === b.task && a.ask === b.ask;
const SLIMMED = '(An earlier version of the page. Only the last one is kept.)';
function mergeTurn(top, other) {
  if (!other.out) return top;
  if (!top.out) {
    const { skipped, trouble, ...open } = top;
    return { ...open, ...other };
  }
  if (top.out === other.out) return top;
  if (other.out.endsWith(SLIMMED)) return top;
  if (top.out.endsWith(SLIMMED)) return other;
  // Both devices had this turn done. The other answer stays with it
  const also = [...(top.also || [])];
  for (const x of [{ out: other.out, by: other.by || other.ai }, ...(other.also || [])]) if (x.out !== top.out && !also.some(y => y.out === x.out)) also.push(x);
  return { ...top, also };
}
function mergeJob(top, other) {
  const log = [...(top.log || [])];
  for (const x of other.log || []) if (!log.some(y => y.at === x.at && y.text === x.text)) log.push(x);
  log.sort((a, b) => a.at - b.at);
  let n = 0;
  while (sameTurn(top.steps[n], other.steps[n])) n++;
  const data = (a, b) => Object.keys(a || {}).some(k => k in (b || {}) && !sameAs(a[k], b[k]));
  const at = Math.max(top.mod || 0, other.mod || 0);
  if ((n < top.steps.length && n < other.steps.length) || top.goal !== other.goal || data(top.appData, other.appData)) {
    const both = { at, text: 'This was changed on two devices at once, so both versions were kept' },
      goal = otherName(other.goal);
    return {
      item: { ...top, log: [...(top.log || []), both].slice(-60) },
      copy: asCopy(other, {
        goal,
        log: [...(other.log || []), both].slice(-60),
        ...(other.delivered && { delivered: { ...other.delivered, name: otherName(other.delivered.name || other.goal) } }),
        ...(!isOver(other) && { stage: 'paused' }) // so they don't both use up messages
      })
    };
  }
  const long = other.steps.length > top.steps.length ? other : top,
    item = {
      ...restOf(top, other, ['steps', 'log', 'launch', 'stage', 'slim', 'unseen', 'advice']),
      steps: long.steps.map((s, i) => (i < n ? mergeTurn(top.steps[i], other.steps[i]) : s)),
      log: log.slice(-60)
    };
  for (const k of ['launch', 'stage', 'unseen', 'advice']) {
    const v = k === 'launch' ? long.launch || top.launch || other.launch : k === 'advice' ? top.advice || other.advice : top[k];
    if (v !== undefined) item[k] = v;
  }
  return { item };
}
function mergeMeeting(top, other, lost) {
  if (top.forgotten || other.forgotten) return { item: { ...top, forgotten: true } };
  const said = t => JSON.stringify([!!t.me, t.name, !!t.second, !!t.ideas, t.text]),
    size = x => JSON.stringify(x).length;
  let n = 0;
  while (top.turns[n] && other.turns[n] && said(top.turns[n]) === said(other.turns[n])) n++;
  if (n < top.turns.length && n < other.turns.length) return { item: top, copy: asCopy(other, { title: otherName(titleOf(other)) }) };
  const long = other.turns.length > top.turns.length ? other : top,
    item = { ...restOf(top, other, ['turns', 'queue', 'paused'], lost), turns: long.turns.map((t, i) => (i < n && size(top.turns[i]) < size(other.turns[i]) ? other.turns[i] : i < n ? top.turns[i] : t)), queue: long.queue || [] };
  if (long.paused) item.paused = long.paused;
  return { item };
}
// What's worth writing down when only one can be kept. The rest is machinery, like when something was last opened
const WORTH = { weights: ['kg'], files: ['title', 'note'], lessons: ['text'], playbooks: ['text', 'name', 'title'], meetings: ['title'] };
function mergeItem(kind, top, other, lost) {
  const say = (path, value) => (WORTH[kind] || []).includes(path[path.length - 1]) && lost(path, value);
  const r =
    kind === 'jobs'
      ? mergeJob(top, other)
      : kind === 'meetings'
        ? mergeMeeting(top, other, say)
        : kind === 'workouts' && !sameAs(top.sets, other.sets)
          ? { item: top, copy: asCopy(other) }
          : { item: { ...restOf(top, other, [], say) } };
  r.item = { ...r.item, ...(top.id && { id: top.id }), mod: Math.max(top.mod || 0, other.mod || 0) + 1 };
  r.item.v = seenBoth(seenOf(top), seenOf(other), { [WINDOW]: r.item.mod });
  return r;
}
// One note changed on two devices. If the same lines changed, the newest is kept and the other goes in note.clash for me to pick
function mergeNote(was, mine, theirs, sure = true, lost) {
  const best = (mine.mod || 0) > (theirs.mod || 0) ? 'mine' : 'theirs',
    top = best === 'mine' ? mine : theirs,
    other = best === 'mine' ? theirs : mine,
    start = was || {},
    out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (['text', 'mod', 'v', 'clash'].includes(k)) continue;
    const v = k === 'app' ? (top.app ?? other.app) : mergeValue(start[k], mine[k], theirs[k], best, k === 'appData' ? lost : null, [k]); // whole pages aren't kept in what they started from
    if (v !== undefined) out[k] = v;
  }
  out.text = mine.text;
  const clash = [...(top.clash || [])];
  for (const c of other.clash || []) if (!clash.some(x => x.text === c.text)) clash.push(c);
  if (mine.text !== theirs.text) {
    const text = sure ? mergeText(was ? was.text : sharedLines(mine.text, theirs.text), mine.text, theirs.text) : null;
    out.text = text ?? top.text;
    if (text === null && !clash.some(x => x.text === other.text)) clash.push({ text: other.text, at: other.mod || 0 });
  }
  if (clash.length) out.clash = clash;
  out.mod = Math.max(mine.mod || 0, theirs.mod || 0) + 1;
  out.v = seenBoth(seenOf(mine), seenOf(theirs), { [WINDOW]: out.mod });
  return out;
}
