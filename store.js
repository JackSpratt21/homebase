// Saved data, starter notes and date helpers.
// Notes live in localStorage, so nothing personal should go in this file.
'use strict';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
const FOLDERS = ['College', 'Projects', 'Life', 'Daily'];
const STAGES = ['Idea', 'Doing', 'Done'];
const SPLIT = ['Chest and back', 'Shoulders and arms', 'Legs'];

/* ----- Dates are stored as text like 2027-01-04, which sorts in the right order ----- */
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = k => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const daysUntil = k => Math.round((fromKey(k) - fromKey(dayKey())) / 86400000);
const shortDate = k => {
  const d = fromKey(k);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function dueText(k) {
  const n = daysUntil(k);
  return n < 0
    ? plural(-n, 'day') + ' late'
    : n === 0
      ? 'today'
      : n === 1
        ? 'tomorrow'
        : n < 15
          ? `in ${n} days`
          : shortDate(k);
}
/* Turns "today", "friday" or "11 jan" into a date, or null if it can't */
function parseDate(text) {
  const s = text
      .toLowerCase()
      .trim()
      .replace(/^(on|the|next)\s+/, ''),
    d = new Date();
  if (s === 'today') return dayKey(d);
  if (s === 'tomorrow') {
    d.setDate(d.getDate() + 1);
    return dayKey(d);
  }
  const w = DAYS.findIndex(x => s.length > 2 && x.toLowerCase().startsWith(s));
  if (w >= 0) {
    d.setDate(d.getDate() + ((w - d.getDay() + 7) % 7 || 7));
    return dayKey(d);
  }
  const a = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,})$/),
    b = s.match(/^([a-z]{3,})\s+(\d{1,2})(?:st|nd|rd|th)?$/);
  if (!a && !b) return null;
  const day = +(a ? a[1] : b[2]),
    m = MONTHS.findIndex(x => x.toLowerCase().startsWith(a ? a[2] : b[1]));
  if (m < 0) return null;
  const r = new Date(d.getFullYear(), m, day);
  if (r.getMonth() !== m) return null;
  if (dayKey(r) < dayKey(d)) r.setFullYear(r.getFullYear() + 1);
  return dayKey(r);
}

/* ----- Starter notes: [folder, text, project stage]. After the first run, edit them in the app, not here ----- */
// What the horse app does, for the Horse app page
const HORSE_TEXT = `Already built. One for [[Internships]]. The app is called **Yardstick** (it used to be Horse AI). It values, tracks and manages young Irish riding horses, foals to 5-year-olds, on my laptop and Samsung phone, using real auction prices collected for free every day.

## What it does
- **Values a horse:** type in what you know and it gives a score out of 10, a fair market value, a dealer's trade price and a plain-English verdict in a dealer's voice. Blanks count as "not assessed", so it lowers confidence instead of guessing.
- **Knows the market:** real Irish and UK auction prices, a price chart per breed and age, a two-year trend, bargain alerts and daily market news.
- **Helps me buy well:** checks an ad's price and red flags, makes a viewing checklist, and works out yearly costs and buy-produce-sell profit.
- **Runs the yard:** vet, farrier, feed, fields on a satellite map, horsebox, accounts, documents, reminders and a riding log.
- **Breeds and sells:** pairings with the Western Road Stud stallions, rider matching, sale ads, PDF reports, passport reading and a Hall of Fame of horses sold.
- Irish Draughts, Connemaras, cobs, Irish Sport Horses and their crosses. Not racehorses.

## How it works
- Flutter screens on the laptop (Windows app) and phone (Android app). The Python FastAPI backend runs beside the app on the laptop, and inside the app on the phone, so it works with no laptop. 282 tests pass.
- The valuation is rule-based on purpose, so every number traces back to a rule or a real sale. AI can only reword the summary, never change a figure.
- A free price collector runs on GitHub every morning, with hourly checks during the day and news at 07:00 and 18:00. Prices and news (no private notes) go to a public repo that the phone downloads by itself.
- About 1,019 auction lots from 31 sales since April 2025. Sites that refused access, like DoneDeal, ehorses and Horse Sport Ireland, are left out.
- Everything is free: no paid servers, no paid AI, no API keys.

## Still to do
- Install my own AI service (My AI Gateway with Ollama) on the laptop, which turns on photo and conformation analysis
- Check the guessed numbers in GUESSES.md (costs, profit, seasonal and news thresholds)
- Phone backup button, PDF picking, and family sharing online

## To do
- [ ] Back up the phone it runs on
- [ ] Write a page explaining how it works`;
const ASK = '\n\n## Explain it out loud\n';
const STARTER = {
  'Start here': [
    'Life',
    `Everything here is a note, and every note can have notes of its own.

## How it works
- The picture in orange on the home screen is what needs you first.
- Tap a module or a project to see what is left to do, its notes and its links.
- A line starting with \`- [ ]\` is a task. Add \`@2027-01-11\` to give it a due date.
- Put a title in double square brackets to link to it, like [[Study plan]].

## Things to say or type
- **my day**
- **quiz me on C**
- **add lab report to C Programming due Friday**
- **new lecture pointers in C Programming**
- **finished** and what you did`
  ],
  Inbox: ['Life', `Quick tasks land here.\n\n- [ ] Read [[Start here]]`],
  'Study plan': [
    'College',
    `One topic a morning, then explain it out loud without notes.

## C
- [ ] [[C Programming]]: setup, variables and loops @2026-12-28
- [ ] [[C Programming]]: functions @2026-12-29
- [ ] [[C Programming]]: arrays @2026-12-30
- [ ] [[C Programming]]: strings @2026-12-31
- [ ] [[C Programming]]: pointers @2027-01-04
- [ ] [[C Programming]]: pointers with arrays @2027-01-05
- [ ] [[C Programming]]: structs and malloc @2027-01-06

## The rest
- [ ] [[Probability and Statistics]]: basics @2027-01-07
- [ ] [[Probability and Statistics]]: distributions @2027-01-08
- [ ] [[Object-Oriented Programming]]: inheritance @2027-01-11
- [ ] [[Object-Oriented Programming]]: interfaces @2027-01-12
- [ ] [[Object-Oriented Programming]]: collections and exceptions @2027-01-13
- [ ] [[NoSQL Data Architectures]]: MongoDB queries @2027-01-14
- [ ] [[Systems Scripting]]: basics @2027-01-15

[[OO Analysis and Design]] can wait until term starts.`
  ],
  'C Programming': [
    'College',
    `Part of the [[Study plan]].${ASK}- What is a pointer?\n- What is the difference between an array and a pointer?\n- What does malloc do, and why do you need free?\n\n## First program\n\`\`\`\n#include <stdio.h>\n\nint main(void) {\n    printf("Hello\\n");\n    return 0;\n}\n\`\`\``
  ],
  'Object-Oriented Programming': [
    'College',
    `Part of the [[Study plan]]. Carries on from first semester Java, and feeds into [[OO Analysis and Design]].${ASK}- What is inheritance?\n- When would you use an interface?\n- What is an exception?`
  ],
  'NoSQL Data Architectures': [
    'College',
    `Part of the [[Study plan]].${ASK}- How is a document different from a table row?\n- When would you pick NoSQL over SQL?`
  ],
  'Probability and Statistics': [
    'College',
    `Part of the [[Study plan]]. Little and often.${ASK}- What does conditional probability mean?\n- What does a standard deviation tell you?`
  ],
  'Systems Scripting': [
    'College',
    `Part of the [[Study plan]].\n\n- [ ] Find out which language this module uses${ASK}- Why write a script instead of doing it by hand?`
  ],
  'OO Analysis and Design': [
    'College',
    `Mostly UML. Links to [[Object-Oriented Programming]].${ASK}- What does a class diagram show?\n- What does a use case describe?`
  ],
  'Homebase dashboard': [
    'Projects',
    `My dashboard and notebook, running on an old iPad. The [[AI team room]] is built in.\n\n- [x] Build the first version\n- [x] Redesign the home screen\n- [x] Put it on GitHub Pages\n- [x] Add it to the iPad home screen\n- [ ] Connect it to an AI model on the PC`,
    'Doing'
  ],
  'AI team room': [
    'Projects',
    `One place for agents from different AIs. The boss splits up a job, each agent does its part, and the boss signs it off.\n\n- [x] Pick the right AI for a prompt\n- [x] Pass a job from one agent to the next\n- [x] Let the team run by itself\n- [ ] Add a free Gemini key in Settings, so it runs by itself`,
    'Doing'
  ],
  'Horse app': [
    'Projects',
    HORSE_TEXT,
    'Doing'
  ],
  'C memory visualiser': [
    'Projects',
    `Draws variables and pointers as boxes and arrows. Goes with [[C Programming]].\n\n- [ ] Draw variables and arrays @2026-12-30\n- [ ] Draw pointers @2027-01-04\n- [ ] Show malloc and free @2027-01-06`,
    'Idea'
  ],
  'Oral trainer': [
    'Projects',
    `Asks questions about code out loud, like an oral review.\n\n- [ ] Decide the first small version`,
    'Idea'
  ],
  'LinkedIn helper': [
    'Projects',
    `Drafts a post when a project is finished. Goes with [[Internships]].\n\n- [ ] Decide the first small version`,
    'Idea'
  ],
  Internships: [
    'Projects',
    `Built on finished projects: [[Homebase dashboard]], [[Horse app]].\n\n- [ ] Update LinkedIn with finished projects @2027-01-11\n- [ ] Tidy GitHub profile`,
    'Doing'
  ],
  Gym: [
    'Life',
    `Arnold split: chest and back, shoulders and arms, legs.\n\nLog a set with **bench press 80 for 8**, a session with **gym done**, and a weigh-in with **weight** and the number.`
  ]
};

/* ----- Load and save ----- */
// team.html is the AI team as an app of its own. It shares this code but none of the data.
const OWN_APP = document.documentElement.dataset.app === 'team';
const APP_NAME = OWN_APP ? 'The AI team' : 'Homebase';
const KEY = OWN_APP ? 'homebase-team' : 'homebase';
const BOSS = {
  name: 'Boss',
  ai: 'Gemini',
  brief: 'You run the team. Only use the agents a job really needs.'
};
const AGENTS = [
  {
    name: 'Planner',
    ai: 'ChatGPT',
    brief: 'Break the idea into small steps and say what finished looks like.'
  },
  {
    name: 'Researcher',
    ai: 'Grok',
    brief: 'Find recent facts and the best free tools for this. Give a link for each claim.'
  },
  {
    name: 'Fact checker',
    ai: 'Perplexity',
    brief: 'Check the claims the others made. Give a source for each one.'
  },
  { name: 'Designer', ai: 'Stitch', brief: 'Design the screens, and give the HTML and CSS for them.' },
  {
    name: 'Artist',
    ai: 'ChatGPT',
    brief: 'Work out the logos and pictures. Describe each one and give an image prompt for it.'
  },
  {
    name: 'Coder',
    ai: 'Claude',
    brief: 'Write the code. Explain anything I would have to defend in an interview.'
  },
  {
    name: 'Second coder',
    ai: 'DeepSeek',
    brief:
      "Debug the Coder's work. Show each bug and the fixed lines. If there is no code yet, solve it your own way."
  },
  { name: 'Reviewer', ai: 'Gemini', brief: 'Look for bugs, mistakes and missing parts. List the fixes.' },
  {
    name: 'Security checker',
    ai: 'Mistral',
    brief:
      'Check this is safe to put on a public GitHub. Look for keys, passwords, private details and unsafe code, and show each fix.'
  },
  {
    name: 'Writer',
    ai: 'ChatGPT',
    brief: 'Write the README and a short LinkedIn post. Plain words, no waffle.'
  }
];
// People who came after the first ten. They join once, unless I've let them go.
const JOINED = [
  {
    name: 'Tester',
    ai: 'Gemini',
    brief: 'You test what the team makes by using it, and say what breaks and how to make it happen. You are not another coder.'
  },
  {
    name: 'Systems architect',
    ai: 'Gemini',
    brief: 'You look at how the whole thing fits together: its parts, what depends on what, and what could be reused from earlier work. Say it before anything is built, and say it simply.'
  },
  {
    name: 'Data analyst',
    ai: 'Gemini',
    brief: 'You work with numbers: comparing, measuring and spotting trends. Only use figures that were really given or found, say where each one came from, and never fill a gap with a guess.'
  }
];
function joinTeam(d) {
  const missing = JOINED.filter(a => !(d.letGo || []).includes(a.name) && !d.agents.some(b => b.name.toLowerCase() === a.name.toLowerCase()));
  if (!missing.length) return d;
  d.agents = [...d.agents, ...missing.map(a => ({ ...a }))];
  // Counted as just after the last change to the team, so it never wins over a newer one from another device
  if (d.mods && d.mods.agents) d.mods = { ...d.mods, agents: d.mods.agents + 1 };
  return d;
}
// Only in a meeting if I pick them, so meetings don't cost more messages than before
const regulars = () => db.agents.filter(a => !JOINED.some(b => b.name === a.name));
const HELPERS = [
  {
    name: 'Tutor',
    ai: 'Gemini',
    brief:
      'Teach me one small step at a time, in plain words. Ask me one question, wait for my answer, then tell me what I missed.'
  },
  {
    name: 'Tester',
    ai: 'Claude',
    brief:
      'Act like an awkward user. Try strange inputs, empty boxes and double taps. List each problem, how to make it happen and how bad it is. Say what you only suspect and have not proved.'
  },
  {
    name: 'Lecture expert',
    ai: 'Gemini Notebook',
    brief:
      'Answer only from my lecture slides and say which lecture it came from. If the slides do not cover it, say so.'
  }
];
// Puts a summary in each topic, but never over a note you already have
function addSummaries(notes) {
  if (typeof SUMMARIES === 'undefined') return;
  const taken = new Set(Object.keys(notes).map(t => t.toLowerCase()));
  for (const title in SUMMARIES) {
    const [parent, topic, text] = SUMMARIES[title];
    if (notes[parent] && !taken.has(title.toLowerCase()))
      notes[title] = { folder: 'College', parent, topic, summary: true, text, stage: 'Idea' };
  }
}
function freshData() {
  const notes = {};
  if (!OWN_APP) {
    for (const t in STARTER)
      notes[t] = { folder: STARTER[t][0], text: STARTER[t][1], stage: STARTER[t][2] || 'Idea' };
    addSummaries(notes);
  }
  return {
    notes,
    settings: {
      name: '',
      town: 'Cork',
      lat: 51.898,
      lon: -8.473,
      goal: null,
      goalDate: '',
      hoover: 'Start hoover'
    },
    gym: { next: 0, last: '' },
    weights: [],
    workouts: [],
    remembered: [],
    workoutDraft: null,
    visits: [], // when the rare ghost came
    weather: null,
    lastMorning: '',
    boss: { ...BOSS },
    agents: structuredClone([...AGENTS, ...JOINED]),
    helpers: structuredClone(HELPERS),
    chats: {},
    digs: {}, // my guesses, by the day each dig started
    version: 8,
    job: null,
    jobs: []
  };
}
// Lists where each thing is synced by itself, and where the one that's open is kept
const LISTS = { jobs: 'job', meetings: 'meeting', votes: '', memory: '', lessons: '', playbooks: '', proposals: '', facts: '', files: '', own: '' };
const FACTS_KEPT = 1500; // what the data centre's charts are made of (data.js)
// Things saved before they had an id get one made from what they are, so it's the same on every device
function giveIds(d) {
  for (const list in LISTS) {
    const open = LISTS[list] && d[LISTS[list]],
      seen = new Set();
    const named = x => {
      let id = x.id;
      if (!id) {
        const text = `${x.day}|${x.topic || x.goal || x.question || x.title || x.text || ''}`;
        let n = 5381;
        for (let i = 0; i < text.length; i++) n = ((n * 33) ^ text.charCodeAt(i)) >>> 0;
        id = 'o' + n.toString(36);
        // Two meetings can have the same subject on the same day. A job is only ever kept once
        if (list !== 'jobs') for (let i = 2, first = id; seen.has(id); i++) id = first + '-' + i;
        x.id = id;
      }
      return !seen.has(id) && seen.add(id);
    };
    if (open) named(open);
    d[list] = (d[list] || []).filter(named);
  }
  return d;
}
// Brings data saved by an older version up to date
function upgrade(saved) {
  const d = { ...freshData(), ...saved };
  if (!saved.version && saved.agents) {
    const designer = d.agents.find(a => a.name === 'Designer' && a.ai === 'ChatGPT');
    if (designer)
      Object.assign(
        designer,
        AGENTS.find(a => a.name === 'Designer')
      );
    for (const name of ['Artist', 'Fact checker'])
      if (!d.agents.some(a => a.name === name)) d.agents.push({ ...AGENTS.find(a => a.name === name) });
  }
  if ((saved.version || 0) < 3 && saved.agents) {
    const fresh = name => AGENTS.find(a => a.name === name),
      artist = d.agents.find(a => a.name === 'Artist' && a.brief === 'Make logos and pictures.');
    if (artist) artist.brief = fresh('Artist').brief;
    if (!d.agents.some(a => a.name === 'Second coder'))
      d.agents.splice(d.agents.findIndex(a => a.name === 'Coder') + 1 || d.agents.length, 0, {
        ...fresh('Second coder')
      });
    if (!d.agents.some(a => a.name === 'Security checker'))
      d.agents.splice(d.agents.findIndex(a => a.name === 'Reviewer') + 1 || d.agents.length, 0, {
        ...fresh('Security checker')
      });
    if (!d.helpers.some(a => a.name === 'Lecture expert'))
      d.helpers.push({ ...HELPERS.find(a => a.name === 'Lecture expert') });
  }
  if ((saved.version || 0) < 4 && typeof SUMMARIES !== 'undefined') {
    addSummaries(d.notes);
    const swap = (title, from, to) => {
      if (d.notes[title]) d.notes[title].text = d.notes[title].text.replace(from, to);
    };
    for (const old of [
      '- [ ] Run one agent on the PC, so it answers by itself',
      '- [ ] Try it with a model on the PC'
    ])
      swap('AI team room', old, '- [ ] Add a free Gemini key in Settings, so it runs by itself');
    swap('Homebase dashboard', '- [ ] Put it on GitHub Pages', '- [x] Put it on GitHub Pages');
    d.version = 4;
  }
  if ((saved.version || 0) < 5) {
    delete d.notes['Training Booking site'];
    for (const t in d.notes)
      d.notes[t].text = d.notes[t].text
        .replace(' The [[Training Booking site]] already uses MongoDB.', '')
        .replace(/\[\[Training Booking site\]\]/g, 'Training Booking site');
    const horse = d.notes['Horse app'];
    if (horse && !horse.text.includes('## What it does'))
      horse.text = /^Already built\. One for \[\[Internships\]\]\.\n\n- \[ \] Back up the phone it runs on\n- \[ \] Write a page explaining how it works$/.test(horse.text)
        ? HORSE_TEXT
        : HORSE_TEXT.replace(/\n\n## To do[\s\S]*$/, '') + '\n\n' + horse.text;
    // The gym tracker the team built is finished
    for (const t in d.notes) if (/^build me (a )?simple gym tracker/i.test(t)) d.notes[t].stage = 'Done';
    if (d.notes['Homebase dashboard'])
      d.notes['Homebase dashboard'].text = d.notes['Homebase dashboard'].text.replace(
        '- [ ] Add it to the iPad home screen',
        '- [x] Add it to the iPad home screen'
      );
    d.version = 5;
  }
  if ((saved.version || 0) < 6) {
    // Workouts arrived in version 6: make sure there's a list, and every workout has an id
    d.workouts = Array.isArray(d.workouts) ? d.workouts : [];
    const seen = new Set();
    d.workouts.forEach((w, i) => {
      if (!w.id || seen.has(w.id)) w.id = Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6);
      seen.add(w.id);
      w.at = w.at || 0;
    });
    d.version = 6;
  }
  if ((saved.version || 0) < 7) {
    // The Horse app note gets the full Yardstick overview, keeping my own to-do list
    const horse = d.notes['Horse app'];
    if (horse) {
      const todo = horse.text.match(/\n## To do[\s\S]*$/);
      horse.text = HORSE_TEXT.replace(/\n## To do[\s\S]*$/, '') + (todo ? todo[0] : '');
    }
    d.version = 7;
  }
  // The home screen used to be dots on rings
  if (d.notes['Start here'])
    d.notes['Start here'].text = d.notes['Start here'].text
      .replace('every note can have its own orbit', 'every note can have notes of its own')
      .replace('Closer to the middle means it is due sooner.', 'The picture in orange on the home screen is what needs you first.')
      .replace('Tap a dot to go inside it. A module holds its tasks, lectures and links.', 'Tap a module or a project to see what is left to do, its notes and its links.');
  d.version = Math.max(d.version, 8); // meetings, jobs and votes have ids
  return giveIds(joinTeam(d));
}
let db = freshData();
let lastSaved = null; // the saved text as this window last saw it, to notice when another window changed it
let brokenSave = ''; // saved data that couldn't be opened. Nothing is written over it until safe.js has put it away
try {
  lastSaved = localStorage.getItem(KEY);
} catch (e) {
  /* storage is blocked */
}
if (lastSaved)
  try {
    db = upgrade(JSON.parse(lastSaved));
    if (!isNotes(db.notes)) throw new Error('No notes in it');
  } catch (e) {
    db = freshData();
    brokenSave = lastSaved;
  }
function isNotes(n) {
  return !!n && typeof n === 'object' && !Array.isArray(n) && Object.values(n).every(x => x && typeof x.text === 'string');
}
function save() {
  try {
    if (typeof stampChanges === 'function') {
      stampChanges(); // for syncing between devices
      takeOtherWindow();
    }
  } catch (e) {
    console.error(e); // what's here still has to be saved
  }
  writeDb();
}
// Everything that saves goes through here. If there's no room, safe.js keeps it somewhere bigger
function writeDb() {
  if (brokenSave) return false;
  const text = JSON.stringify(db);
  if (text === lastSaved && !(typeof spareUsed !== 'undefined' && spareUsed)) return true;
  try {
    localStorage.setItem(KEY, text);
    lastSaved = text;
    if (typeof spareDone === 'function') spareDone();
    return true;
  } catch (e) {
    if (typeof keepSpare === 'function') keepSpare(text);
    else console.error(e);
    return false;
  }
}

// h('button', { onclick: fn }, 'Text') makes an element
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const k in props || {}) {
    if (k in el) el[k] = props[k];
    else el.setAttribute(k, props[k]);
  }
  el.append(...kids.filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
const $ = id => document.getElementById(id);
