// Workout logger: sets of weight and reps, past workouts, progress charts, bests and streaks.
// Planned in an AI team meeting: one screen, repeat last workout, and a "last saved" time.
'use strict';

const LIFTS = {
  'Chest and back': ['Bench press', 'Incline dumbbell press', 'Chest fly', 'Pull-up', 'Barbell row', 'Lat pulldown', 'Seated cable row'],
  'Shoulders and arms': ['Overhead press', 'Lateral raise', 'Rear delt fly', 'Barbell curl', 'Hammer curl', 'Tricep pushdown', 'Skull crusher'],
  Legs: ['Squat', 'Romanian deadlift', 'Leg press', 'Leg curl', 'Leg extension', 'Calf raise', 'Lunge']
};
let chartLift = '';

// Every workout has its own id, so edit and delete always hit the right one
const newWorkoutId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const workouts = () => (db.workouts || []).slice().sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at);
const setText = s => `${+s.kg ? oneDp(s.kg) + ' kg' : 'body weight'} × ${s.reps}`;
const byLift = sets =>
  sets.reduce((all, s) => {
    (all[s.ex] = all[s.ex] || []).push(s);
    return all;
  }, {});
const savedTime = at => {
  const d = new Date(at);
  return `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
// Monday of the week a day is in
const weekOf = k => {
  const d = fromKey(k);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
};
function weekStreak(list) {
  const weeks = new Set(list.map(w => weekOf(w.day)));
  const d = fromKey(weekOf(dayKey()));
  if (!weeks.has(dayKey(d))) d.setDate(d.getDate() - 7); // this week isn't over yet
  let n = 0;
  while (weeks.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 7);
  }
  return n;
}
// Heaviest set for each exercise, and the most reps done at that weight
function bests(list) {
  const out = {};
  for (const w of list)
    for (const s of w.sets) {
      const b = out[s.ex];
      if (!b || +s.kg > b.kg || (+s.kg === b.kg && +s.reps > b.reps)) out[s.ex] = { kg: +s.kg, reps: +s.reps, day: w.day };
    }
  return out;
}

function liftGraph(points) {
  const W = 350,
    H = 200,
    L = 46,
    R = 14,
    T = 14,
    B = 30,
    vals = points.map(p => p.kg),
    lo = Math.max(0, Math.floor(Math.min(...vals) - 5)),
    hi = Math.ceil(Math.max(...vals) + 5);
  const x = i => (points.length === 1 ? (L + W - R) / 2 : L + (i / (points.length - 1)) * (W - L - R)),
    y = v => T + ((hi - v) / (hi - lo || 1)) * (H - T - B);
  let s = '';
  const step = Math.max(1, Math.ceil((hi - lo) / 4));
  for (let k = lo; k <= hi; k += step)
    s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(k)}" y2="${y(k)}"/><text x="${L - 8}" y="${y(k) + 5}" text-anchor="end">${k}</text>`;
  if (points.length > 1) s += `<polyline class="raw" points="${points.map((p, i) => `${x(i)},${y(p.kg)}`).join(' ')}"/>`;
  points.forEach((p, i) => (s += `<circle class="point" cx="${x(i)}" cy="${y(p.kg)}" r="4"/>`));
  s += `<text x="${points.length === 1 ? x(0) : L}" y="${H - 6}" text-anchor="${points.length === 1 ? 'middle' : 'start'}">${shortDate(points[0].day)}</text>`;
  if (points.length > 1) s += `<text x="${W - R}" y="${H - 6}" text-anchor="end">${shortDate(points[points.length - 1].day)}</text>`;
  const box = h('div', { className: 'weight-graph' });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Heaviest set each workout">${s}</svg>`;
  return box;
}

// The day the sets are for: the one picked, or the day the first set was added
const draftDay = d => d.day || (d.sets.length && d.began) || dayKey();
// Called just before a set goes in
function touchDraft(d) {
  if (!d.sets.length) d.began = dayKey();
  d.at = Date.now();
}

function saveWorkout(day, split) {
  const d = db.workoutDraft;
  if (!d || !d.sets.length) return say('Add a set first.');
  const answer = keepWorkout(day, split);
  draw(true);
  say(answer);
}
// Files the sets being logged as a workout, and gives back what to say
function keepWorkout(day, split) {
  const d = db.workoutDraft;
  db.workouts = db.workouts || [];
  const old = d.editId && db.workouts.find(w => w.id === d.editId);
  db.workoutDraft = null;
  if (old) {
    // Changing a saved workout updates it in place, so there's never a copy
    Object.assign(old, { day, split, sets: d.sets, at: Date.now() });
    save();
    return `Updated the ${split.toLowerCase()} workout from ${longDate(day)}.`;
  }
  db.workouts.push({ id: newWorkoutId(), day, at: Date.now(), split, sets: d.sets });
  // Counts as the gym session, so the split moves on
  if (day >= (db.gym.last || '')) db.gym = { next: (SPLIT.indexOf(split) + 1) % SPLIT.length, last: day };
  save();
  return `Saved: ${plural(d.sets.length, 'set')} of ${split.toLowerCase()}. Next is ${SPLIT[db.gym.next].toLowerCase()}.`;
}

function workoutPanel() {
  const list = workouts(),
    draft = db.workoutDraft || (db.workoutDraft = { split: SPLIT[db.gym.next], sets: [] }),
    used = [...new Set(list.flatMap(w => w.sets.map(s => s.ex)))];
  const split = h(
      'select',
      {
        onchange: () => {
          draft.split = split.value;
          save();
          draw(true);
        }
      },
      ...SPLIT.map(x => h('option', { value: x, selected: x === draft.split }, x))
    ),
    day = h('input', { type: 'date', value: draftDay(draft), max: dayKey(), onchange: () => ((draft.day = day.value), save()) }),
    last = draft.editing || draft.sets[draft.sets.length - 1],
    ex = h('input', { value: last ? last.ex : '', placeholder: 'Such as Bench press', autocomplete: 'off' }),
    kg = h('input', { inputMode: 'decimal', value: last ? last.kg : '', placeholder: 'Or 0', autocomplete: 'off' }),
    reps = h('input', { inputMode: 'numeric', value: last ? last.reps : '', placeholder: 'Such as 8', autocomplete: 'off' });
  ex.setAttribute('list', 'lifts');
  // Shows what you did last time for the exercise in the box
  const hint = h('p', { className: 'soft last-time' });
  const showLast = () => {
    const name = ex.value.trim().toLowerCase(),
      w = name && [...list].reverse().find(x => x.sets.some(s => s.ex.toLowerCase() === name));
    if (!w) return (hint.textContent = name ? 'First time logging this one.' : '');
    const sets = w.sets.filter(s => s.ex.toLowerCase() === name);
    hint.textContent = `Last time (${longDate(w.day)}): ${sets.map(setText).join(', ')}`;
  };
  ex.oninput = showLast;
  ex.onchange = showLast;
  showLast();
  const lifts = h(
    'datalist',
    { id: 'lifts' },
    ...[...new Set([...(LIFTS[draft.split] || []), ...used])].map(n => h('option', { value: n }))
  );
  const add = e => {
    e.preventDefault();
    const name = firstUpper(ex.value.trim()),
      w = Number(kg.value.trim().replace(',', '.') || 0),
      r = Number(reps.value.trim());
    if (!name) return say('Type the exercise first.');
    if (!(w >= 0 && w <= 500)) return say('Weight should be between 0 and 500 kg.');
    if (!(Number.isInteger(r) && r >= 1 && r <= 100)) return say('Reps should be a whole number from 1 to 100.');
    touchDraft(draft);
    draft.sets.push({ ex: name, kg: oneDp(w), reps: r });
    delete draft.editing;
    save();
    draw(true);
    say(`Set ${draft.sets.filter(s => s.ex === name).length} of ${name}: ${setText(draft.sets[draft.sets.length - 1])}.`);
  };
  const lastSame = [...list].reverse().find(w => w.split === draft.split) || list[list.length - 1];
  const today = [
    lifts,
    setTable(draft, list, name => {
      ex.value = name;
      showLast();
      kg.focus();
    }),
    h(
      'form',
      { className: 'weigh sets', onsubmit: add },
      h('label', null, 'Exercise', ex),
      h('label', null, 'Weight in kg', kg),
      h('label', null, 'Reps', reps),
      h('button', { className: 'solid' }, 'Add set')
    ),
    hint,
    soft(draft.sets.length ? 'Tap a set to change it or take it out.' : 'Or tap the wave and say “bench press, 80 kilos for 8”. It keeps your place if you close the app.'),
    h(
      'div',
      { className: 'row' },
      draft.sets.length
        ? h('button', { className: 'solid', onclick: () => saveWorkout(day.value, draft.split) }, draft.editId ? 'Save changes' : 'Save workout')
        : null,
      lastSame && !draft.sets.length
        ? h(
            'button',
            {
              className: draft.sets.length ? 'quiet' : 'solid',
              onclick: () => {
                draft.split = lastSame.split;
                draft.sets = lastSame.sets.map(s => ({ ...s }));
                draft.began = dayKey();
                draft.at = Date.now();
                save();
                draw(true);
                say(`Loaded your last ${lastSame.split.toLowerCase()} workout from ${longDate(lastSame.day)}. Change anything, then save.`);
              }
            },
            `Repeat last ${lastSame.split.toLowerCase()} workout`
          )
        : null,
      draft.sets.length
        ? h(
            'button',
            {
              className: 'quiet',
              onclick: () => {
                draft.sets.pop();
                save();
                draw(true);
              }
            },
            'Remove last set'
          )
        : null,
      draft.sets.length
        ? h(
            'button',
            {
              className: 'quiet',
              onclick: () => {
                draft.sets = [];
                delete draft.editId;
                save();
                draw(true);
              }
            },
            draft.editId ? 'Cancel editing' : 'Clear'
          )
        : null
    ),
    h('div', { className: 'form' }, h('label', null, 'Session', split), h('label', null, 'Date', day)),
    draft.editId ? soft('You are changing a saved workout. Save changes updates it.') : null,
    list.length ? h('p', { className: 'tiny' }, `Last saved ${savedTime(list.reduce((a, w) => (w.at > a.at ? w : a)).at)}`) : null
  ];

  const chart = [],
    past = [];
  if (list.length) {
    const week = list.filter(w => weekOf(w.day) === weekOf(dayKey())).length,
      best = bests(list),
      names = Object.keys(best).sort((a, b) => list.filter(w => w.sets.some(s => s.ex === b)).length - list.filter(w => w.sets.some(s => s.ex === a)).length);
    if (!best[chartLift]) chartLift = names[0];
    const fact = (name, value, under) => h('div', null, soft(name), h('b', null, value), soft(under));
    const pickLift = h(
      'select',
      {
        onchange: () => {
          chartLift = pickLift.value;
          draw(true);
        }
      },
      ...names.map(n => h('option', { value: n, selected: n === chartLift }, n))
    );
    const points = list
      .filter(w => w.sets.some(s => s.ex === chartLift))
      .map(w => ({ day: w.day, kg: Math.max(...w.sets.filter(s => s.ex === chartLift).map(s => +s.kg)) }));
    const top = best[chartLift];
    chart.push(
      h('div', { className: 'form one' }, h('label', null, 'Heaviest set each workout', pickLift)),
      h('p', { className: 'big-number' }, ...(top.kg ? [String(oneDp(top.kg)), h('small', null, ' kg')] : [String(top.reps), h('small', null, ' reps')])),
      liftGraph(points),
      soft(points.length > 1 ? `From ${points[0].kg} kg to ${points[points.length - 1].kg} kg.` : 'Log this one again to start the line.')
    );
    past.push(
      h('h2', null, 'Workouts'),
      h(
        'div',
        { className: 'facts' },
        fact('This week', plural(week, 'workout'), 'Since Monday'),
        fact('Week streak', plural(weekStreak(list), 'week'), 'In a row with a workout'),
        fact('All time', plural(list.length, 'workout'), `Since ${longDate(list[0].day)}`)
      ),
      h('h2', null, 'Personal bests'),
      h(
        'div',
        { className: 'bests' },
        ...names.slice(0, 9).map(n => fact(n, setText(best[n]), longDate(best[n].day)))
      ),
      h(
        'details',
        { className: 'weigh-log' },
        h('summary', null, plural(list.length, 'past workout')),
        ...list
          .slice()
          .reverse()
          .flatMap((w, i, all) => [
            i === 0 || all[i - 1].day !== w.day ? h('h3', { className: 'past-day' }, longDate(w.day)) : null,
            h(
              'div',
              { className: 'past-workout' },
              h(
                'span',
                null,
                h('b', null, w.split),
                ...Object.entries(byLift(w.sets)).map(([name, sets]) => h('span', { className: 'soft' }, `${name}: ${sets.map(setText).join(', ')}`))
              ),
              h(
                'button',
                {
                  className: 'quiet',
                  onclick: () => {
                    if (db.workoutDraft && db.workoutDraft.sets.length)
                      return say('Save or clear the workout you are logging first.');
                    db.workoutDraft = { split: w.split, day: w.day, editId: w.id, sets: w.sets.map(s => ({ ...s })) };
                    save();
                    draw(true);
                    say(`The ${w.split.toLowerCase()} workout from ${longDate(w.day)} is back in the logger. Change it, then save.`);
                  }
                },
                'Edit'
              ),
              h(
                'button',
                {
                  className: 'quiet',
                  onclick: () => {
                    if (!confirm(`Delete the ${w.split.toLowerCase()} workout on ${longDate(w.day)}?`)) return;
                    db.workouts = db.workouts.filter(x => x.id !== w.id);
                    save();
                    draw(true);
                  }
                },
                'Delete'
              )
            )
          ])
      )
    );
  }
  if (!chart.length) chart.push(h('h2', null, 'Your lifts'), soft('Save a workout, and the heaviest set of each exercise is drawn here.'));
  return { today: today.filter(Boolean), chart, past };
}
// Today's exercises down the side and the sets across, starting with what you did in the last session like this one
function setTable(draft, list, use) {
  const last = [...list].reverse().find(w => w.split === draft.split && w.id !== draft.editId),
    now = byLift(draft.sets),
    best = bests(list),
    names = [...new Set([...(last ? last.sets.map(s => s.ex) : (LIFTS[draft.split] || []).slice(0, 4)), ...Object.keys(now)])],
    columns = Math.max(3, ...Object.values(now).map(s => s.length)),
    going = draft.sets.length ? draft.sets[draft.sets.length - 1].ex : names[0],
    set = s => (+s.kg ? `${oneDp(s.kg)} × ${s.reps}` : `${s.reps} reps`);
  const table = h(
    'div',
    { className: 'set-table' },
    h('div', { className: 'heads' }, h('span', null, 'Exercise'), ...Array.from({ length: columns }, (_, i) => h('span', null, i + 1)), h('span', null, 'Best')),
    ...names.map(name =>
      h(
        'div',
        { className: name === going ? 'now' : '' },
        h('button', { onclick: () => use(name), 'aria-label': `Log ${name}` }, name),
        ...Array.from({ length: columns }, (_, i) => {
          const s = (now[name] || [])[i];
          return s
            ? h(
                'button',
                {
                  'aria-label': `Change ${name} ${setText(s)}`,
                  onclick: () => {
                    // Takes the set back into the boxes to change it
                    draft.sets.splice(draft.sets.indexOf(s), 1);
                    draft.editing = s;
                    save();
                    draw(true);
                    say(`${name}, ${setText(s)}, is out of the list and in the boxes. Change it and tap Add set, or leave it out.`);
                  }
                },
                set(s)
              )
            : h('span', null, '–');
        }),
        h('em', null, best[name] ? set(best[name]) : '')
      )
    )
  );
  table.style.setProperty('--sets', columns);
  return table;
}
