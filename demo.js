// A 60-second demo of each project, for a visitor. Four short scenes (three for an idea), with a clock.
// "Lost me" stops the clock and says it in plainer words, and the end screen lists what to ask me about.
// Projects without a demo written here get one made from their note.
'use strict';

const DEMO_LENGTH = 60;
// These sit in the Projects folder but there's nothing to show a visitor
const NO_DEMO = ['Internships'];

// ----- Drawing -----
const art = (inside, label) =>
  `<svg viewBox="0 0 480 340" role="img" aria-label="${escapeHtml(label)}">${inside}</svg>`;
const txt = (x, y, text, look = '') => `<text x="${x}" y="${y}" class="${look}">${escapeHtml(text)}</text>`;
const after = (seconds, inside, how = 'appear') => `<g class="${how}" style="animation-delay:${seconds}s">${inside}</g>`;
const rect = (x, y, w, tall, look = '') => `<rect x="${x}" y="${y}" width="${w}" height="${tall}" rx="4" class="${look}"/>`;
// A picture with buttons under it. The buttons are the part a visitor can play with.
function play(area, picture, buttons) {
  const pic = h('div', { className: 'demo-pic' }),
    row = h('div', { className: 'demo-play' });
  const show = html => (pic.innerHTML = html);
  buttons.forEach(([name, onTap]) => {
    const b = h('button', null, name);
    b.onclick = () => {
      row.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      onTap(show, b);
    };
    row.append(b);
  });
  show(picture);
  area.append(pic, row);
}

const HORSE_SHAPE = `<path class="mane" d="M95 118q-30 20-18 86 20-30 26-66z"/><path class="coat" d="M92 120q22-24 74-12 40 6 66-6 22-54 52-72l8-20 12 22q30 20 42 48-6 16-22 12l-26-14q-12 34-28 62l-4 108h-20l-8-86q-46 14-88 2l-4 84h-20l-10-96q-34-10-24-32z"/><path class="mane" d="M232 102q18-48 56-70l6 10q-30 24-46 66z"/><circle cx="306" cy="48" r="4" style="fill:var(--space)"/>`;
const horseArt = tag =>
  art(
    `<ellipse cx="225" cy="306" rx="170" ry="14" style="fill:var(--line)"/><g transform="translate(4 82) scale(.91)">${HORSE_SHAPE}</g>` +
      after(
        0.6,
        `<g class="swing"><path d="M392 92V130" class="line gold"/>${rect(312, 130, 160, 84, 'gold-fill')}<circle cx="392" cy="144" r="5" style="fill:var(--space)"/>${txt(392, 194, tag, 'mid dark huge')}</g>`
      ),
    'A horse with a price tag'
  );

// Real sales from the tracker's public data: [what it was, where and when, price in euro]
const REAL_LOTS = [
  ['A 4-year-old piebald cob gelding', 'Brecon Pony Sale, October 2026', 3008, [950, 3000, 7500]],
  ['A yearling grey Irish Draught part-bred filly', 'Brecon Pony Sale, November 2025', 1696, [600, 1700, 5200]],
  ['A 4-year-old dun Welsh part-bred gelding', 'Brecon Pony Sale, August 2026', 2860, [900, 2900, 8000]]
];
function guessPrice(area) {
  const [what, where, price, guesses] = REAL_LOTS[Math.floor(Math.random() * REAL_LOTS.length)],
    right = guesses.reduce((a, b) => (Math.abs(b - price) < Math.abs(a - price) ? b : a)),
    card = under =>
      `<div class="demo-card"><b>${escapeHtml(what)}</b><span>${escapeHtml(where)}</span>${under}</div>`;
  play(
    area,
    card('<strong>?</strong><span>What did it sell for? Have a guess.</span>'),
    guesses.map(g => [
      euro(g),
      show =>
        show(
          card(
            `<strong class="appear">${euro(price)}</strong><span>${g === right ? 'Spot on. You could be a dealer.' : g > right ? 'You paid too much there.' : 'You would have been outbid.'}</span>`
          )
        )
    ])
  );
}

const ringArt = (dots, middle = '') =>
  art(
    [
      [70, 48],
      [140, 96],
      [215, 146]
    ]
      .map(([rx, ry]) => `<ellipse cx="240" cy="170" rx="${rx}" ry="${ry}" class="line"/>`)
      .join('') +
      txt(240, 178, middle, 'mid big') +
      dots,
    'Dots on three rings around a clock'
  );
const dot = (x, y, name, colour, big) =>
  `<circle cx="${x}" cy="${y}" r="${big ? 20 : 14}" style="fill:var(--${colour});opacity:.25"/><circle cx="${x}" cy="${y}" r="${big ? 11 : 7}" style="fill:var(--${colour})"/>${txt(x, y - (big ? 27 : 21), name, 'mid')}`;
function moveDot(area) {
  // The same dot is moved each time, so you see it slide between the rings
  const places = { 'Due today': [70, 48], 'In two weeks': [140, 96], 'In two months': [215, 146] },
    at = ([rx, ry]) => `translate(${240 + rx * 0.8}px, ${170 - ry * 0.6}px)`;
  play(
    area,
    ringArt(
      `<g class="slide" style="transform:${at(places['In two months'])}">${dot(0, 0, 'Lab report', 'first', true)}</g>`,
      '14:10'
    ),
    Object.keys(places).map(name => [
      name,
      () => (area.querySelector('.slide').style.transform = at(places[name]))
    ])
  );
}

const wave = (x, y, colour) =>
  [10, 26, 44, 30, 52, 22, 36, 14]
    .map(
      (tall, i) =>
        `<rect class="beat" style="fill:var(--${colour});animation-delay:${i * 0.12}s" x="${x + i * 13}" y="${y - tall / 2}" width="6" height="${tall}" rx="3"/>`
    )
    .join('');
const arrow = (x1, y1, x2, y2, look = '') => {
  const a = Math.atan2(y2 - y1, x2 - x1),
    tip = turn => `${x2 - 11 * Math.cos(a + turn)} ${y2 - 11 * Math.sin(a + turn)}`;
  return `<path class="line bright ${look}" d="M${x1} ${y1}L${x2} ${y2}M${tip(0.5)}L${x2} ${y2}L${tip(-0.5)}"/>`;
};
const chip = (x, y, w, top, under, look = '') =>
  rect(x, y, w, under ? 58 : 42, 'outline ' + look) +
  txt(x + w / 2, y + (under ? 25 : 27), top, 'mid strong') +
  (under ? txt(x + w / 2, y + 46, under, 'mid small soft') : '');

// Asks the same code Homebase uses to choose an AI
function whichAI(area) {
  const jobs = {
    'Make a logo': 'Draw a logo for my horse app',
    'Fix a bug': 'Fix the bug in my Java code',
    'Check the news': 'What is the latest news on horse prices',
    'Read my slides': 'Summarise my lecture slides'
  };
  const names = ['ChatGPT', 'Claude', 'Grok', 'Gemini'];
  const picture = (job, ai) =>
    art(
      chip(130, 20, 220, job ? `“${job}”` : 'Pick a job below') +
        names
          .map((n, i) => {
            const x = 6 + i * 119,
              on = n === ai;
            return (
              (on ? after(0, arrow(240, 66, x + 55, 206), 'appear') : '') +
              chip(x, 212, 110, n, on ? 'Gets the job' : AIS[n].job.split(',')[0], on ? 'picked' : '')
            );
          })
          .join(''),
      ai ? `${job} goes to ${ai}` : 'Four AIs waiting for a job'
    );
  play(
    area,
    picture(),
    Object.keys(jobs).map(job => [job, show => show(picture(job, pickAI(jobs[job]).ai))])
  );
}

// A tiny working version of the idea: run each line and watch the memory change
function runC(area) {
  const lines = ['int x = 5;', 'int *p = &x;', '*p = 9;'],
    picture = done =>
      art(
        lines
          .map((l, i) => txt(10, 40 + i * 34, l, 'code' + (i === done - 1 ? ' gold-text' : i < done ? '' : ' soft')))
          .join('') +
          (done > 0
            ? after(
                0,
                rect(300, 170, 130, 90, 'outline picked') +
                  txt(365, 160, 'x', 'mid code') +
                  txt(365, 230, done > 2 ? '9' : '5', 'mid huge' + (done > 2 ? ' gold-text' : ''))
              )
            : '') +
          (done > 1
            ? after(0, rect(60, 170, 130, 90, 'outline') + txt(125, 160, 'p', 'mid code') + '<circle cx="125" cy="215" r="7" style="fill:var(--purple)"/>' + arrow(125, 215, 292, 215)) +
              txt(240, 306, done > 2 ? 'Changing *p changed x, because p points at it.' : 'p does not hold 5. It holds where x lives.', 'mid small')
            : txt(240, 306, done ? 'x is a box in memory with 5 in it.' : 'Run the first line.', 'mid small')),
        'Variables drawn as boxes'
      );
  let done = 0;
  play(area, picture(0), [
    [
      'Run the next line',
      (show, b) => {
        done = done === lines.length ? 0 : done + 1;
        b.textContent = done === lines.length ? 'Start again' : 'Run the next line';
        show(picture(done));
      }
    ]
  ]);
}

function askAloud(area) {
  const card = under => `<div class="demo-card">${under}</div>`,
    q = '<b>What does malloc do, and why do you need free?</b>';
  play(area, card(q + '<span>Say your answer out loud, then check it.</span>'), [
    [
      'Check it',
      show =>
        show(
          card(
            q +
              '<span class="appear">malloc asks for memory while the program is running. free gives it back. Forget it, and the program holds on to memory it no longer needs.</span>'
          )
        )
    ]
  ]);
}

function draftPost(area) {
  const posts = {
    Yardstick:
      'I built Yardstick, an app that works out what a young Irish horse is worth. It uses real auction prices, collected for free every day, and it runs on my phone with no laptop.',
    Homebase:
      'I turned an old iPad into my dashboard. Homebase keeps college, projects and the gym on one screen. It is plain HTML, CSS and JavaScript, with nothing to install.'
  };
  const card = text => `<div class="demo-card post"><b>Draft post</b><span class="${text ? 'appear' : ''}">${text || 'Which project is finished?'}</span></div>`;
  play(
    area,
    card(),
    Object.keys(posts).map(name => [name, show => show(card(posts[name]))])
  );
}

// ----- The demos. line = the big words, more = the small ones, plain = what "Lost me" says,
// ask = how the end screen puts it, if the big words don't suit -----
const DEMOS = {
  'Horse app': {
    name: 'Yardstick',
    scenes: [
      {
        line: 'What is this horse really worth?',
        more: 'Yardstick values young Irish riding horses, from foals to 5-year-olds. I built it for my laptop and my phone.',
        plain: 'You describe a horse. The app tells you a fair price for it, so you don’t pay too much.',
        art: horseArt('€ ?')
      },
      {
        line: 'You have a go. Guess the price.',
        ask: 'What horses really sell for',
        more: 'This is a real horse from a real auction. The app has over 1,000 of these, and checks for new ones every day.',
        plain: 'Tap the price you think the horse sold for. Then you’ll see the real one.',
        art: guessPrice
      },
      {
        line: 'It never guesses what it doesn’t know.',
        more: 'Leave something blank and it counts as “not assessed”. The price comes from rules and real sales, so I can trace every number.',
        plain: 'If you don’t know the horse’s height, the app doesn’t make one up. It just tells you it’s less sure.',
        art: art(
          [
            ['Age', '3 years old', 1],
            ['Breed', 'Irish Draught', 1],
            ['Height', 'Not assessed', 0],
            ['Training', 'Not assessed', 0]
          ]
            .map(([a, b, known], i) =>
              after(
                0.4 + i * 0.7,
                txt(20, 48 + i * 48, a, 'soft') +
                  txt(150, 48 + i * 48, b, known ? 'strong' : 'gold-text') +
                  `<path class="line" d="M20 ${62 + i * 48}H460"/>`
              )
            )
            .join('') +
            txt(20, 270, 'How sure it is', 'soft') +
            rect(20, 286, 440, 16, 'track') +
            `<rect x="20" y="286" width="440" height="16" rx="4" class="gold-fill drop"/>`,
          'Blank answers make the app less sure'
        )
      },
      {
        line: 'The whole thing fits in my pocket.',
        more: 'The hard part was the phone. The Python program behind it is packed inside the app, so it works in a field with no laptop. It costs nothing to run.',
        plain: 'Most apps need a computer somewhere else to do the thinking. This one does its own thinking on the phone.',
        art: art(
          rect(170, 20, 140, 290, 'outline picked') +
            after(0.4, chip(186, 50, 108, 'Screens', 'Flutter')) +
            after(1, chip(186, 126, 108, 'The brain', 'Python')) +
            after(1.6, chip(186, 202, 108, 'Records', 'SQLite')) +
            after(2.4, chip(4, 126, 120, 'Prices', 'Every day') + arrow(128, 155, 164, 155)),
          'The screens, the program and the records are all inside the phone'
        )
      }
    ]
  },
  'Homebase dashboard': {
    name: 'Homebase',
    scenes: [
      {
        line: 'An old iPad that runs my day.',
        more: 'College, projects and the gym on one screen. Everything I’m working on is a dot.',
        plain: 'It’s a to-do list, but drawn like planets around a clock.',
        art: ringArt(
          after(0.4, dot(290, 137, 'Gym', 'green')) +
            after(0.9, dot(120, 121, 'Yardstick', 'purple')) +
            after(1.4, dot(330, 243, 'AI team', 'purple')) +
            after(1.9, dot(70, 260, 'Ideas', 'purple')),
          '14:10'
        )
      },
      {
        line: 'Closer to the middle means sooner.',
        more: 'Change when the lab report is due, and watch where it goes.',
        plain: 'Things I have to do today sit beside the clock. Things that can wait drift away from it.',
        art: moveDot
      },
      {
        line: 'You can talk to it.',
        more: 'The hard part: iPad apps like this one can’t use Safari’s speech tools. So it records you itself, and an AI writes down what you said.',
        plain: 'Apple blocks the easy way to do this, so I found another way around.',
        art: art(
          `<circle cx="80" cy="150" r="58" class="line bright"/>${wave(32, 150, 'blue')}` +
            after(1, arrow(152, 150, 206, 150)) +
            after(1.4, rect(216, 112, 258, 76, 'outline') + txt(345, 144, '“Add lab report to', 'mid') + txt(345, 170, 'C Programming due Friday”', 'mid')) +
            after(2.4, arrow(345, 194, 345, 232) + txt(345, 268, 'Added, due Friday', 'mid strong gold-text')),
          'Speech turned into a task'
        )
      },
      {
        line: 'No server, and nothing to install.',
        more: 'It’s plain HTML, CSS and JavaScript. It still opens with no internet, and my devices share notes through a private file on GitHub.',
        plain: 'My notes stay on my own iPad and laptop, not on some company’s computer. The two copy each other.',
        art: art(
          after(0.2, rect(16, 90, 140, 104, 'outline') + txt(86, 148, 'iPad', 'mid strong')) +
            after(0.6, rect(324, 90, 140, 104, 'outline') + txt(394, 148, 'Laptop', 'mid strong')) +
            after(1.2, chip(170, 236, 140, 'Private file', 'On GitHub', 'picked')) +
            after(1.8, arrow(100, 200, 164, 256) + arrow(380, 200, 316, 256)) +
            txt(240, 40, 'If both changed, the newest one wins', 'mid soft'),
          'An iPad and a laptop sharing one private file'
        )
      }
    ]
  },
  'AI team room': {
    name: 'The AI team',
    scenes: [
      {
        line: 'One boss, and a team of AIs.',
        more: 'I say what I want. The boss splits it up, each one does its part, and the boss signs it off.',
        plain: 'It’s like a group project, except everyone in the group is a different AI.',
        art: art(
          chip(160, 14, 160, 'Gemma', 'The boss', 'picked') +
            [
              ['Priya', 'Planner'],
              ['Dara', 'Designer'],
              ['Cian', 'Coder'],
              ['Rory', 'Reviewer']
            ]
              .map(([who, job], i) =>
                after(0.5 + i * 0.5, arrow(240, 78, 62 + i * 119, 156) + chip(7 + i * 119, 164, 110, who, job))
              )
              .join('') +
            after(3, txt(240, 290, 'And six more', 'mid soft')),
          'The boss hands work to the team'
        )
      },
      {
        line: 'Each job goes to the AI that suits it.',
        more: 'Pick a job and see who gets it. This is the real code choosing.',
        plain: 'Some AIs are better at pictures and some are better at code. This picks one for you.',
        art: whichAI
      },
      {
        line: 'Slow AIs don’t hold up the meeting.',
        more: 'The hard part: free AIs can hang or refuse. After two and a half minutes the meeting moves on without them.',
        plain: 'If someone doesn’t answer, the others don’t sit there waiting.',
        art: art(
          [
            ['Cian', 0.9, 'Answered', 'green'],
            ['Dev', 0.3, 'Too slow, skipped', 'first'],
            ['Rory', 0.7, 'Answered', 'green']
          ]
            .map(([who, , what, colour], i) =>
              after(
                0.3 + i * 1.1,
                txt(20, 74 + i * 80, who, 'strong') +
                  rect(110, 58 + i * 80, 170, 20, 'track') +
                  `<rect x="110" y="${58 + i * 80}" width="170" height="20" rx="4" class="fill" style="fill:var(--${colour});animation-delay:${0.5 + i * 1.1}s"/>` +
                  txt(296, 74 + i * 80, what, 'soft')
              )
            )
            .join(''),
          'Two answered and one was skipped'
        )
      },
      {
        line: 'It makes things that work.',
        more: 'Its first job was a gym tracker, and I use it here. Anything it builds opens in a locked box, so it can’t touch my notes.',
        plain: 'It wrote a small app for me. I keep new ones fenced off, in case the AI got something wrong.',
        art: art(
          rect(60, 30, 360, 270, 'outline dashed') +
            
            after(0.4, txt(240, 84, 'Gym tracker', 'mid strong')) +
            after(0.8, '<path class="line gold draw" d="M110 230L170 206L230 214L290 170L370 138"/>') +
            after(1.6, txt(240, 278, 'Locked in its own box', 'mid small soft')),
          'A small app inside a locked box'
        )
      }
    ]
  },
  'C memory visualiser': {
    name: 'C memory visualiser',
    idea: true,
    scenes: [
      {
        line: 'In C, you can’t see the memory.',
        more: 'Pointers are where people get stuck. This would draw every variable as a box and every pointer as an arrow.',
        plain: 'A program keeps its numbers in boxes. A pointer is a note saying which box to look in.',
        art: art(
          [0, 1, 2, 3, 4]
            .map(i => after(0.2 + i * 0.3, rect(20 + i * 90, 150, 80, 70, 'outline') + txt(60 + i * 90, 194, ['5', '12', '?', '8', '?'][i], 'mid big')))
            .join('') + after(2, '<circle cx="240" cy="60" r="8" style="fill:var(--purple)"/>' + arrow(240, 60, 150, 142) + txt(260, 66, 'p points here', '')),
          'A row of boxes with an arrow pointing at one'
        )
      },
      {
        line: 'Run three lines and watch.',
        ask: 'How pointers work',
        more: 'This small piece works already. The full one would do it for your own code.',
        plain: 'Tap the button. Each tap runs one line, and the boxes change to match.',
        art: runC
      },
      {
        line: 'It’s an idea for now.',
        ask: 'What I’m doing first',
        more: 'Variables and arrays come first, then pointers, then malloc and free. I’m studying C now, so it helps me learn it too.',
        plain: 'I haven’t built it yet. I’m starting with the easy part.',
        art: art(
          ['Variables and arrays', 'Pointers', 'malloc and free']
            .map((t, i) => after(0.3 + i * 0.6, `<circle cx="60" cy="${80 + i * 84}" r="17" class="line bright"/>${txt(60, 86 + i * 84, String(i + 1), 'mid')}${txt(100, 86 + i * 84, t, 'big')}`))
            .join(''),
          'The three steps of the plan'
        )
      }
    ]
  },
  'Oral trainer': {
    name: 'Oral trainer',
    idea: true,
    scenes: [
      {
        line: 'Can you explain your own code?',
        more: 'In an oral review you have to say it out loud. This would ask you the questions first.',
        plain: 'It’s practice for an exam where you talk instead of write.',
        art: art(
          wave(190, 90, 'purple') + after(0.8, txt(240, 180, '“Why did you use a pointer here?”', 'mid big')) + after(2.2, txt(240, 240, 'Eh…', 'mid huge gold-text')),
          'A spoken question, and somebody stuck for an answer'
        )
      },
      {
        line: 'Try one yourself.',
        ask: 'What malloc and free do',
        more: 'Say your answer out loud before you check it. That’s the whole trick.',
        plain: 'If you’ve never written C, just tap “Check it” and read the answer.',
        art: askAloud
      },
      {
        line: 'It’s an idea for now.',
        ask: 'What I’m doing first',
        more: 'A small part of it lives in Homebase already: say “quiz me on C” and it asks a question. Next is deciding the first small version.',
        plain: 'I haven’t built it yet, but the dashboard can already ask me simple questions.',
        art: art(
          after(0.3, rect(40, 60, 250, 56, 'outline') + txt(165, 95, '“Quiz me on C”', 'mid')) +
            after(1.4, rect(190, 160, 250, 56, 'outline picked') + txt(315, 195, 'What is a pointer?', 'mid strong')),
          'Asking for a quiz and getting a question'
        )
      }
    ]
  },
  'LinkedIn helper': {
    name: 'LinkedIn helper',
    idea: true,
    scenes: [
      {
        line: 'I finish things and tell nobody.',
        more: 'When a project is finished, this would write the first draft of a post about it.',
        plain: 'LinkedIn is where companies look for people. This would help me show them what I’ve made.',
        art: art(
          chip(20, 130, 150, 'Finished', 'A project', 'picked') + after(0.8, arrow(178, 159, 292, 159)) + after(1.4, chip(300, 130, 160, 'Draft post', 'Ready to edit')),
          'A finished project becomes a draft post'
        )
      },
      {
        line: 'Pick a project, get a draft.',
        ask: 'What a draft post would look like',
        more: 'These two are examples I wrote in advance, to show what it would give you.',
        plain: 'Tap a project and read the post it would start you off with.',
        art: draftPost
      },
      {
        line: 'It’s an idea for now.',
        ask: 'What I’m doing first',
        more: 'It would only write the draft. I’d still read it, fix it and post it myself.',
        plain: 'I haven’t built it yet. A computer would do the boring first go, and I’d do the rest.',
        art: art(
          ['It writes a draft', 'I fix it', 'I post it']
            .map((t, i) => after(0.3 + i * 0.6, `<circle cx="60" cy="${80 + i * 84}" r="17" class="line bright"/>${txt(60, 86 + i * 84, String(i + 1), 'mid')}${txt(100, 86 + i * 84, t, 'big')}`))
            .join(''),
          'Three steps: draft, fix, post'
        )
      }
    ]
  }
};

// ----- A demo made from the note, for a project added later -----
const bare = s =>
  s
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[*`_#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
function demoFromNote(title) {
  const note = db.notes[title],
    tasks = tasksIn(title),
    intro = note.text
      .split('\n')
      .map(l => l.trim())
      .find(l => l && !/^(#|- |\d+\. |```|\||>)/.test(l) && !/^what it does:?$/i.test(l)),
    scenes = [];
  const list = (items, ticked) =>
    art(
      items
        .slice(0, 5)
        .map((t, i) =>
          after(
            0.3 + i * 0.5,
            `<circle cx="34" cy="${50 + i * 56}" r="11" class="line bright"${ticked ? ' style="fill:var(--green)"' : ''}/>` +
              txt(62, 56 + i * 56, short(firstUpper(bare(t.text)), 38), '')
          )
        )
        .join(''),
      items.map(t => bare(t.text)).join(', ')
    );
  const done = tasks.filter(t => t.done),
    left = tasks.filter(t => !t.done);
  scenes.push({
    line: title,
    more: intro ? short(bare(intro), 200) : 'One of my projects.',
    art: ringArt(after(0.4, dot(330, 110, short(title, 24), 'purple', true)))
  });
  if (done.length) scenes.push({ line: 'What’s done so far', more: `${plural(done.length, 'step')} finished.`, art: list(done, true) });
  if (left.length) scenes.push({ line: 'What’s next', more: `${plural(left.length, 'step')} to go.`, art: list(left) });
  return { name: title, idea: (note.stage || 'Idea') === 'Idea' && !note.app, scenes };
}
const demoFor = title => (Object.hasOwn(DEMOS, title) ? DEMOS[title] : demoFromNote(title));
const demoTitles = () =>
  inFolder('Projects')
    .filter(t => !db.notes[t].parent && !NO_DEMO.includes(t))
    // The ones that are built go first
    .sort((a, b) => !!demoFor(a).idea - !!demoFor(b).idea || Object.hasOwn(DEMOS, b) - Object.hasOwn(DEMOS, a));
const hasDemo = title => demoTitles().includes(title);
// "yardstick" or "horse app" both find the Horse app
function findDemo(said) {
  const s = said.toLowerCase().replace(/^(my|the) /, ''),
    list = demoTitles(),
    hit = f => list.find(t => f(t.toLowerCase()) || f(demoFor(t).name.toLowerCase()));
  return hit(n => n === s) || (s.length > 2 && hit(n => n.includes(s))) || null;
}

// ----- The pages -----
function drawDemo(view, title) {
  if (title && db.notes[title]) return playDemo(view, title);
  view.append(
    h(
      'div',
      { className: 'page' },
      h('button', { className: 'quiet', onclick: () => go('area', 'Projects') }, '‹ Projects'),
      h('h1', null, 'Show a visitor'),
      soft('Pick a project and hand over the iPad. Each demo takes 60 seconds.'),
      h(
        'div',
        { className: 'demo-list' },
        ...demoTitles().map(t => {
          const d = demoFor(t);
          return h(
            'button',
            { onclick: () => go('demo', t) },
            h('b', null, d.name),
            h('span', null, d.idea ? 'An idea, not built yet' : d.scenes[0].line === d.name ? 'Made from your note' : d.scenes[0].line)
          );
        })
      )
    )
  );
}

function playDemo(view, title) {
  const demo = demoFor(title),
    each = DEMO_LENGTH / demo.scenes.length,
    lost = [];
  let at = 0,
    spent = 0, // seconds into this scene
    paused = false,
    holdUntil = 0,
    last = Date.now();

  const bars = demo.scenes.map(() => h('i')),
    left = h('span', { className: 'demo-left' }),
    stage = h('div', { className: 'demo-stage' }),
    acts = h('div', { className: 'demo-acts' }),
    root = h(
      'div',
      { className: 'demo' },
      h('div', { className: 'demo-bar' }, ...bars.map(b => h('span', null, b))),
      h('div', { className: 'demo-top' }, h('button', { className: 'quiet', onclick: () => go('demo') }, '‹ Stop'), left),
      stage,
      acts
    );
  const button = (name, look, onclick) => h('button', { className: look, onclick }, name);

  function drawBars() {
    bars.forEach((b, i) => (b.style.transform = `scaleX(${i < at ? 1 : i > at ? 0 : Math.min(1, spent / each)})`));
    const s = Math.max(0, Math.ceil(DEMO_LENGTH - at * each - spent));
    left.textContent = at >= demo.scenes.length ? '' : paused ? 'Clock stopped' : `${Math.floor(s / 60)}:${pad(s % 60)} left`;
  }
  function next() {
    at++;
    spent = 0;
    paused = false;
    holdUntil = 0;
    at < demo.scenes.length ? scene() : theEnd();
    drawBars();
  }
  function scene() {
    const s = demo.scenes[at],
      more = h('p', { 'aria-live': 'polite' }, s.more),
      picture = h('div', { className: 'demo-art' });
    if (typeof s.art === 'string') picture.innerHTML = s.art;
    else {
      s.art(picture);
      // Somebody playing with it gets time to see what happens
      picture.onclick = e => e.target.closest('button') && (holdUntil = Date.now() + 6000);
    }
    stage.replaceChildren(
      h(
        'div',
        { className: 'demo-words' },
        h('span', { className: 'demo-name' }, demo.name + (demo.idea ? ', an idea' : '')),
        h('h1', null, s.line),
        more
      ),
      picture
    );
    acts.replaceChildren(
      button('Got it', 'yes', next),
      s.plain
        ? button('Lost me', 'no', () => {
            paused = true;
            more.textContent = s.plain;
            more.className = 'plainer';
            acts.replaceChildren(
              button('Got it now', 'yes', next),
              button('Still lost', 'no', () => {
                lost.push(s.ask || s.line);
                next();
              })
            );
            drawBars();
          })
        : ''
    );
  }
  function theEnd() {
    const list = demoTitles(),
      after = list.length > 1 ? list[(list.indexOf(title) + 1) % list.length] : null;
    stage.replaceChildren(
      h(
        'div',
        { className: 'demo-words end' },
        h('h1', null, `That’s ${demo.name}.`),
        ...(lost.length
          ? [h('p', null, 'Ask me about:'), h('ul', null, ...lost.map(l => h('li', null, l)))]
          : [h('p', null, 'Any questions, just ask me.')])
      )
    );
    acts.replaceChildren(
      after ? button(`Next: ${demoFor(after).name}`, 'yes', () => go('demo', after)) : '',
      button('Play it again', 'plain', draw),
      button('All demos', 'plain', () => go('demo'))
    );
  }
  function tick() {
    if (!root.isConnected) return clearInterval(timer);
    const now = Date.now(),
      gone = Math.min(0.3, (now - last) / 1000); // a locked iPad doesn't use up the minute
    last = now;
    if (at >= demo.scenes.length || paused || now < holdUntil) return;
    spent += gone;
    if (spent >= each) next();
    else drawBars();
  }
  view.append(root);
  scene();
  drawBars();
  const timer = setInterval(tick, 100);
}
