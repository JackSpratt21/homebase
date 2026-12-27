// Sync between devices through a private GitHub Gist.
// Each note, weigh-in, workout, meeting, vote and team project remembers when it last changed, and the newest wins.
// If anything changed on two devices without either seeing the other's change, both are put together, or both are kept (merge.js).
// Deletions are remembered too, so a deleted note doesn't come back from another device.
// API keys and the GitHub token are kept apart (homebase-keys) and are never synced.
'use strict';

// The team is the same in Homebase and in its own app (team.html), so both of them use the team's file.
// Homebase has a second file for everything else.
const TEAM_FILE = 'homebase-team-sync.json';
const SYNC_FILE = OWN_APP ? TEAM_FILE : 'homebase-sync.json';
const OTHER_APP = OWN_APP ? 'homebase' : 'homebase-team'; // where the other one saves, in the same browser
const TEAM_KEYS = ['boss', 'agents', 'bets', 'letGo', 'ownMost', 'ownTurn'];
const NEWEST_ONLY = ['bets', 'ownTurn']; // the app runs these by itself
const MINE_TO_KNOW = ['settings', 'boss', 'agents', 'helpers', 'chats', 'gym', 'remembered']; // written down if only one can be kept
// What's open (job and meeting) is up to each device. The things themselves are synced one by one, in their lists.
const LOCAL_ONLY = ['weather', 'workoutDraft', 'mods', 'deleted', 'notes', 'weights', 'workouts', 'syncedAt', 'sharedTeam', 'beside', 'bases', 'revs', 'gone', ...Object.entries(LISTS).flat().filter(Boolean)];
let syncSnap = null,
  syncTimer = null,
  syncing = null,
  syncAgain = false;

const MADE_AGAIN = ['facts', 'memory']; // worked out from the others, so the newest is always right
const noMod = x => JSON.stringify({ ...x, mod: 0, v: undefined });
const itemsOf = (d, list) => [LISTS[list] && d[LISTS[list]], ...(d[list] || [])].filter(Boolean);
const byItsId = l => Object.fromEntries(l.map(x => [x.id, x]));
const shared = d => Object.keys(d).filter(k => !LOCAL_ONLY.includes(k));
function snapOf(d) {
  return {
    notes: Object.fromEntries(Object.entries(d.notes || {}).map(([t, n]) => [t, noMod(n)])),
    weights: Object.fromEntries((d.weights || []).map(w => [w.day, noMod(w)])),
    workouts: Object.fromEntries((d.workouts || []).map(w => [w.id, noMod(w)])),
    ...Object.fromEntries(Object.keys(LISTS).map(list => [list, Object.fromEntries(itemsOf(d, list).map(x => [x.id, noMod(x)]))])),
    rest: Object.fromEntries(shared(d).map(k => [k, JSON.stringify(d[k])])),
    noteMods: Object.fromEntries(Object.entries(d.notes || {}).map(([t, n]) => [t, n.mod || 0])),
    seen: Object.fromEntries(
      [
        ...Object.entries(d.notes || {}).map(([t, n]) => ['notes:' + t, n]),
        ...(d.weights || []).map(w => ['weights:' + w.day, w]),
        ...(d.workouts || []).map(w => ['workouts:' + w.id, w]),
        ...Object.keys(LISTS).filter(l => !MADE_AGAIN.includes(l)).flatMap(l => itemsOf(d, l).map(x => [`${l}:${x.id}`, x]))
      ].map(([id, x]) => [id, seenOf(x)])
    )
  };
}
// What something was before I changed it, kept until the change is synced
function keepBase(id, was, mod) {
  if (!keys.gh || id in db.bases) return;
  const from = was ? JSON.parse(was) : null;
  if (from && id.startsWith('notes:')) delete from.app; // too big to keep twice
  db.bases[id] = { was: from, mod };
}
// Called by save(): stamps whatever changed since the last save
function stampChanges(quiet) {
  for (const list in LISTS) for (const x of itemsOf(db, list)) x.id = x.id || noteKey();
  if (!syncSnap) return (syncSnap = snapOf(db));
  const now = Date.now(),
    old = syncSnap;
  db.mods = db.mods || {};
  db.deleted = db.deleted || {};
  db.bases = db.bases || {};
  db.revs = db.revs || {};
  db.gone = db.gone || {};
  const each = (kind, pairs) => {
    const seen = new Set();
    for (const [k, x] of pairs) {
      seen.add(k);
      const id = `${kind}:${k}`;
      if (old[kind][k] !== noMod(x)) {
        const was = kind === 'notes' ? old.noteMods[k] || 0 : x.mod || 0;
        if (kind === 'notes') keepBase(`notes:${k}`, old.notes[k], was);
        x.mod = Math.max(now, was + 1); // even if this device's clock is slow
        if (!MADE_AGAIN.includes(kind)) x.v = seenBoth(old.seen[id], x.v, db.gone[id], { [WINDOW]: x.mod });
      }
      delete db.deleted[id];
      delete db.gone[id];
    }
    for (const k in old[kind]) if (!seen.has(k)) {
      const was = (kind === 'notes' && old.noteMods[k]) || 0;
      if (kind === 'notes') keepBase(`notes:${k}`, old.notes[k], was);
      db.deleted[`${kind}:${k}`] = Math.max(now, was + 1);
      if (old.seen[`${kind}:${k}`]) db.gone[`${kind}:${k}`] = old.seen[`${kind}:${k}`]; // what I had seen of it
    }
  };
  each('notes', Object.entries(db.notes));
  each('weights', (db.weights || []).map(w => [w.day, w]));
  each('workouts', (db.workouts || []).map(w => [w.id, w]));
  for (const list in LISTS) each(list, itemsOf(db, list).map(x => [x.id, x]));
  for (const k of shared(db)) if (old.rest[k] !== JSON.stringify(db[k])) {
    const was = db.mods[k] || 0;
    if (!NEWEST_ONLY.includes(k)) keepBase(`rest:${k}`, old.rest[k], was);
    db.revs[k] = seenBoth(seenBy(db.revs[k], was), { [WINDOW]: Math.max(now, was + 1) });
    db.mods[k] = Math.max(now, was + 1);
  }
  syncSnap = snapOf(db);
  if (!quiet) syncSoon();
}

// Two devices can each finish a turn of the same job. The newer copy is kept, with the other one's answers added.
function fillIn(job, other) {
  const same = (a, b) => a && b && a.agent === b.agent && a.kind === b.kind && a.task === b.task && a.ask === b.ask,
    plan = job.steps[0],
    theirPlan = other.steps[0];
  let filled = false;
  if (same(plan, theirPlan) && !plan.out && theirPlan.out) {
    job = { ...job, steps: other.steps, launch: other.launch };
    filled = true;
  } else
    job = {
      ...job,
      steps: job.steps.map((s, i) => {
        const o = other.steps[i];
        if (s.out || s.skipped || !same(s, o) || !o.out) return s;
        filled = true;
        return { ...s, out: o.out, by: o.by };
      })
    };
  return filled ? { ...job, mod: Math.max(job.mod || 0, other.mod || 0) + 1 } : null;
}
const ASIDE = 'Kept from another device';
const mergeNews = []; // what I should be told about, once it's in place
function tellMerged() {
  const n = mergeNews.shift();
  if (!n) return;
  const more = mergeNews.splice(0).length,
    also = more ? ` The same happened to ${plural(more, 'other thing')}.` : '';
  if (n.kind === 'aside') {
    say(`Something changed on two devices at once. The newest is being used, and the other is written down in "${ASIDE}".${also}`);
    return $('offer').append(h('button', { className: 'solid', onclick: () => go('note', ASIDE) }, 'See it'));
  }
  say(`${n.kind === 'workouts' ? n.name : `"${n.name}"`} was changed on two devices at once, so both versions are kept.${n.kind === 'workouts' ? '' : ` The other one starts with "${OTHER.trim()}"`}${n.kind === 'workouts' ? '' : '.'}${also}`);
  const open = { jobs: () => openProject(n.copy), meetings: () => meetingById(n.copy) && openMeeting(meetingById(n.copy)), workouts: () => go('note', 'Gym') }[n.kind];
  $('offer').append(h('button', { className: 'solid', onclick: open }, 'See the other one'));
}
// Puts two copies together. On a tie the other copy wins (the gist's), so devices end up the same.
// team: only what the team has, because the rest of the other copy belongs to the other app.
function mergeData(mine, theirs, { team = false, tie = 'theirs', bases = {}, first = false } = {}) {
  const out = { ...mine },
    lists = Object.keys(LISTS),
    deleted = { ...(mine.deleted || {}) };
  for (const [k, t] of Object.entries(theirs.deleted || {})) if (!team || lists.includes(k.split(':')[0])) deleted[k] = Math.max(t, deleted[k] || 0);
  const newer = (a, b) => ((a || 0) === (b || 0) ? tie === 'mine' : (a || 0) > (b || 0)),
    pick = (a, b) => {
      if (!a || !b) return a || b;
      if (noMod(a) === noMod(b)) return (a.mod || 0) >= (b.mod || 0) ? a : b;
      const [best, other] = newer(a.mod, b.mod) ? [a, b] : [b, a];
      return (best.steps && other.steps && fillIn(best, other)) || best;
    },
    gone = { ...(mine.gone || {}) },
    news = [],
    copies = {},
    aside = [];
  for (const [k, g] of Object.entries(theirs.gone || {})) if (!team || lists.includes(k.split(':')[0])) gone[k] = seenBoth(gone[k], g);
  const lost = what => (path, value) => aside.push(`${[what, ...path].filter(Boolean).join(', ')}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  // Two copies of one thing. If neither has seen the other's changes they're put together
  const put = (kind, k, a, b) => {
    if (!a || !b || MADE_AGAIN.includes(kind)) return pick(a, b);
    const va = seenOf(a),
      vb = seenOf(b);
    if (noMod(a) === noMod(b)) {
      const x = pick(a, b),
        v = seenBoth(va, vb);
      return !(a.v || b.v) || sameAs(x.v, v) ? x : { ...x, v };
    }
    if (!a.v && !b.v) return pick(a, b);
    if (!apart(va, vb) || kind === 'notes') return newer(a.mod, b.mod) ? a : b; // notes are done below
    const mineFirst = (a.mod || 0) === (b.mod || 0) ? noMod(a) > noMod(b) : a.mod > b.mod,
      r = mergeItem(kind, ...(mineFirst ? [a, b] : [b, a]), lost(kind === 'weights' ? `Weigh-in on ${shortDate(k)}` : ''));
    if (r.copy) {
      copies[r.copy.id] = r.copy;
      news.push({ kind, name: kind === 'jobs' ? projectName(r.item) : kind === 'meetings' ? titleOf(r.item) : `The workout on ${shortDate(r.item.day)}`, copy: r.copy.id });
    }
    return r.item;
  };
  // Gives back the thing if it should still be there. A change made without seeing the deletion wins over it
  const alive = (kind, k, x) => {
    const id = `${kind}:${k}`,
      t = deleted[id];
    if (!x || !t || (x.mod || 0) > t) return x;
    return gone[id] && !MADE_AGAIN.includes(kind) && !hasSeen(gone[id], seenOf(x)) ? { ...x, mod: t + 1, v: seenBoth(gone[id], seenOf(x), { [WINDOW]: t + 1 }) } : null;
  };
  const join = (kind, a, b) => {
    const all = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = alive(kind, k, put(kind, k, a[k], b[k]));
      if (x) all[k] = x;
    }
    for (const id in copies) {
      if (!all[id] && !deleted[`${kind}:${id}`]) all[id] = copies[id];
      delete copies[id];
    }
    return all;
  };
  if (!team) {
    const a = mine.notes || {},
      b = theirs.notes || {};
    out.notes = join('notes', a, b);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const id = 'notes:' + k,
        base = bases[id];
      if (a[k] && b[k] && noMod(a[k]) !== noMod(b[k])) {
        const va = seenOf(a[k]),
          vb = seenOf(b[k]);
        if (a[k].v || b[k].v ? apart(va, vb) : first && a[k].mod && b[k].mod) out.notes[k] = mergeNote(base && base.was, a[k], b[k], !!base, lost(k));
      } else if (base && !out.notes[k]) {
        // Deleted on one device and changed on the other. The change is kept
        const kept = !a[k] ? (b[k].mod || 0) > base.mod && b[k] : a[k];
        if (kept) {
          const mod = Math.max(kept.mod || 0, deleted[id] || 0) + 1;
          out.notes[k] = { ...kept, mod, v: seenBoth(seenOf(kept), gone[id], { [WINDOW]: mod }) };
        }
      }
    }
    const byDay = l => Object.fromEntries((l || []).map(w => [w.day, w]));
    out.weights = Object.values(join('weights', byDay(mine.weights), byDay(theirs.weights))).sort((a, b) =>
      a.day.localeCompare(b.day)
    );
    out.workouts = Object.values(join('workouts', byItsId(mine.workouts || []), byItsId(theirs.workouts || [])));
    out.version = Math.max(mine.version || 0, theirs.version || 0);
  }
  for (const list of lists) {
    const all = join(list, byItsId(itemsOf(mine, list)), byItsId(itemsOf(theirs, list))),
      open = LISTS[list],
      id = open && mine[open] && mine[open].id;
    if (open) {
      out[open] = all[id] || null;
      delete all[id];
    }
    // Newest first. Ids start with the time they were made
    out[list] = Object.values(all).sort((a, b) => (b.day || '').localeCompare(a.day || '') || b.id.localeCompare(a.id));
  }
  out.mods = { ...(mine.mods || {}) };
  out.revs = { ...(mine.revs || {}) };
  for (const k of team ? TEAM_KEYS : new Set([...shared(mine), ...shared(theirs)])) {
    const a = (mine.mods || {})[k] || 0,
      b = (theirs.mods || {})[k] || 0,
      base = bases['rest:' + k],
      ra = seenBy((mine.revs || {})[k], a),
      rb = seenBy((theirs.revs || {})[k], b),
      same = k in mine && k in theirs && sameAs(mine[k], theirs[k]);
    if (same && ((mine.revs || {})[k] || (theirs.revs || {})[k])) out.revs[k] = seenBoth(ra, rb);
    if (k in mine && k in theirs && !same && !NEWEST_ONLY.includes(k) && a && b && apart(ra, rb)) {
      out[k] = mergeValue(base && base.was, mine[k], theirs[k], a > b ? 'mine' : 'theirs', MINE_TO_KNOW.includes(k) ? lost(k) : null);
      out.mods[k] = Math.max(a, b) + 1;
      out.revs[k] = seenBoth(ra, rb, { [WINDOW]: out.mods[k] });
      continue;
    }
    if (k in theirs && (!(k in mine) || !newer(a, b))) {
      out[k] = theirs[k];
      out.mods[k] = b;
      if (!same && (theirs.revs || {})[k]) out.revs[k] = theirs.revs[k];
    }
  }
  if (team && !mine.sharedTeam) {
    // The two apps had their own bets until now, so the longer run is kept
    const runs = d => ((d.bets && d.bets.rounds) || []).length;
    if (runs(mine) !== runs(theirs)) {
      out.bets = runs(mine) > runs(theirs) ? mine.bets : theirs.bets;
      out.mods.bets = Math.max((mine.mods || {}).bets || 0, (theirs.mods || {}).bets || 0) + 1;
    }
    out.sharedTeam = true;
  }
  out.deleted = deleted;
  out.gone = gone;
  if (aside.length) {
    const old = out.notes[ASIDE],
      lines = [...new Set(aside)].filter(l => !old || !old.text.includes(l));
    if (lines.length) {
      const mod = Math.max(Date.now(), ((old || {}).mod || 0) + 1, (deleted['notes:' + ASIDE] || 0) + 1),
        text = `${old ? old.text.trimEnd() : 'When something changed on two devices at once and only one could be used, the newest was. The other is written here, so you can put it back.'}\n\n## ${shortDate(dayKey())}\n${lines.map(l => `- ${l}`).join('\n')}`;
      out.notes = { ...out.notes, [ASIDE]: { folder: 'Life', stage: 'Idea', ...old, text, mod, v: seenBoth(old && seenOf(old), { [WINDOW]: mod }) } };
      news.push({ kind: 'aside' });
    }
  }
  mergeNews.push(...news);
  return joinTeam(out);
}
// Swaps the merged data in. A page that's open or an AI that's working may be holding on to a note or a
// project, so those stay the same objects and only what's in them changes.
function putInPlace(merged) {
  const refill = (old, now) => {
    if (!old || !now || old === now) return now;
    const fresh = { ...now };
    for (const k in old) delete old[k];
    return Object.assign(old, fresh);
  };
  const open = typeof editing !== 'undefined' && editing ? route().title : '',
    mine = open && db.notes[open];
  // Deleted somewhere else while I'm writing in it
  if (mine && !merged.notes[open]) merged.notes[open] = { ...mine, mod: Math.max(Date.now(), ((merged.deleted || {})['notes:' + open] || 0) + 1) };
  for (const t in merged.notes) merged.notes[t] = refill(db.notes[t], merged.notes[t]);
  for (const list in LISTS) {
    const had = byItsId(itemsOf(db, list)),
      to = LISTS[list];
    if (to && merged[to]) merged[to] = refill(had[merged[to].id], merged[to]);
    merged[list] = merged[list].map(x => refill(had[x.id], x));
  }
  db = merged;
  syncSnap = snapOf(db);
  if (mergeNews.length) setTimeout(tellMerged, 3000); // unless it's been said by then
  before = null; // undo goes back to a whole copy, which would undo the other device's changes too
  const area = mine && document.querySelector('#view textarea[aria-label="Note text"]');
  if (area && area.value !== db.notes[open].text) {
    // Keep my place, counted from whichever end didn't change
    const old = area.value,
      text = db.notes[open].text,
      at = area.selectionStart,
      moved = old.slice(0, at) === text.slice(0, at) ? at : Math.max(0, text.length - (old.length - at)),
      top = area.scrollTop;
    area.value = text;
    if (document.activeElement === area) area.setSelectionRange(moved, moved);
    area.scrollTop = top;
  }
}
// Another window of the same app saved something since this one last looked. Without this, the last to save would win everything
function takeOtherWindow() {
  if (brokenSave) return false;
  let text, theirs;
  try {
    text = localStorage.getItem(KEY);
    if (!text || text === lastSaved) return false;
    theirs = JSON.parse(text);
  } catch (e) {
    return false;
  }
  if (!theirs || !isNotes(theirs.notes)) return false;
  lastSaved = text;
  const had = JSON.stringify(db),
    merged = mergeData(db, giveIds(theirs));
  // What it has already synced is synced. What only I have isn't
  const bases = { ...(theirs.bases || {}) };
  for (const [id, b] of Object.entries(db.bases || {})) {
    const k = id.slice(id.indexOf(':') + 1),
      note = id.startsWith('notes:'),
      at = d => Math.max((d.deleted || {})[id] || 0, (note ? (d.notes[k] || {}).mod : (d.mods || {})[k]) || 0);
    if (!(id in bases) && at(db) > at(theirs)) bases[id] = b;
  }
  merged.bases = bases;
  if (JSON.stringify(merged) === had) return false;
  putInPlace(merged);
  return true;
}
// Puts merged data in place and saves it. Returns false if there was nothing new in it.
function takeIn(merged) {
  if (JSON.stringify(merged) === JSON.stringify(db)) return false;
  putInPlace(merged);
  // Two teams' lists together can be over the limit. What's dropped is stamped, so it goes everywhere.
  const count = () => Object.keys(LISTS).map(l => db[l].length).join();
  const had = count();
  db.meetings = keepMeetings(db.meetings);
  db.jobs = keepJobs(db.jobs);
  db.votes = db.votes.slice(0, VOTES_KEPT);
  db.memory = db.memory.slice(0, MEMORIES_KEPT);
  db.facts = db.facts.slice(0, FACTS_KEPT);
  db.lessons = db.lessons.slice(0, LESSONS_KEPT);
  db.own = ownAll().slice(0, OWN_KEPT);
  if (count() !== had) stampChanges();
  writeDb();
  return true;
}
// Homebase and the team's app in the same browser can read each other's team without the gist
function shareHere() {
  let other;
  try {
    other = JSON.parse(localStorage.getItem(OTHER_APP));
  } catch (e) {
    /* storage is blocked */
  }
  if (!other || !other.notes) return false;
  // On a tie Homebase's copy wins, whichever app is asking
  const changed = takeIn(mergeData(db, giveIds(other), { team: true, tie: OWN_APP ? 'theirs' : 'mine' }));
  if (changed) syncSoon();
  return changed;
}
// The same on every device, whatever is open there, so they don't keep sending each other the same thing
function forGist(d) {
  const lists = {};
  for (const list in LISTS) {
    lists[list] = itemsOf(d, list).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (LISTS[list]) lists[LISTS[list]] = null;
  }
  return lists;
}
// The team's file belongs to its own app, so Homebase only changes the team's part of it
function teamForGist(theirs) {
  const out = { notes: {}, version: db.version, ...theirs, ...forGist(db), mods: { ...(theirs && theirs.mods) }, deleted: { ...(theirs && theirs.deleted) } };
  for (const k of TEAM_KEYS) {
    if (k in db) out[k] = db[k];
    if (db.mods && db.mods[k]) out.mods[k] = db.mods[k];
  }
  for (const [k, t] of Object.entries(db.deleted || {})) if (k.split(':')[0] in LISTS) out.deleted[k] = t;
  out.revs = { ...(theirs && theirs.revs) };
  for (const k of TEAM_KEYS) if (db.revs && db.revs[k]) out.revs[k] = db.revs[k];
  out.gone = { ...(theirs && theirs.gone) };
  for (const [k, g] of Object.entries(db.gone || {})) if (k.split(':')[0] in LISTS) out.gone[k] = g;
  return out;
}

async function gh(path, opts = {}) {
  const r = await fetch('https://api.github.com' + path, {
    ...opts,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + keys.gh,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {})
    }
  });
  if (r.status === 401) throw new Error('GitHub did not accept the token. Make a new one and paste it in Settings.');
  if (r.status === 404 && opts.gone) return null;
  if (r.status === 403 || r.status === 404)
    throw new Error("GitHub wouldn't let this app use your gists. Make sure the token has the gist box ticked.");
  if (!r.ok) throw new Error(`GitHub had a problem (${r.status}). It will try again later.`);
  return r.json();
}
const gistKey = file => (file === SYNC_FILE ? 'gistId' : 'teamGistId');
async function findGist(file) {
  if (keys[gistKey(file)]) return keys[gistKey(file)];
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`),
      hit = list.find(g => g.files && g.files[file]);
    if (hit) return (keys[gistKey(file)] = hit.id);
    if (list.length < 100) break;
  }
  return '';
}
async function readGist(id, file) {
  const g = await gh('/gists/' + id, { gone: true });
  if (!g) return undefined; // the whole gist was deleted
  const f = g.files[file];
  if (!f) return null;
  const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error("The synced copy on GitHub couldn't be read, so nothing was changed here or there. It will try again.");
  }
}
// As text to compare. The two apps save things in a different order, and that isn't a change
function inOrder(d) {
  const sorted = o => Object.fromEntries(Object.entries(o || {}).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  return JSON.stringify(sorted({ ...d, syncedAt: 0, notes: sorted(d.notes), workouts: [...(d.workouts || [])].sort((a, b) => (a.id < b.id ? -1 : 1)), mods: sorted(d.mods), deleted: sorted(d.deleted), revs: sorted(d.revs), gone: sorted(d.gone) }));
}
// Fetches a file, puts it together with what's here, and sends it back if that changed anything
async function syncFile(file) {
  const team = file !== SYNC_FILE;
  let id = await findGist(file);
  let theirs = id ? await readGist(id, file) : null;
  if (theirs === undefined) {
    // Look for another one, and make a new one if there isn't
    keys[gistKey(file)] = '';
    id = await findGist(file);
    theirs = (id && (await readGist(id, file))) || null;
  }
  // Anything changed since the last save, so it isn't taken for the old copy. The other window's changes too
  stampChanges(true);
  takeOtherWindow();
  let changed = false;
  if (theirs && theirs.notes) {
    const merged = team ? mergeData(db, giveIds(structuredClone(theirs)), { team, bases: db.bases }) : mergeData(db, upgrade(structuredClone(theirs)), { bases: db.bases, first: !keys.syncedAt });
    merged.weather = db.weather;
    merged.workoutDraft = db.workoutDraft;
    changed = takeIn(merged);
  }
  const out = team ? teamForGist(theirs) : { ...db, ...forGist(db), weather: null, workoutDraft: null, bases: undefined },
    files = { [file]: { content: JSON.stringify({ ...out, syncedAt: Date.now() }) } },
    // These are synced once this gets there. The team's own things go in its file, which is the last one sent
    mineToSend = id => (id.startsWith('rest:') && TEAM_KEYS.includes(id.slice(5)) ? team || OWN_APP : !team),
    sent = Object.fromEntries(Object.entries(db.bases || {}).filter(([id]) => mineToSend(id)));
  db.bases = Object.fromEntries(Object.entries(db.bases || {}).filter(([id]) => !mineToSend(id)));
  try {
    if (!id) {
      const g = await gh('/gists', {
        method: 'POST',
        body: JSON.stringify({ description: `${team ? 'The AI team' : APP_NAME} sync (private)`, public: false, files })
      });
      keys[gistKey(file)] = id = g.id;
    } else if (!theirs || inOrder(theirs) !== inOrder(out)) {
      await gh('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files }) });
    }
  } catch (e) {
    db.bases = { ...db.bases, ...sent };
    throw e;
  }
  if (Object.keys(sent).length) writeDb();
  return changed;
}
// Shows what came in, but never over something half typed or while somebody is working
function showSynced() {
  if (editing || document.querySelector('input:focus, textarea:focus')) return;
  if (OWN_APP) return teamSynced();
  const page = route().page,
    typed = [...document.querySelectorAll('#view textarea')].some(x => x.value);
  if (page === 'home') refreshHome();
  else if (page === 'office' || page === 'person' || page === 'team') {
    if (!meetingBusy && !(page === 'team' && isWorkingOn(db.job)) && !editingAgent && !typed) draw(true);
  } else if (!['settings', 'vote', 'helper', 'city'].includes(page)) draw(true);
}

const syncSoon = () => {
  if (!keys.gh) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncNow(), 4000);
};
async function syncNow(loud) {
  if (!keys.gh) return;
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = (async () => {
    try {
      const had = clashing().length;
      let changed = await syncFile(SYNC_FILE);
      if (!OWN_APP && (await syncFile(TEAM_FILE))) changed = true;
      keys.syncedAt = Date.now();
      keys.syncError = '';
      saveKeys();
      if (changed) showSynced();
      if (loud) say(changed ? 'Synced. Changes from your other devices are in.' : 'Synced. Everything is up to date.');
      if (clashing().length > had) sayClash();
      else tellMerged();
    } catch (e) {
      keys.syncError = e instanceof TypeError ? 'Could not reach GitHub. It will try again when you are online.' : e.message;
      saveKeys();
      if (loud) say(keys.syncError);
    }
  })();
  await syncing;
  syncing = null;
  if (syncAgain) {
    syncAgain = false;
    syncNow();
  }
}
// Checks for changes when you open the app, come back to it, and every two minutes
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const other = takeOtherWindow();
  if (shareHere() || other) showSynced();
  tellMerged();
  syncNow();
});
// The other app, open in another tab, saved something
addEventListener('storage', e => {
  if (e.key === OTHER_APP && e.newValue && shareHere()) showSynced();
  // Another window of this one. It has my changes already, or gets them when I next save
  if (e.key === KEY && e.newValue && e.newValue !== lastSaved) {
    const draft = JSON.stringify(db.workoutDraft);
    let theirs;
    try {
      theirs = JSON.parse(e.newValue).workoutDraft || null; // only one workout at a time
    } catch (err) {
      return;
    }
    const other = takeOtherWindow();
    db.workoutDraft = theirs;
    if (other || draft !== JSON.stringify(theirs)) showSynced();
  }
});
setInterval(() => document.visibilityState === 'visible' && syncNow(), 120000);

function syncSettings() {
  const token = h('input', { type: 'password', autocomplete: 'off', value: keys.gh || '', placeholder: 'Paste your GitHub token' });
  const when = keys.syncedAt
    ? `Last synced ${new Date(keys.syncedAt).toLocaleString('en-IE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.`
    : '';
  const store = async e => {
    e.preventDefault();
    const t = token.value.trim();
    if (t === keys.gh) return syncNow(true);
    keys = { ...keys, gh: t, gistId: '', teamGistId: '', syncedAt: 0, syncError: '' };
    saveKeys();
    if (!t) return say('Sync is off on this device. Your data here is untouched.');
    say('Connecting to GitHub…');
    await syncNow(true);
    draw(true);
  };
  return h(
    'form',
    { onsubmit: store },
    h('h2', null, 'Sync between devices'),
    soft(
      'Keeps your iPad, PC and laptop the same, through a private gist on your GitHub. Your API keys and this token are never synced. Paste the same token on each device.'
    ),
    h('div', { className: 'form one' }, h('label', null, 'GitHub token', token)),
    ...clashing().map(t => clashBox(t)),
    keys.gh ? soft(keys.syncError ? `Problem: ${keys.syncError}` : when || 'Connected.') : null,
    h(
      'details',
      { className: 'steps' },
      h('summary', null, 'How to make the token'),
      h(
        'ol',
        null,
        h('li', null, 'Open ', h('a', { href: 'https://github.com/settings/tokens/new?scopes=gist&description=Homebase%20sync', target: '_blank', rel: 'noopener' }, 'github.com/settings/tokens/new'), ' and sign in.'),
        h('li', null, 'Note: Homebase sync. Expiration: No expiration, or a year.'),
        h('li', null, 'Tick only the gist box. Nothing else.'),
        h('li', null, 'Tap Generate token, copy it, and paste it here. GitHub only shows it once.')
      ),
      soft("It's a classic token, because the newer fine-grained ones can't use gists. With only gist ticked, it can't touch your code.")
    ),
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid' }, keys.gh ? 'Save and sync now' : 'Connect'),
      keys.gh
        ? h(
            'button',
            {
              type: 'button',
              className: 'quiet',
              onclick: () => {
                keys = { ...keys, gh: '', gistId: '', teamGistId: '', syncedAt: 0, syncError: '' };
                saveKeys();
                draw(true);
                say('Sync is off on this device. Your data here is untouched.');
              }
            },
            'Turn off sync here'
          )
        : null
    )
  );
}

syncSnap = snapOf(db);
shareHere();
if (keys.gh) setTimeout(() => syncNow(), 1500);
else setTimeout(tellMerged, 1500);
