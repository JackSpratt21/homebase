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
function mergeValue(base, mine, theirs, best) {
  if (sameAs(mine, theirs) || sameAs(theirs, base)) return mine;
  if (sameAs(mine, base)) return theirs;
  if (isPlain(mine) && isPlain(theirs)) {
    const from = isPlain(base) ? base : {},
      out = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const v = mergeValue(from[k], mine[k], theirs[k], best);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(base || [])) {
    // Only when both just added to it. Otherwise a changed one would be in there twice
    const has = (l, x) => l.some(y => sameAs(x, y));
    if ((base || []).every(x => has(mine, x) && has(theirs, x))) return [...mine, ...theirs.filter(x => !has(mine, x))];
  }
  return best === 'mine' ? mine : theirs;
}
// One note changed on two devices. If the same lines changed, the newest is kept and the other goes in note.clash for me to pick
function mergeNote(was, mine, theirs, sure = true) {
  const best = (mine.mod || 0) > (theirs.mod || 0) ? 'mine' : 'theirs',
    top = best === 'mine' ? mine : theirs,
    other = best === 'mine' ? theirs : mine,
    start = was || {},
    out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (k === 'text' || k === 'mod' || k === 'clash') continue;
    const v = k === 'app' ? (top.app ?? other.app) : mergeValue(start[k], mine[k], theirs[k], best); // whole pages aren't kept in what they started from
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
  return out;
}
