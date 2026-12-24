// Logging gym sets by voice, or by typing the same words: "bench press 80 kilos for 8".
// They go into the same unsaved workout as the boxes on the Gym page, so you can mix both.
'use strict';

// What people say, and the name the logger uses
const LIFT_NICKNAMES = {
  'Bench press': 'bench|flat bench|flat bench press|barbell bench press',
  'Incline dumbbell press': 'incline|incline press|incline dumbbell|incline dumbbell bench press',
  'Chest fly': 'pec fly',
  'Barbell row': 'bent over row|bent over barbell row',
  'Lat pulldown': 'pulldown',
  'Seated cable row': 'cable row|seated row',
  'Overhead press': 'ohp|military press',
  'Lateral raise': 'lat raise|side raise|side lateral raise',
  'Rear delt fly': 'rear delt|reverse fly',
  'Tricep pushdown': 'pushdown|triceps pushdown|cable pushdown',
  'Romanian deadlift': 'rdl',
  'Leg curl': 'hamstring curl'
};
// Not on the Gym page's lists, but known, so typing one is enough to log it
const MORE_LIFTS = ['Deadlift', 'Dip', 'Chin-up', 'Push-up', 'Sit-up', 'Shoulder press', 'Hip thrust', 'Face pull', 'Shrug', 'Plank'];
const NO_WEIGHTS = ['Pull-up', 'Chin-up', 'Dip', 'Push-up', 'Sit-up'];
// Could be a few exercises, so it looks at which one you do, or asks
const VAGUE_LIFTS = ['curl', 'row', 'raise', 'fly', 'press', 'extension'];
const SET_LIMIT = 20; // in one go
const STALE_WORKOUT = 6 * 3600000; // sets added this much later belong to another workout

// "Pull ups", "pull-up" and "pullup" are the same thing
const liftKey = s =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map(w => (w === 'flies' || w === 'flyes' || w === 'flye' ? 'fly' : w === 'ups' ? 'up' : w.length > 3 ? w.replace(/([^s])s$/, '$1') : w))
    .join('');

// Newest first, so the way you name it wins over the list
const usedLifts = () => [
  ...new Set([...workouts().flatMap(w => w.sets), ...(db.workoutDraft?.sets || [])].reverse().map(s => s.ex))
];
// Gives { name }, { which: [names] } if it could be a few, or { name, isNew }
function findLift(said) {
  const key = liftKey(said),
    used = usedLifts(),
    all = [...new Set([...used, ...Object.values(LIFTS).flat(), ...MORE_LIFTS])],
    same = all.find(n => liftKey(n) === key);
  if (same) return { name: same };
  const nick = Object.keys(LIFT_NICKNAMES).find(n => LIFT_NICKNAMES[n].split('|').some(x => liftKey(x) === key));
  if (nick) return { name: nick };
  if (VAGUE_LIFTS.includes(key)) {
    const fits = list => list.filter(n => liftKey(n).endsWith(key)),
      now = fits([...new Set((db.workoutDraft?.sets || []).map(s => s.ex))]),
      mine = fits(used);
    if (now.length === 1) return { name: now[0] };
    if (mine.length === 1) return { name: mine[0] };
    return { which: (mine.length ? mine : fits(all)).slice(0, 4) };
  }
  return { name: firstUpper(said.trim()), isNew: true };
}

/* ----- Reading what was said ----- */
const SMALL_NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const NUMBER_WORD = Object.keys(SMALL_NUMBERS).join('|');
const FILLER = /^(?:log|add|set|sets|reps?|i|i've|we|did|just|done|do|finished|on|at|of|the|my|for|with|a|an|another|some|please|each|and|was|it|x|kg|lb|,|:)$/;
const toKg = (n, unit) => oneDp(+n * (unit === 'lb' ? 0.45359237 : 1));

// "3 sets of 8 at 80 on bench" becomes { name: 'bench', sets: [three of { kg: 80, reps: 8 }] }.
// kg or reps is null if it wasn't said. Gives back null if there are no sets in it.
function readSets(text) {
  let s = ` ${text.toLowerCase()} `
    .replace(/body ?weight/g, ' 0 kg ')
    .replace(/(\d) and a half/g, '$1.5')
    .replace(/(\d)\s*(?:kilograms?|kilos?|kgs?)\b/g, '$1 kg ')
    .replace(/(\d)\s*(?:pounds?|lbs?)\b/g, '$1 lb ')
    .replace(/(\d)\s*(?:×|\*|times|by)\s*(?=\d)/g, '$1 x ')
    .replace(/@/g, ' at ')
    .replace(new RegExp(`\\b(${NUMBER_WORD})(?= (?:sets?|reps?|x|for)\\b)`, 'g'), w => SMALL_NUMBERS[w])
    .replace(new RegExp(`\\b(for|of|x) (${NUMBER_WORD})\\b`, 'g'), (_, a, w) => `${a} ${SMALL_NUMBERS[w]}`)
    .replace(/\s+/g, ' ');
  // Finds something, and cuts it out so only the name is left at the end
  const cut = re => {
    const m = s.match(re);
    if (m) s = s.slice(0, m.index) + ' | ' + s.slice(m.index + m[0].length);
    return m;
  };
  const N = '(\\d+(?:\\.\\d+)?)',
    sets = [];
  let count = 1,
    m;
  // 3 x 8 at 80, where the 3 is sets and not kilos
  if ((m = cut(new RegExp(`\\b(\\d+) ?x ?(\\d+)(?: reps?)? (?:(?:at|with) ${N}(?: (kg|lb))?|${N} (kg|lb))(?![\\d.])`)))) {
    count = +m[1];
    sets.push({ kg: toKg(m[3] || m[5], m[4] || m[6]), reps: +m[2] });
  } else {
    if ((m = cut(/\b(\d+) sets?\b(?: of)?/))) count = +m[1];
    // 8 reps at 80
    while ((m = cut(new RegExp(`\\b(\\d+)(?: reps?)? (?:at|with) ${N}(?: (kg|lb))?(?![\\d.])`))))
      sets.push({ kg: toKg(m[2], m[3]), reps: +m[1] });
    // 80 for 8, 8 and 6
    const more = '((?:(?: ?, ?and| ?,| and) \\d+(?![\\d.])(?! ?(?:x ?\\d|(?:kg|lb|for|sets?)\\b))(?: reps?)?)*)';
    if (!sets.length)
      while ((m = cut(new RegExp(`(?:^|[^\\d.])${N}(?: (kg|lb))? ?,? ?(?:x|for) ?(\\d+)(?![\\d.])(?: reps?)?${more}`)))) {
        const kg = toKg(m[1], m[2]);
        for (const r of [m[3], ...(m[4].match(/\d+/g) || [])]) sets.push({ kg, reps: +r });
      }
    if (!sets.length) {
      const w = cut(new RegExp(`${N} (kg|lb)\\b`)) || cut(new RegExp(`\\b(?:at|with) ${N}(?![\\d.])`)),
        r = cut(/\b(\d+) reps?\b/) || cut(/\b(?:x|for) ?(\d+)(?![\d.])/) || (count > 1 && cut(/\b(\d+)(?![\d.])/));
      if (!w && !r) return null;
      sets.push({ kg: w ? toKg(w[1], w[2]) : null, reps: r ? +r[1] : null });
    }
  }
  const name = s
    .split('|')
    .map(part => {
      const w = part.replace(/([,:])/g, ' $1 ').split(' ').filter(Boolean);
      while (w.length && FILLER.test(w[0])) w.shift();
      while (w.length && FILLER.test(w[w.length - 1])) w.pop();
      return w.join(' ');
    })
    .filter(Boolean)
    .join(' ');
  // Over the limit is kept as it is, so it can be refused instead of quietly cut short
  return { name, count, sets: count > 1 && count <= SET_LIMIT ? Array.from({ length: count }, () => sets.map(x => ({ ...x }))).flat() : sets };
}

/* ----- Saying it back ----- */
const spokenKg = kg => (+kg ? `${oneDp(+kg)} kilos` : 'body weight');
const listed = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
// 80 kilos for 8, 8 and 6, then 70 kilos for 10
function spokenSets(sets) {
  const runs = [];
  for (const s of sets) {
    const run = runs[runs.length - 1];
    if (run && +run.kg === +s.kg) run.reps.push(s.reps);
    else runs.push({ kg: s.kg, reps: [s.reps] });
  }
  return runs.map(r => `${spokenKg(r.kg)} for ${listed(r.reps)}`).join(', then ');
}

/* ----- The workout being logged ----- */
const CHANGING_OLD = 'You have an old workout open to change on the Gym page. Save or cancel that first.';
// Sets left over from another day are saved as their own workout, never mixed into a new one
function freshDraft() {
  const d = db.workoutDraft;
  let note = '';
  if (d && d.sets.length && d.at && Date.now() - d.at > STALE_WORKOUT) {
    const day = draftDay(d);
    keepWorkout(day, d.split);
    note = ` I saved the ${d.split.toLowerCase()} sets left over from ${day === dayKey() ? 'earlier' : longDate(day)} as their own workout.`;
  }
  if (!db.workoutDraft) db.workoutDraft = { split: SPLIT[db.gym.next], sets: [] };
  return note;
}
const splitOf = ex =>
  ([...workouts()].reverse().find(w => w.sets.some(s => s.ex === ex)) || {}).split ||
  Object.keys(LIFTS).find(k => LIFTS[k].includes(ex));

// Fills in the weight if it wasn't said, from this workout or because the exercise has none
function weightFor(ex) {
  const d = db.workoutDraft,
    going = d && !(d.at && Date.now() - d.at > STALE_WORKOUT) && [...d.sets].reverse().find(s => s.ex === ex);
  if (going) return +going.kg;
  const past = workouts().flatMap(w => w.sets).filter(s => s.ex === ex);
  return (past.length ? past.every(s => !+s.kg) : NO_WEIGHTS.includes(ex)) ? 0 : null;
}
const badSet = s =>
  !(s.kg >= 0 && s.kg <= 500)
    ? 'Weight should be between 0 and 500 kilos.'
    : !(Number.isInteger(s.reps) && s.reps >= 1 && s.reps <= 100)
      ? 'Reps should be from 1 to 100.'
      : '';

// Every exercise is checked before any is added, so half a sentence never gets saved
function logSets(groups) {
  const ready = [];
  for (const g of groups) {
    const lift = findLift(g.name);
    if (lift.which) return `Which one: ${lift.which.join(', or ')}? Nothing is logged yet.`;
    if (g.count > SET_LIMIT || g.sets.length > SET_LIMIT) return `That's more than ${SET_LIMIT} sets, so I didn't log it.`;
    const sets = g.sets.map(s => ({ ex: lift.name, kg: s.kg === null ? weightFor(lift.name) : s.kg, reps: s.reps }));
    if (sets.some(s => s.reps === null)) return `How many reps of ${lift.name.toLowerCase()}? Nothing is logged yet.`;
    if (sets.some(s => s.kg === null)) return `What weight for ${lift.name.toLowerCase()}? Nothing is logged yet.`;
    const bad = sets.map(badSet).find(Boolean);
    if (bad) return `${bad} Nothing is logged.`;
    ready.push({ ex: lift.name, sets });
  }
  if (db.workoutDraft?.editId) return CHANGING_OLD;
  remember();
  let extra = freshDraft();
  const d = db.workoutDraft;
  if (!d.sets.length) {
    const split = splitOf(ready[0].ex);
    if (split && split !== d.split) {
      d.split = split;
      extra = ` This one is down as ${split.toLowerCase()}.` + extra;
    }
  }
  touchDraft(d);
  const lines = ready.map(({ ex, sets }) => {
    const before = bests([...workouts(), { day: '', sets: d.sets }])[ex],
      saved = bests(workouts())[ex],
      n = d.sets.filter(s => s.ex === ex).length;
    d.sets.push(...sets);
    const now = bests([{ day: '', sets }])[ex],
      beat = saved && (now.kg > before.kg || (now.kg === before.kg && now.reps > before.reps));
    return (
      (sets.length > 1 ? `${sets.length} sets of ${ex.toLowerCase()}` : `Set ${n + 1} of ${ex.toLowerCase()}`) +
      `: ${spokenSets(sets)}.` +
      (beat ? " That's a new best." : before ? '' : ' First time logging that one.')
    );
  });
  save();
  go('note', 'Gym');
  const day = draftDay(d);
  return lines.join(' ') + (day === dayKey() ? '' : ` It's down for ${longDate(day)}.`) + extra;
}

function changeLastSet(text) {
  const d = db.workoutDraft,
    last = d && d.sets[d.sets.length - 1];
  if (!last) return 'There are no sets to change yet.';
  if (d.editId) return CHANGING_OLD;
  const said = readSets(text);
  if (!said || said.sets.length !== 1) return 'Say what it should be, like "change last set to 80 for 7".';
  const lift = said.name ? findLift(said.name) : { name: last.ex };
  if (lift.which) return `Which one: ${lift.which.join(', or ')}?`;
  const { kg, reps } = said.sets[0],
    set = { ex: lift.name, kg: kg === null ? +last.kg : kg, reps: reps === null ? last.reps : reps },
    bad = badSet(set);
  if (bad) return `${bad} I left it as it was.`;
  remember();
  d.sets[d.sets.length - 1] = set;
  d.at = Date.now();
  save();
  return `Changed it to ${set.ex.toLowerCase()}, ${spokenSets([set])}.`;
}

function lastTime(said) {
  const lift = findLift(said);
  if (lift.which) return `Which one: ${lift.which.join(', or ')}?`;
  const list = workouts(),
    w = [...list].reverse().find(x => x.sets.some(s => s.ex === lift.name));
  if (!w) return `There's no ${lift.name.toLowerCase()} in your saved workouts yet.`;
  const best = bests(list)[lift.name];
  return `Last ${lift.name.toLowerCase()} was ${longDate(w.day)}: ${spokenSets(w.sets.filter(s => s.ex === lift.name))}. Your best is ${spokenSets([best])}.`;
}

// Gives back null when it isn't about sets, so the other commands get a go
function setsCommand(c, l) {
  const d = db.workoutDraft,
    some = !!(d && d.sets.length);
  let m;
  if (
    /^(?:save|finish|end) (?:the |my |this )?(?:gym )?(?:workout|session)$/.test(l) ||
    (some && /gym|workout/.test(l) && /done|finished/.test(l) && l.split(' ').length < 6)
  ) {
    if (!some) return 'There are no sets to save. Say one first, like "bench press 80 for 8", or say "gym done" to just mark the session.';
    if (d.editId) return CHANGING_OLD;
    remember();
    return keepWorkout(draftDay(d), d.split);
  }
  if (/^(?:remove|delete|scratch) (?:the |my |that )?last (?:set|one)$/.test(l)) {
    if (!some) return 'There are no sets to remove.';
    if (d.editId) return CHANGING_OLD;
    remember();
    const gone = d.sets.pop();
    save();
    return `Removed ${gone.ex.toLowerCase()}, ${spokenSets([gone])}.`;
  }
  if ((m = l.match(/^(?:change|fix|correct) (?:the |my |that )?last (?:set|one)(?: to)?:? (.+)$/))) return changeLastSet(m[1]);
  if ((m = l.match(/^(?:same again|another (?:set|one)|repeat (?:the |my |that )?last set)(?: (?:x|for|but) ?(\d+)(?: reps?)?)?$/))) {
    if (!some) return 'There is no last set to repeat yet.';
    const last = d.sets[d.sets.length - 1];
    return logSets([{ name: last.ex, count: 1, sets: [{ kg: +last.kg, reps: m[1] ? +m[1] : last.reps }] }]);
  }
  if ((m = l.match(/^last time (?:on |for |i did )?(?:the )?(?!(?:was|is|i|we|you|it)\b)(.+)$/))) return lastTime(m[1]);

  if (/^(?:note|new|make|create|remind|open|show|find|timer|quiz|weigh)|\b(?:due|timer|minutes?|tomorrow)\b/.test(l)) return null;
  const asked = /^(?:log )?sets? /.test(l),
    groups = l.replace(/^(?:log )?sets? /, '').split(/\s*;\s*|,? then /).filter(Boolean).map(readSets);
  if (!groups.length || groups.some(g => !g)) return null;
  // "then 70 for 10" is still the same exercise
  groups.forEach((g, i) => (g.name = g.name || (i ? groups[i - 1].name : '')));
  if (!groups[0].name) {
    if (!some) return asked ? 'Which exercise was that? Nothing is logged yet.' : null;
    groups.forEach(g => (g.name = g.name || d.sets[d.sets.length - 1].ex));
  }
  // Without the word "set", it has to be an exercise it knows, so "add eggs for 4" is still a task
  if (!asked && groups.some(g => findLift(g.name).isNew)) return null;
  // "Set alarm for 7" isn't a set
  if (!/ x ?\d|\breps?\b|\bsets? of\b/.test(l) && groups.some(g => findLift(g.name).isNew && g.sets.some(x => x.kg === null))) return null;
  return logSets(groups);
}

// For Gemini, so it can use the right names and answer "what have I done so far?"
function setsFacts() {
  const d = db.workoutDraft,
    names = [...new Set([...usedLifts(), ...Object.values(LIFTS).flat(), ...MORE_LIFTS])].slice(0, 50);
  return (
    `Workout being logged now, not saved yet: ${
      d && d.sets.length ? d.sets.map(s => `${s.ex} ${+s.kg ? s.kg + ' kg' : 'body weight'} x ${s.reps}`).join(', ') : 'nothing yet'
    }\n` + `Exercise names: ${names.join(', ')}`
  );
}
