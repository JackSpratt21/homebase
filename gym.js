// Gym page: next session, weigh-ins, graph and history.
// The weigh-in tracker came out of the first job the AI team did.
'use strict';

const oneDp = n => Math.round(n * 10) / 10 + 0;
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1);
const longDate = k => `${shortDate(k)} ${k.slice(0, 4)}`;
let removedWeight = null;

// One weigh-in a day, oldest first. Saving a day again replaces it.
function setWeight(day, kg) {
  db.weights = db.weights
    .filter(w => w.day !== day)
    .concat({ day, kg: oneDp(kg) })
    .sort((a, b) => a.day.localeCompare(b.day));
  save();
}
function logWeight(kg) {
  if (kg < 20 || kg > 400) return 'That should be between 20 and 400 kg.';
  setWeight(dayKey(), kg);
  return `Logged ${oneDp(kg).toFixed(1)} kg for today.`;
}
// Adds the change since last time, and the average of the last seven, which hides daily ups and downs
const weightRows = () =>
  db.weights.map((w, i, all) => {
    const seven = all.slice(Math.max(0, i - 6), i + 1);
    return {
      ...w,
      change: i ? oneDp(w.kg - all[i - 1].kg) : null,
      trend: seven.reduce((t, x) => t + x.kg, 0) / seven.length
    };
  });
function checkWeight(text, day) {
  const t = text.trim().replace(',', '.'),
    kg = Number(t);
  if (!t) return 'Enter your weight first.';
  if (!/^\d+(\.\d+)?$/.test(t)) return 'Weight must be a number, like 73.4.';
  if (!day) return 'Pick a date.';
  if (day > dayKey()) return "The date can't be in the future.";
  return kg < 20 || kg > 400 ? 'Enter a weight between 20 and 400 kg.' : '';
}
const dueAgo = k => {
  const n = -daysUntil(k);
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
};

function weightGraph(rows, goal) {
  const W = innerWidth > 700 ? 620 : 350,
    H = 230,
    L = 46,
    R = 14,
    T = 14,
    B = 30,
    t = rows.map(r => +fromKey(r.day)),
    all = rows.flatMap(r => [r.kg, r.trend]).concat(goal || []);
  const lo = Math.floor(Math.min(...all) - 0.5),
    hi = Math.ceil(Math.max(...all) + 0.5),
    t0 = t[0],
    span = t[t.length - 1] - t0 || 1;
  const x = i => (rows.length === 1 ? (L + W - R) / 2 : L + ((t[i] - t0) / span) * (W - L - R)),
    y = kg => T + ((hi - kg) / (hi - lo)) * (H - T - B),
    line = key => rows.map((r, i) => `${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil((hi - lo) / 4));
  let s = '';
  for (let k = lo; k <= hi; k += step)
    s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(k)}" y2="${y(k)}"/><text x="${L - 8}" y="${y(k) + 5}" text-anchor="end">${k}</text>`;
  if (goal)
    s += `<line class="goal" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/><text class="goal-name" x="${W - R}" y="${y(goal) - 6}" text-anchor="end">Goal ${goal} kg</text>`;
  if (rows.length > 1)
    s += `<polyline class="trend-line" points="${line('trend')}"/><polyline class="raw" points="${line('kg')}"/>`;
  rows.forEach((r, i) => {
    s += `<circle class="point" cx="${x(i)}" cy="${y(r.kg)}" r="4"/><circle class="tap" data-row="${i}" cx="${x(i)}" cy="${y(r.kg)}" r="18"/>`;
  });
  s += `<text x="${rows.length === 1 ? x(0) : L}" y="${H - 6}" text-anchor="${rows.length === 1 ? 'middle' : 'start'}">${shortDate(rows[0].day)}</text>`;
  if (rows.length > 1)
    s += `<text x="${W - R}" y="${H - 6}" text-anchor="end">${shortDate(rows[rows.length - 1].day)}</text>`;
  const tip = h(
      'p',
      { className: 'soft' },
      rows.length > 1
        ? 'The thick line is your seven weigh-in average. Tap a point to see it.'
        : 'One more weigh-in starts the line.'
    ),
    box = h('div', { className: 'weight-graph' });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight over time">${s}</svg>`;
  box.onclick = e => {
    const p = e.target.dataset.row;
    if (p !== undefined)
      tip.textContent = `${longDate(rows[p].day)}: ${rows[p].kg.toFixed(1)} kg, average ${rows[p].trend.toFixed(1)} kg`;
  };
  return h('div', null, box, tip);
}

// The Gym page: today's sets, how the lifts are going, and the scales
function drawGym(view, note) {
  const next = SPLIT[db.gym.next],
    log = workoutPanel(),
    done = h(
      'button',
      {
        className: 'band-button',
        onclick: () => {
          remember();
          say(gymDone());
          draw(true);
        }
      },
      'Mark session done'
    );
  bandPage(
    view,
    {
      picture: tilePicture('gym'),
      at: '50% 62%',
      back: backButton('Home', () => go('home')),
      title: next,
      under: `${db.gym.last ? `Last session ${dueAgo(db.gym.last)}` : 'No sessions logged yet'}. ${SPLIT[(db.gym.next + 1) % SPLIT.length]} is after this.`,
      cls: 'gym-page'
    },
    done,
    h('div', { className: 'gym-grid' }, h('section', null, ...log.today), h('section', null, ...log.chart)),
    h('div', { className: 'gym-grid even' }, h('section', null, ...log.past), h('section', null, ...gymPanel())),
    h('div', { className: 'gym-notes' }, noteText('Gym', note), h('div', { className: 'row' }, h('button', { className: 'quiet', onclick: () => ((editing = true), draw()) }, 'Edit these notes')), noteFoot('Gym', note))
  );
}
function gymPanel() {
  const rows = weightRows(),
    first = rows[0],
    last = rows[rows.length - 1],
    goal = db.settings.goal;
  const kg = h('input', { inputMode: 'decimal', autocomplete: 'off', placeholder: 'Such as 73.4' }),
    day = h('input', { type: 'date', value: dayKey(), max: dayKey() }),
    note = soft('');
  const check = () => {
    const old = db.weights.find(w => w.day === day.value);
    note.textContent = old
      ? `${longDate(old.day)} already has ${old.kg.toFixed(1)} kg. Saving replaces it.`
      : '';
  };
  day.onchange = check;
  check();
  const form = h(
    'form',
    {
      className: 'weigh',
      onsubmit: e => {
        e.preventDefault();
        const wrong = checkWeight(kg.value, day.value);
        if (wrong) return say(wrong);
        setWeight(day.value, +kg.value.trim().replace(',', '.'));
        removedWeight = null;
        const msg = `Saved ${(+kg.value.trim().replace(',', '.')).toFixed(1)} kg for ${longDate(day.value)}.`;
        draw(true);
        say(msg);
      }
    },
    h('label', null, 'Weight in kg', kg),
    h('label', null, 'Date', day),
    h('button', { className: 'solid' }, 'Save')
  );

  const out = [h('h2', null, 'Weigh-in'), form, note];
  if (last) {
    const total = oneDp(last.kg - first.kg),
      fact = (name, value, under) => h('div', null, soft(name), h('b', null, value), soft(under)),
      facts = [fact('Latest', `${last.kg.toFixed(1)} kg`, longDate(last.day))];
    if (rows.length > 1)
      facts.push(
        fact(
          'Since the start',
          `${signed(total)} kg`,
          `From ${first.kg.toFixed(1)} kg, ${signed(oneDp((total / first.kg) * 100))}%`
        )
      );
    if (goal) {
      const gap = oneDp(Math.abs(goal - last.trend)),
        weeks = db.settings.goalDate ? daysUntil(db.settings.goalDate) / 7 : 0;
      facts.push(
        fact(
          'To your goal',
          gap < 0.3 ? 'There' : `${gap.toFixed(1)} kg`,
          weeks >= 1 && gap >= 0.3 ? `About ${(gap / weeks).toFixed(2)} kg a week` : `Goal is ${goal} kg`
        )
      );
    }
    out.push(h('div', { className: 'facts' }, ...facts), weightGraph(rows, goal));
    if (!goal)
      out.push(h('button', { className: 'quiet', onclick: () => go('settings', 'You') }, 'Set a goal weight'));
  } else out.push(soft('Save your first weigh-in to start the graph.'));
  if (removedWeight)
    out.push(
      h(
        'p',
        null,
        `Removed ${removedWeight.kg.toFixed(1)} kg on ${longDate(removedWeight.day)}. `,
        h(
          'button',
          {
            className: 'quiet',
            onclick: () => {
              setWeight(removedWeight.day, removedWeight.kg);
              removedWeight = null;
              draw(true);
            }
          },
          'Put it back'
        )
      )
    );
  if (last)
    out.push(
      h(
        'details',
        { className: 'weigh-log', open: !!removedWeight },
        h('summary', null, plural(rows.length, 'weigh-in')),
        ...rows
          .slice()
          .reverse()
          .map(r =>
            h(
              'div',
              null,
              h('span', null, longDate(r.day)),
              h('b', null, `${r.kg.toFixed(1)} kg`),
              h('span', { className: 'soft' }, r.change === null ? 'First' : signed(r.change)),
              h(
                'button',
                {
                  className: 'quiet',
                  onclick: () => {
                    removedWeight = { day: r.day, kg: r.kg };
                    db.weights = db.weights.filter(w => w.day !== r.day);
                    save();
                    draw(true);
                  }
                },
                'Delete'
              )
            )
          )
      )
    );
  return out;
}
