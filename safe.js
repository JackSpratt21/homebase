// Keeping what's saved safe: backups, a copy kept by itself every day, what happens when the device is full,
// saved data that won't open, and words that were half typed when Homebase closed.
'use strict';

const COPIES_KEPT = 7; // days
const LAST_BACKUP = KEY + '-last-backup';
const USUAL_ROOM = 5 * 1024 * 1024; // letters most browsers give localStorage

/* ----- A second place to save, with far more room ----- */
const safeShelf = (mode, work) =>
  new Promise((done, fail) => {
    const open = indexedDB.open(KEY + '-safe', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('copies');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const t = open.result.transaction('copies', mode),
        ask = work(t.objectStore('copies'));
      t.oncomplete = () => {
        open.result.close();
        done(ask.result);
      };
      t.onerror = t.onabort = () => {
        open.result.close();
        fail(t.error);
      };
    };
  });
// A copy is { at, why, text }. The daily ones are named by their day
const keepCopy = (name, why, text) => safeShelf('readwrite', s => s.put({ at: Date.now(), why, text }, name));
async function copiesKept() {
  const names = await safeShelf('readonly', s => s.getAllKeys()),
    all = [];
  for (const name of names) if (name !== 'spare') all.push({ name, ...(await safeShelf('readonly', s => s.get(name))) });
  return all.sort((a, b) => b.at - a.at);
}
async function dailyCopy() {
  if (brokenSave || !lastSaved) return;
  const today = 'day ' + dayKey(),
    names = await safeShelf('readonly', s => s.getAllKeys());
  if (names.includes(today)) return;
  await keepCopy(today, 'Kept by itself', JSON.stringify(db));
  for (const old of names.filter(n => n.startsWith('day ')).sort().reverse().slice(COPIES_KEPT - 1)) await safeShelf('readwrite', s => s.delete(old));
}

/* ----- When this device is full ----- */
let spareUsed = false; // the newest save is on the shelf, because there was no room in the usual place
let spareNext = null;
let spareBusy = false;
let spareTold = false;
let shelfRead = false; // nothing on the shelf is cleared until it's been looked at
async function keepSpare(text) {
  spareUsed = true;
  spareNext = text;
  if (spareBusy) return;
  spareBusy = true;
  try {
    while (spareNext !== null) {
      const now = spareNext;
      spareNext = null;
      await keepCopy('spare', 'No room', now);
    }
    if (!spareUsed) await safeShelf('readwrite', s => s.delete('spare')); // room was found while that was saving
    else if (!spareTold) {
      spareTold = true;
      say('The usual place to save is full, so your work is being kept in a bigger one on this device. Nothing is lost. Clearing out big files or projects would make room.');
    }
  } catch (e) {
    say('Could not save that. This browser is blocking storage or it is full, so save a backup in Settings now.');
  }
  spareBusy = false;
}
// The usual save worked, so the one on the shelf is out of date
function spareDone() {
  if (!spareUsed || !shelfRead) return;
  spareUsed = false;
  spareNext = null;
  if (!spareBusy) safeShelf('readwrite', s => s.delete('spare')).catch(() => {});
}

/* ----- When Homebase opens ----- */
async function openSafe() {
  // Copies from before a restore or a sync used to take up half the room there is
  for (const [old, why] of [['before-restore', 'Before a backup was restored'], ['before-sync', 'Before a sync']])
    try {
      const text = localStorage.getItem(`${KEY}-${old}`);
      if (!text) continue;
      await keepCopy(old, why, text);
      localStorage.removeItem(`${KEY}-${old}`);
    } catch (e) {
      /* it stays where it was */
    }
  if (brokenSave) await rescue();
  try {
    const spare = await safeShelf('readonly', s => s.get('spare'));
    if (spare) {
      const theirs = JSON.parse(spare.text),
        { workoutDraft, bases } = theirs;
      stampChanges(true);
      const merged = mergeData(db, upgrade(theirs));
      merged.workoutDraft = workoutDraft;
      merged.bases = { ...db.bases, ...bases };
      merged.job = merged.job || pullOpen(merged, 'jobs', theirs.job);
      merged.meeting = merged.meeting || pullOpen(merged, 'meetings', theirs.meeting);
      spareUsed = true; // so it's saved again, here or there
      shelfRead = true;
      takeIn(merged);
      writeDb();
      if (!document.querySelector('#view textarea')) draw(true);
    }
  } catch (e) {
    /* a private window has no shelf */
  }
  shelfRead = true;
  await dailyCopy().catch(() => {});
}
// The project or meeting that was open goes back to being the open one
function pullOpen(d, list, was) {
  const x = was && d[list].find(y => y.id === was.id);
  if (x) d[list] = d[list].filter(y => y !== x);
  return x || null;
}
// What was saved wouldn't open. It's put away as it is, and the newest good copy takes its place
async function rescue() {
  const text = brokenSave;
  try {
    await keepCopy('broken ' + Date.now().toString(36), "Wouldn't open", text);
  } catch (e) {
    try {
      localStorage.setItem(`${KEY}-broken`, text);
    } catch (err) {
      return say("What's saved here won't open, and there's no room to put it away. Nothing has been changed. Don't write anything new until it's fixed.");
    }
  }
  let from = '';
  try {
    for (const c of (await copiesKept()).filter(x => !x.name.startsWith('broken'))) {
      try {
        const d = JSON.parse(c.text);
        if (checkBackup(d)) continue;
        stampChanges(true);
        const merged = mergeData(db, upgrade(d));
        merged.workoutDraft = d.workoutDraft || null;
        putInPlace(merged);
        from = copyDay(c);
        break;
      } catch (e) {
        /* try the one before it */
      }
    }
  } catch (e) {
    /* no copies to look in */
  }
  brokenSave = '';
  save();
  draw();
  const next = from ? `This is the copy from ${from}.` : keys.gh ? 'Your notes should come back when it syncs.' : 'If you have a backup, restore it in Settings.';
  setTimeout(() => say(`What was saved here wouldn't open, so it was put away in Settings, under Sync and backup. ${next}`), 500);
}

/* ----- Backups ----- */
const copyDay = c => new Date(c.at).toLocaleString('en-IE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const backupDate = k => `${shortDate(k)} ${k.slice(0, 4)}`;
const whatsIn = d =>
  [
    plural(Object.keys(d.notes).length, 'note'),
    ...(OWN_APP ? [] : [plural((d.weights || []).length, 'weigh-in'), d.workouts === undefined ? 'no workout log' : plural(d.workouts.length, 'workout')]),
    plural((d.jobs || []).length + (d.job ? 1 : 0), 'team project'),
    plural((d.meetings || []).length + (d.meeting ? 1 : 0), 'meeting')
  ].join(', ');
// Big team files and the older pages the team made are kept apart from everything else, so they're put in too
function wholeCopy() {
  const texts = {},
    pages = {};
  for (const f of teamFiles()) if (f.big && bigTexts.has(f.id)) texts[f.id] = bigTexts.get(f.id);
  for (const p of ownAll()) if (!p.html && ownPages.get(p.id)) pages[p.id] = ownPages.get(p.id);
  return { ...db, bases: undefined, app: KEY, exported: dayKey(), texts, pages };
}
async function backup() {
  const file = new File([JSON.stringify(wholeCopy(), null, 1)], `${KEY}-${dayKey()}.json`, { type: 'application/json' });
  const done = () => {
    try {
      localStorage.setItem(LAST_BACKUP, dayKey());
    } catch (e) {
      /* only means the date isn't shown */
    }
    if (route().page === 'settings') draw(true);
    say(`Backup made, with ${whatsIn(db)}. Check a backup will tell you if the file is all there.`);
  };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return done();
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  sendDown(file);
  done();
}
function sendDown(file) {
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Checks a backup is really this app's, and in one piece, before anything is replaced
function checkBackup(d) {
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(d) || !obj(d.notes) || !obj(d.settings)) return `That file is not a ${OWN_APP ? 'backup from this app' : 'Homebase backup'}.`;
  if (d.app && d.app !== KEY) return `That backup is from ${OWN_APP ? 'Homebase' : "the AI team's own app"}, so it can't go in here.`;
  if (d.version > freshData().version) return 'That backup is from a newer version. Close Homebase, open it again and retry.';
  for (const [t, n] of Object.entries(d.notes))
    if (!obj(n) || typeof n.text !== 'string' || typeof n.folder !== 'string') return `The note "${short(t, 40)}" in that backup is broken.`;
  if (d.weights !== undefined && (!Array.isArray(d.weights) || d.weights.some(w => !obj(w) || typeof w.day !== 'string' || !(+w.kg > 0))))
    return 'The weigh-ins in that backup are broken.';
  if (
    d.workouts !== undefined &&
    (!Array.isArray(d.workouts) ||
      d.workouts.some(w => !obj(w) || typeof w.day !== 'string' || !Array.isArray(w.sets) || w.sets.some(s => !obj(s) || typeof s.ex !== 'string' || !(+s.reps > 0))))
  )
    return 'The workouts in that backup are broken.';
  for (const list of [...Object.keys(LISTS), 'agents', 'helpers'])
    if (d[list] !== undefined && (!Array.isArray(d[list]) || d[list].some(x => !obj(x)))) return `The ${list} in that backup are broken.`;
  if ([d.job, ...(d.jobs || [])].some(j => j && !Array.isArray(j.steps))) return 'A team project in that backup is broken.';
  if ([d.meeting, ...(d.meetings || [])].some(m => m && !Array.isArray(m.turns))) return 'A meeting in that backup is broken.';
  return '';
}
async function openBackup(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return null;
  let d;
  try {
    d = JSON.parse(await f.text());
  } catch (err) {
    say('That file is not a backup, or part of it is missing. Nothing was changed.');
    return null;
  }
  const wrong = checkBackup(d);
  if (wrong) say(wrong + ' Nothing was changed.');
  return wrong ? null : d;
}
// Opens a backup and says what's in it, without putting any of it in
async function tryBackup(e) {
  const d = await openBackup(e);
  if (!d) return;
  const has = Object.keys(d.notes),
    missing = Object.keys(db.notes).filter(t => !has.includes(t)),
    changed = has.filter(t => db.notes[t] && db.notes[t].text !== d.notes[t].text);
  let opens = true;
  try {
    upgrade(structuredClone(d));
  } catch (err) {
    opens = false;
  }
  if (!opens) return say("That backup is all there, but it won't open. Make a new one.");
  say(
    `That backup is fine${d.exported ? `. It's from ${backupDate(d.exported)}` : ''} and has ${whatsIn(d)}. ` +
      (missing.length || changed.length
        ? `Since then, ${plural(missing.length, 'note')} here ${missing.length === 1 ? 'is' : 'are'} new and ${changed.length} changed.`
        : 'Every note here is in it.') +
      ' Nothing was changed.'
  );
}
async function restore(e) {
  const d = await openBackup(e);
  if (d) await putCopyBack(d, d.exported ? `This backup from ${backupDate(d.exported)}` : 'This backup');
}
// Replaces everything here with a backup or one of the daily copies
async function putCopyBack(d, name) {
  if (meetingBusy || runs.size) return say('The team is still working. Stop them first, then try again.');
  const what = whatsIn(d),
    older = d.workouts === undefined && (db.workouts || []).length;
  if (
    !confirm(
      `${name} has ${what}. Replace everything on this device with it?` +
        (keys.gh ? ' Sync is on, so your other devices will change too.' : '') +
        (older ? ` It was made before workouts were added, so your ${plural(db.workouts.length, 'workout')} here will be kept.` : '')
    )
  )
    return;
  let next;
  const { texts, pages, exported, app, ...rest } = d;
  try {
    next = upgrade(structuredClone(rest));
  } catch (err) {
    return say("That one wouldn't open. Nothing was changed.");
  }
  try {
    await keepCopy('before-restore', 'Before a backup was restored', JSON.stringify(db)); // a way back
  } catch (err) {
    if (!confirm("There's no room to keep a copy of what's here now, so this can't be undone. Carry on?")) return;
  }
  // A backup from before workouts existed has none, so keep the ones already on this device
  if (older) next.workouts = db.workouts;
  next.bases = db.bases || {};
  // What this device had seen still counts, so the backup wins over what's synced
  next.gone = { ...next.gone, ...db.gone };
  next.revs = { ...next.revs };
  for (const k in db.revs || {}) next.revs[k] = seenBoth(next.revs[k], db.revs[k]);
  db = next;
  before = null;
  save();
  for (const [id, text] of Object.entries(texts || {})) {
    bigTexts.set(id, text);
    await bigShelf('readwrite', s => s.put(text, id)).catch(() => {});
  }
  for (const [id, html] of Object.entries(pages || {})) {
    ownPages.set(id, html);
    await ownShelf('readwrite', s => s.put(html, id)).catch(() => {});
  }
  go(OWN_APP ? 'office' : 'home');
  say(`Put back: ${what}. What was here before is in Settings, under ${OWN_APP ? 'Backup' : 'Sync and backup'}, if you want it.`);
}
function backupSettings() {
  let last = '',
    used = 0;
  try {
    last = localStorage.getItem(LAST_BACKUP) || '';
    for (let i = 0; i < localStorage.length; i++) used += localStorage.key(i).length + localStorage.getItem(localStorage.key(i)).length;
  } catch (e) {
    /* storage is blocked */
  }
  const picker = onchange => h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange }),
    check = picker(tryBackup),
    put = picker(restore),
    list = h('div', { className: 'copies' }),
    full = Math.min(100, Math.round((used / USUAL_ROOM) * 100));
  copiesKept()
    .then(all => {
      if (!all.length) list.append(soft('The first one is made the next time this opens.'));
      for (const c of all) {
        let d = null;
        try {
          d = c.name.startsWith('broken') ? null : JSON.parse(c.text);
        } catch (e) {
          /* shown as one that won't open */
        }
        list.append(
          h(
            'div',
            { className: 'copy-row' },
            h('div', null, h('b', null, copyDay(c)), soft(`${c.why}. ${d && d.notes ? whatsIn(d) : 'Save it as a file, so somebody can look at it'}.`)),
            d && d.notes
              ? h(
                  'button',
                  {
                    className: 'quiet',
                    onclick: () => {
                      const wrong = checkBackup(d);
                      wrong ? say(wrong) : putCopyBack(d, `The copy from ${copyDay(c)}`);
                    }
                  },
                  'Put it back'
                )
              : h('button', { className: 'quiet', onclick: () => sendDown(new File([c.text], `${KEY}-wont-open.json`, { type: 'application/json' })) }, 'Save the file')
          )
        );
      }
    })
    .catch(() => list.append(soft("This browser won't keep them, maybe because it's a private window.")));
  return h(
    'div',
    null,
    h('h2', null, 'Backup'),
    soft(
      `${last ? `Your last backup from this device was ${last === dayKey() ? 'today' : `on ${backupDate(last)}`}.` : 'No backup from this device yet.'} A backup is a file you keep somewhere else, like Files or Drive. Your keys are never in it.`
    ),
    h(
      'div',
      { className: 'row' },
      h('button', { type: 'button', className: 'solid', onclick: backup }, 'Save a backup'),
      h('button', { type: 'button', className: 'quiet', onclick: () => check.click() }, 'Check a backup'),
      h('button', { type: 'button', className: 'quiet', onclick: () => put.click() }, 'Restore a backup'),
      check,
      put
    ),
    h('h2', null, 'Copies kept on this device'),
    soft(`One a day by itself, for the last ${COPIES_KEPT} days, and one before anything is replaced. If the app is deleted, these go with it.`),
    list,
    soft(spareUsed ? 'The usual place to save is full, so your work is being kept in a bigger one.' : `${full}% of the usual room to save is used.${full > 80 ? ' Clearing out big files or old projects would help.' : ''}`)
  );
}

/* ----- The same note changed on two devices ----- */
const clashing = () => Object.keys(db.notes).filter(t => (db.notes[t].clash || []).length);
function sayClash() {
  const all = clashing();
  say(`"${all[all.length - 1]}" was changed on two devices at once. Both versions are kept.`);
  $('offer').append(
    h('button', { className: 'solid', onclick: () => go('settings', OWN_APP ? '' : 'Sync and backup') }, 'Pick one')
  );
}
// Shows the other version of a note, and lets me pick
function clashBox(title) {
  const note = db.notes[title],
    c = note.clash[0],
    here = note.text.split('\n'),
    lines = c.text.split('\n').filter(l => l.trim() && !here.includes(l)),
    gone = here.filter(l => l.trim() && !c.text.split('\n').includes(l)).length;
  const settle = (text, answer) => () => {
    remember();
    note.text = text;
    note.clash = note.clash.slice(1);
    if (!note.clash.length) delete note.clash;
    save();
    draw(true);
    say(answer);
  };
  return h(
    'div',
    { className: 'clash' },
    h('b', null, `${title} was changed on two devices at once`),
    soft('This is the newest version. The other one is kept until you pick.'),
    lines.length ? soft('Only in the other version:') : null,
    lines.length ? h('pre', null, lines.join('\n')) : null,
    gone ? soft(`It doesn't have ${plural(gone, 'line')} that ${gone === 1 ? 'is' : 'are'} in this one.`) : null,
    h(
      'div',
      { className: 'row' },
      h('button', { type: 'button', className: 'solid', onclick: settle(note.text, 'Kept this version.') }, 'Keep this one'),
      h('button', { type: 'button', className: 'quiet', onclick: settle(c.text, 'Using the other version now.') }, 'Use the other one'),
      lines.length
        ? h('button', { type: 'button', className: 'quiet', onclick: settle(`${note.text.trimEnd()}\n\n## From the other device\n${lines.join('\n')}`, 'Added the other lines at the end.') }, 'Keep both')
        : null
    )
  );
}

/* ----- Half typed when it closed ----- */
// What's in the boxes on the page right now. Once something is sent its box is gone, so it goes from here too.
// Notes aren't in it, because they're saved as they're typed
const TYPING = KEY + '-typing';
const typedIn = new Set();
let typingKept = '';
let typingWas = [];
try {
  typingWas = JSON.parse(localStorage.getItem(TYPING)) || [];
} catch (e) {
  /* nothing was */
}
const boxName = el => el.getAttribute('aria-label') || el.placeholder || '';
const keepable = el => el.matches && el.matches('#view textarea:not(.title)') && boxName(el) && boxName(el) !== 'Note text';
function keepTyping() {
  for (const el of typedIn) if (!el.isConnected) typedIn.delete(el);
  const now = [...typedIn].filter(el => el.value.trim()).map(el => ({ at: location.hash, name: boxName(el), text: el.value })),
    text = now.length ? JSON.stringify(now) : '';
  if (text === typingKept) return;
  typingKept = text;
  try {
    if (text) localStorage.setItem(TYPING, text);
    else localStorage.removeItem(TYPING);
  } catch (e) {
    /* full, and there's nowhere quick enough to put it */
  }
}
addEventListener('input', e => {
  if (!e.isTrusted || !keepable(e.target)) return;
  typedIn.add(e.target);
  keepTyping();
}, true);
setInterval(() => (typedIn.size || typingKept) && keepTyping(), 1000);
function offerTyping() {
  const was = typingWas[0];
  if (!was || typeof was.text !== 'string') return;
  const drop = () => {
    typingWas = [];
    if (!typingKept) localStorage.removeItem(TYPING);
    say('');
  };
  say(`You were writing this when it closed: "${short(was.text.replace(/\s+/g, ' ').trim(), 90)}"`);
  $('offer').append(
    h(
      'button',
      {
        className: 'solid',
        onclick: () => {
          const all = typingWas;
          drop();
          if (location.hash !== was.at) history.pushState(null, '', was.at || '#');
          draw();
          const left = all.filter(x => {
            const box = [...document.querySelectorAll('#view textarea')].find(el => boxName(el) === x.name);
            if (!box) return true;
            box.value = x.text;
            typedIn.add(box);
            box.dispatchEvent(new Event('input', { bubbles: true }));
            box.scrollIntoView({ block: 'center' });
          });
          keepTyping();
          // The box it was in is gone, like when that turn was finished on another device
          if (left.length) say(copyNow(left.map(x => x.text).join('\n\n')) ? "That box isn't there any more, so it's copied. Paste it wherever you want it." : left[0].text);
        }
      },
      'Put it back'
    ),
    h('button', { className: 'quiet', onclick: drop }, 'Bin it')
  );
}

/* ----- Closing ----- */
const closing = () => {
  keepTyping();
  save();
};
addEventListener('pagehide', closing);
document.addEventListener('visibilitychange', () => document.hidden && closing());
addEventListener('load', async () => {
  // Asks the browser not to clear this out when it's short of room. Firefox would put a question on the screen
  if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});
  await openSafe();
  if (!brokenSave) setTimeout(offerTyping, 800);
});
setInterval(() => dailyCopy().catch(() => {}), 3600000); // the iPad can be open for days
