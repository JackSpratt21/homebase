// Sync between devices through a private GitHub Gist.
// Each note, weigh-in and workout remembers when it last changed, and the newest wins.
// Deletions are remembered too, so a deleted note doesn't come back from another device.
// API keys and the GitHub token are kept apart (homebase-keys) and are never synced.
'use strict';

const SYNC_FILE = OWN_APP ? 'homebase-team-sync.json' : 'homebase-sync.json';
const LOCAL_ONLY = ['weather', 'workoutDraft', 'mods', 'deleted', 'notes', 'weights', 'workouts', 'syncedAt'];
let syncSnap = null,
  syncTimer = null,
  syncing = null,
  syncAgain = false;

const noMod = x => JSON.stringify({ ...x, mod: 0 });
const shared = d => Object.keys(d).filter(k => !LOCAL_ONLY.includes(k));
function snapOf(d) {
  return {
    notes: Object.fromEntries(Object.entries(d.notes || {}).map(([t, n]) => [t, noMod(n)])),
    weights: Object.fromEntries((d.weights || []).map(w => [w.day, noMod(w)])),
    workouts: Object.fromEntries((d.workouts || []).map(w => [w.id, noMod(w)])),
    rest: Object.fromEntries(shared(d).map(k => [k, JSON.stringify(d[k])]))
  };
}
// Called by save(): stamps whatever changed since the last save
function stampChanges() {
  if (!syncSnap) return (syncSnap = snapOf(db));
  const now = Date.now(),
    old = syncSnap;
  db.mods = db.mods || {};
  db.deleted = db.deleted || {};
  const each = (kind, pairs) => {
    const seen = new Set();
    for (const [k, x] of pairs) {
      seen.add(k);
      if (old[kind][k] !== noMod(x)) x.mod = now;
      delete db.deleted[`${kind}:${k}`];
    }
    for (const k in old[kind]) if (!seen.has(k)) db.deleted[`${kind}:${k}`] = now;
  };
  each('notes', Object.entries(db.notes));
  each('weights', (db.weights || []).map(w => [w.day, w]));
  each('workouts', (db.workouts || []).map(w => [w.id, w]));
  for (const k of shared(db)) if (old.rest[k] !== JSON.stringify(db[k])) db.mods[k] = now;
  syncSnap = snapOf(db);
  syncSoon();
}

// Puts two copies together. On a tie the gist's copy wins, so devices end up the same.
function mergeData(mine, theirs) {
  const out = { ...mine },
    deleted = { ...(theirs.deleted || {}) };
  for (const [k, t] of Object.entries(mine.deleted || {})) deleted[k] = Math.max(t, deleted[k] || 0);
  const pick = (a, b) => (!a ? b : !b ? a : (a.mod || 0) > (b.mod || 0) ? a : b),
    alive = (kind, k, x) => !deleted[`${kind}:${k}`] || (x && (x.mod || 0) > deleted[`${kind}:${k}`]);
  const join = (kind, a, b) => {
    const all = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = pick(a[k], b[k]);
      if (alive(kind, k, x)) all[k] = x;
    }
    return all;
  };
  out.notes = join('notes', mine.notes || {}, theirs.notes || {});
  const byDay = l => Object.fromEntries((l || []).map(w => [w.day, w])),
    byId = l => Object.fromEntries((l || []).map(w => [w.id, w]));
  out.weights = Object.values(join('weights', byDay(mine.weights), byDay(theirs.weights))).sort((a, b) =>
    a.day.localeCompare(b.day)
  );
  out.workouts = Object.values(join('workouts', byId(mine.workouts), byId(theirs.workouts)));
  out.mods = { ...(mine.mods || {}) };
  for (const k of new Set([...shared(mine), ...shared(theirs)])) {
    const a = (mine.mods || {})[k] || 0,
      b = (theirs.mods || {})[k] || 0;
    if (k in theirs && (b >= a || !(k in mine))) {
      out[k] = theirs[k];
      out.mods[k] = b;
    }
  }
  out.deleted = deleted;
  out.version = Math.max(mine.version || 0, theirs.version || 0);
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
  if (r.status === 403 || r.status === 404)
    throw new Error("GitHub wouldn't let this app use your gists. Make sure the token has the gist box ticked.");
  if (!r.ok) throw new Error(`GitHub had a problem (${r.status}). It will try again later.`);
  return r.json();
}
async function findGist() {
  if (keys.gistId) return keys.gistId;
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`),
      hit = list.find(g => g.files && g.files[SYNC_FILE]);
    if (hit) return (keys.gistId = hit.id);
    if (list.length < 100) break;
  }
  return '';
}
async function readGist(id) {
  const g = await gh('/gists/' + id),
    f = g.files[SYNC_FILE];
  if (!f) return null;
  const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  return JSON.parse(text);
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
      let id = await findGist(),
        theirs = id ? await readGist(id) : null;
      const before = JSON.stringify(db);
      const merged = theirs && theirs.notes ? mergeData(db, upgrade(theirs)) : db;
      merged.weather = db.weather;
      merged.workoutDraft = db.workoutDraft;
      const changed = JSON.stringify(merged) !== before;
      if (changed) {
        try {
          localStorage.setItem(KEY + '-before-sync', before); // a way back, just in case
        } catch (e) {
          /* no room for a spare copy */
        }
        db = merged;
        syncSnap = snapOf(db);
        localStorage.setItem(KEY, JSON.stringify(db));
      }
      const out = { ...db, weather: null, workoutDraft: null, syncedAt: Date.now() },
        body = JSON.stringify(out);
      const theirsText = theirs ? JSON.stringify({ ...theirs, syncedAt: 0 }) : '';
      if (!id) {
        const g = await gh('/gists', {
          method: 'POST',
          body: JSON.stringify({ description: `${APP_NAME} sync (private)`, public: false, files: { [SYNC_FILE]: { content: body } } })
        });
        keys.gistId = id = g.id;
      } else if (theirsText !== JSON.stringify({ ...out, syncedAt: 0 })) {
        await gh('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { [SYNC_FILE]: { content: body } } }) });
      }
      keys.syncedAt = Date.now();
      keys.syncError = '';
      saveKeys();
      if (changed && !editing && !document.querySelector('input:focus, textarea:focus')) {
        if (OWN_APP) teamSynced();
        else if (route().page === 'home') refreshHome();
        else if (!['settings', 'office', 'vote', 'team', 'helper', 'city'].includes(route().page)) draw(true);
      }
      if (loud) say(changed ? 'Synced. Changes from your other devices are in.' : 'Synced. Everything is up to date.');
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
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncNow());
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
    keys = { ...keys, gh: t, gistId: '', syncedAt: 0, syncError: '' };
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
                keys = { ...keys, gh: '', gistId: '', syncedAt: 0, syncError: '' };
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
if (keys.gh) setTimeout(() => syncNow(), 1500);
