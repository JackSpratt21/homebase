// Changing something that's finished, without making it worse. A change is made as edits to the page they have,
// so whatever isn't mentioned stays exactly as it was. Then Homebase looks at what came back: did it go in, did
// anything disappear, does it look any different. That's free. Rory checks it against what I asked for, which is
// one short message. Every version is kept, and one that breaks is put back by itself.
'use strict';

/* ----- Versions. v on a turn says which version it was for, onto which one that started from ----- */
const SENT_BACK = /^(?:The page was cut off before the end|There is no page in what you gave me)/; // asked by Homebase, not by me
const startsVersion = s => s.kind === 'review' && !!s.ask && !s.fix && !s.again && !SENT_BACK.test(s.ask);
// Projects from before this get their numbers here, so they have a way back too
function numberVersions(job) {
  let now = 0;
  for (const s of job.steps) {
    if (s.v === undefined) {
      if (startsVersion(s)) s.onto = now++;
      s.v = now;
    }
    now = s.v;
  }
  return job.steps;
}
const newestV = job => Math.max(...numberVersions(job).map(s => s.v));
const pageOfV = (job, v) => {
  for (const s of [...numberVersions(job)].reverse()) {
    const p = s.v === v && s.out && s.kind !== 'plan' && findPage(s.out);
    if (p && !p.cut) return p.html;
  }
  return '';
};
const askOfV = (job, v) => (numberVersions(job).find(s => s.v === v && startsVersion(s)) || {}).ask || '';
const allV = job => [...new Set(numberVersions(job).map(s => s.v))].filter(v => pageOfV(job, v));
function versionInUse(job) {
  const s = [...numberVersions(job)].reverse().find(x => x.out && !x.undone && x.kind !== 'plan' && (findPage(x.out) || {}).html);
  return s ? s.v : 0;
}
// The versions a version was built on, and itself
function builtOn(job, v) {
  const line = new Set([0]);
  while (v > 0 && !line.has(v)) {
    line.add(v);
    v = (numberVersions(job).find(s => s.v === v && s.onto !== undefined) || {}).onto ?? v - 1;
  }
  return line;
}
function useVersion(job, v) {
  const line = builtOn(job, v);
  for (const s of job.steps) {
    if (line.has(s.v)) delete s.undone;
    else s.undone = true;
  }
  if (job.delivered) delete job.delivered.left;
}
// What I asked for since it was first finished and is in the page now. Without this the next change could undo it
function changesIn(job, but) {
  const line = builtOn(job, versionInUse(job));
  return allV(job).filter(v => v && v !== but && line.has(v)).map(v => askOfV(job, v)).filter(Boolean);
}

/* ----- What they're asked ----- */
const LOOKS = /\b(?:ui|ux|design|look(?:s|ing)?|layout|interface|style|styling|visuals?|appearance)\b/i;
const BETTER = /\b(?:improv\w*|better|nicer|redesign\w*|modern|professional|polish\w*|cleaner|overhaul|restyle|fresh\w*|ugly|boring|bland|bad|poor|prettier)\b/i;
const wantsNewLook = ask => LOOKS.test(ask) && BETTER.test(ask);
const DESIGN_RULES = `What a better design means here. Every line has to be true of the page when you're done:
- The layout changes, not only the colours: what matters most on each screen is the biggest thing and comes first.
- There are three or four text sizes, clearly different, and body text is at least 16px.
- Every gap is a multiple of 8px. Things that belong together sit closer than things that don't.
- One accent colour, only on what can be pressed or needs attention. Text is easy to read on its background.
- Everything you press is at least 44px high and looks pressable. The main button on a screen stands out from the rest.
- Lists are easy to scan: the name first and strongest, the details quieter, all lined up.
- It fits a phone (390 wide), an iPad (768 and 1024) and a PC, and uses the extra width instead of stretching.
- Empty screens say what to do next. No emoji as icons, no rainbow gradients, no glow, no box inside a box.
Rewrite the whole stylesheet, and change the HTML wherever the layout needs it. All the features and the words stay.`;
// Rory's eight, from the team's handbook. Pixel measures the rest
const RORY_ASKS = `- Is it clear in five seconds what the page is for? No, if three headings of the same size compete.
- Is the main thing to press obvious? No, if four buttons look equally important.
- Are things that belong together side by side? No, if a save button sits between two other sections.
- Do warnings and errors say what happened in plain words? No, if it only says "Error 403".
- Does every button say what it does? No, if it only says "Continue".
- Does what matters come before the details? No, if decoration fills the first screen.
- Do buttons that delete look different, and ask first? No, if Delete looks like Save.
- Do the pictures belong to what they're beside? No, if it's a robot beside a job form.`;
const EDIT_RULES = `How to give me the change: as edits to the page above, not as a new page. Whatever you don't mention stays as it is. Put all of them in one code block, like this:

\`\`\`
<<<<<<< FIND
lines copied exactly from the page, enough of them to be in it only once
=======
the lines that go there instead
>>>>>>> END
\`\`\`

- Do as many as it needs, and do every part of the change: the HTML, the CSS and the JavaScript.
- Copy the FIND lines letter for letter, and keep them short. To add something, find the line beside it and give that line back with the new part.
- To change the look of the whole page, give all of its CSS again, once, between <<<<<<< STYLE and >>>>>>> END. It takes the place of everything in the style tags, so it has to cover every class the page uses.
- Never write "the rest stays the same" inside an edit.
- If I only asked a question and nothing should change, answer it and write NOCHANGE on a line of its own.`;
const EDITS_ONLY = 'How to answer: reply only with text in this chat, all in one message that I can copy. No images, files, canvases or artifacts.';

function changeMessage(step, job) {
  const look = wantsNewLook(step.ask || ''),
    role = db.agents.find(a => a.name === (look ? 'Designer' : 'Coder')) || db.boss,
    about = `${job.goal} ${step.ask || ''}`,
    before = changesIn(job, step.fix ? undefined : step.v),
    wanted = step.fix
      ? `It was opened and checked, and this is what is wrong:\n${step.fix.map(x => `- ${x}`).join('\n')}\n\nFind the cause of each one and fix it.`
      : `The change I want now, in my words:\n${step.ask}\n\nWork out what I'm really after and do all of it, so I'd see the difference as soon as I open it. If it needs facts about me or the world, use only the ones given here. Don't make any up, and say what is missing.${look ? `\n\n${DESIGN_RULES}` : ''}`;
  return `You are the ${role === db.boss ? 'boss' : role.name} on a team made of different AIs, and you're changing a page that is finished and in use.${craftOf(role.name)}${learnedFor(role.name, about)}\n\nWhat the page is for: ${job.goal}${before.length ? `\n\nI asked for these after it was finished. They're in the page, so keep them:\n${before.map(x => `- ${short(x, 400)}`).join('\n')}` : ''}${step.fix ? '' : rememberedFor(step.ask) + filesPrompt(about, 30000)}\n\nThe page as it is now:\n\n\`\`\`html\n${jobPage(job).html}\n\`\`\`${outsideSince(job)}\n\n${wanted}\n\nEverything that works now has to work afterwards. Keep the same names in localStorage, so what I saved is still there.${step.again ? `\n\nYour last try was not used: ${step.again} Do it again from the page above.` : ''}\n\n${houseRules(job)}\n\nStart with one to three short, plain sentences on what is different now. ${CHECK_RULES}\n\n${EDIT_RULES}\n\n${EDITS_ONLY}`;
}
// Somebody who didn't make it says if it's really there
const checkMessage = (step, job) =>
  `You are the Reviewer on a team made of different AIs.${craftOf('Reviewer')}\n\nSomebody else on the team just changed this page. You didn't make it, so don't take their word for anything.\n\nWhat the page is for: ${job.goal}\n\nThe change I asked for, in my words:\n${step.about}\n\nThe page after the change:\n\n\`\`\`html\n${jobPage(job).html}\n\`\`\`\n\n${aboutMe(jobWords(job)).trim()}\n\nFind each thing I asked for in the code. One line for each, five at most, and nothing else:\nCHECK: what I asked for | yes, partly or no | what in the page shows it\n\nSay no only when it isn't there, doesn't work, or is made up. Things I didn't ask for don't count, and neither does taste.${wantsNewLook(step.about) ? `\n\nI asked for a better look, so go through these too, and give a line only to the ones where the answer is no. Leave out any that don't apply:\n${RORY_ASKS}` : ''}\n\nThen one last line:\nSURE: high, medium or low | what that rests on`;

/* ----- Putting the edits in ----- */
const EDIT = /^[ \t]*<{5,}[ \t]*FIND[^\n]*\n([\s\S]*?)^[ \t]*={5,}[ \t]*\n([\s\S]*?)^[ \t]*>{5,}[^\n]*$/gm;
const NEW_STYLE = /^[ \t]*<{5,}[ \t]*STYLE[^\n]*\n([\s\S]*?)^[ \t]*>{5,}[^\n]*$/gm;
const bareLines = t => t.replace(/^\s*\n|\s+$/g, '');
// Where the lines are in the page. Spaces at the ends of lines don't matter
function placesOf(page, find) {
  const out = [];
  for (let at = page.indexOf(find); at >= 0 && out.length < 2; at = page.indexOf(find, at + 1)) out.push([at, at + find.length]);
  if (out.length) return out;
  const want = find.split('\n').map(x => x.trim()).filter(Boolean),
    lines = [];
  let at = 0;
  for (const raw of page.split('\n')) {
    if (raw.trim()) lines.push({ text: raw.trim(), from: at, to: at + raw.length });
    at += raw.length + 1;
  }
  for (let i = 0; want.length && i + want.length <= lines.length && out.length < 2; i++)
    if (want.every((x, n) => lines[i + n].text === x)) out.push([lines[i].from, lines[i + want.length - 1].to]);
  return out;
}
function putIn(page, text) {
  const styles = [...text.matchAll(NEW_STYLE)].map(m => m[1].replace(/^\s*<\/?style[^>]*>\s*$/gim, '').trim()),
    edits = [...text.replace(NEW_STYLE, '').matchAll(EDIT)].map(m => [bareLines(m[1]), bareLines(m[2])]),
    wrong = [];
  let at = 0;
  for (const [find, put] of edits) {
    const places = find.trim() ? placesOf(page, find) : [];
    if (places.length === 1) page = page.slice(0, places[0][0]) + put + page.slice(places[0][1]);
    else wrong.push(`${places.length ? 'these lines are in the page more than once' : 'these lines are not in the page'}: ${short(find, 160)}`);
  }
  if (styles.length) {
    const all = styles.join('\n\n');
    if (/<style[^>]*>[\s\S]*?<\/style>/i.test(page)) page = page.replace(/(<style[^>]*>)[\s\S]*?(<\/style>)/gi, (_, a, b) => `${a}\n${at++ ? '' : `${all}\n`}${b}`);
    else page = page.replace(/<\/head>|<body/i, x => `<style>\n${all}\n</style>\n${x}`);
  }
  return { page, count: edits.length + styles.length, wrong, open: (text.match(/^[ \t]*<{5,}[ \t]*(?:FIND|STYLE)/gm) || []).length > edits.length + styles.length };
}

/* ----- What came back, looked at without asking anybody ----- */
const namesIn = (html, re) => new Set([...html.matchAll(re)].map(m => m[1] || m[2]));
const SAVED_AS = /localStorage\.(?:getItem|setItem)\(\s*['"`]([^'"`$]+)['"`]/g,
  PARTS_OF_IT = /\bfunction\s+([\w$]+)|\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|[\w$]+\s*=>)/g;
const TAKES_OUT = /\b(?:remov\w*|delet\w*|get rid|take (?:out|away|off)|without|simpl\w*|shorter|fewer|less|clear out|strip|start (?:again|over)|from scratch|cut)\b/i;
function whatWent(before, after, ask) {
  if (TAKES_OUT.test(ask)) return '';
  const went = re => {
      const now = namesIn(after, re),
        was = [...namesIn(before, re)];
      return { was, gone: was.filter(x => !now.has(x)) };
    },
    // The name can still be there, only written another way
    saved = went(SAVED_AS).gone.filter(k => !after.includes(k)),
    does = went(PARTS_OF_IT);
  if (saved.length) return `It no longer reads what I saved as ${saved.slice(0, 3).join(', ')}, so that would be lost.`;
  if (does.gone.length >= 3 && does.gone.length > does.was.length * 0.25) return `Working parts of the page disappeared: ${does.gone.slice(0, 8).join(', ')}.`;
  // The look can get shorter without anything going missing
  const size = html => html.replace(/<style[\s\S]*?<\/style>/gi, '').length;
  if (size(after) < size(before) * 0.65) return 'More than a third of the page disappeared.';
  return '';
}
const looksIn = html => {
  const out = new Set();
  for (const [, css] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi))
    for (const [, who, how] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g))
      for (const one of how.split(';')) if (one.trim()) out.add(`${who.trim()} ${one}`.replace(/\s+/g, ' '));
  for (const m of html.matchAll(/\b(?:class|style)\s*=\s*["']([^"']+)["']/gi)) out.add(m[1].trim());
  return out;
};
// How much of the look is new, from 0 to 1
function lookChanged(before, after) {
  const was = looksIn(before),
    now = looksIn(after);
  return now.size ? [...now].filter(x => !was.has(x)).length / now.size : 0;
}

// Turns an answer into the whole page with the change in it. When it can't be used, missed says why
function takeChange(job, step, text) {
  const before = !step.outside && (step.fix || (step.kind === 'review' && step.ask)) && job.type !== 'answer' && jobPage(job).html;
  if (!before) return text;
  const got = putIn(before, text),
    whole = !got.count && findPage(text),
    words = (whole ? whole.verdict : text.replace(NEW_STYLE, '').replace(EDIT, '').replace(/^[ \t]*<{5,}[ \t]*(?:FIND|STYLE)[\s\S]*$/m, '')).replace(/```[\s\S]*?(?:```|$)/g, '').trim(),
    miss = why => {
      step.missed = why;
      return words || 'Nothing that could be used.';
    };
  delete step.missed;
  if (!got.count && !whole && /^\W*NOCHANGE\W*$/m.test(text)) return words.replace(/^\W*NOCHANGE\W*$/m, '').trim() || 'Nothing had to change.';
  if (got.open || (whole && whole.cut)) return miss('It was cut off before the end. Give fewer and shorter edits.');
  if (!got.count && !whole) return miss('There were no edits in it, only writing about the change.');
  if (got.wrong.length) return miss(`Some edits did not fit. ${got.wrong.slice(0, 4).join('. ')}.`);
  const after = whole ? whole.html : got.page,
    went = whatWent(before, after, `${step.ask || ''} ${(step.fix || []).join(' ')}`);
  if (after.replace(/\s+/g, '') === before.replace(/\s+/g, '')) return miss('The page came back exactly the same.');
  if (went) return miss(went);
  // Better than nothing once they've been told, so this only sends it back the first time
  if (!step.fix && !step.again && wantsNewLook(step.ask) && lookChanged(before, after) < 0.3) return miss('It looked nearly the same as before. I asked for a better design, so the layout, the sizes and the spacing have to be clearly different.');
  return `${words}\n\n\`\`\`html\n${after}\n\`\`\``;
}

/* ----- What happens next. These say true when there's another turn ----- */
const lastDone = job => [...job.steps].reverse().find(s => s.out && !s.outside);
const nextRound = job => Math.max(...job.steps.map((s, i) => s.round ?? i)) + 1;
function tryAgain(job) {
  const s = lastDone(job);
  if (!s || !s.missed || s.undone || (job.fixes || 0) >= FIXES) return false;
  const { agent, ai, kind, task, ask, fix, v } = s;
  job.steps.push(JSON.parse(JSON.stringify({ agent, ai, kind, task, ask, fix, v, again: s.missed, out: '', round: nextRound(job) })));
  job.fixes = (job.fixes || 0) + 1;
  logJob(job, `The change wasn't used, so it went back. ${s.missed}`);
  save();
  return true;
}
function askRory(job) {
  const v = newestV(job),
    rory = db.agents.find(a => a.name === 'Reviewer'),
    asked = v && versionInUse(job) === v && askOfV(job, v);
  if (!asked || !rory || job.steps.some(s => s.v === v && s.check) || !jobDoes(aiFor(rory), job)) return false;
  job.steps.push({ agent: 'Reviewer', ai: aiFor(rory), task: 'Check the change against what was asked for', check: true, about: asked, v, out: '', round: nextRound(job) });
  save();
  return true;
}
// It's still broken after its fixes, in a way the one before wasn't. Then the one before is what I get
function putBackIfWorse(job) {
  const v = versionInUse(job),
    t = testOf(job),
    onto = (numberVersions(job).find(s => s.v === v && s.onto !== undefined) || {}).onto,
    was = onto === undefined ? '' : pageOfV(job, onto),
    old = was && (job.tests || []).find(x => x.of === pageMark(was));
  if (!old || !t || t.problems.length <= old.problems.length) return false;
  useVersion(job, onto);
  job.putBack = { v, why: t.problems[0] };
  logJob(job, `The change broke it, so the version before is back. ${t.problems[0]}`);
  save();
  return true;
}
const didntChange = job => {
  const s = lastDone(job);
  return job.putBack ? job.putBack.why : s && s.missed && !s.undone && !pageOfV(job, s.v) ? s.missed : '';
};

/* ----- On the project's page ----- */
function changeNews(job) {
  if (isWorkingOn(job)) return null;
  const why = didntChange(job),
    v = job.putBack ? job.putBack.v : newestV(job),
    ask = askOfV(job, v);
  if (!why || !ask) return null;
  return h(
    'div',
    { className: 'warnings' },
    h('h2', null, "Your last change didn't work"),
    h('p', null, `You asked: ${short(ask, 200)}`),
    h('p', null, job.putBack ? `It broke something, so you have the version from before it. ${why}` : `Nothing was changed, so this is the version from before. ${why.replace(/^Some edits did not fit.*$/, "What they sent back didn't fit the page.").replace(/ (?:Give fewer|I asked for).*$/, '')}`),
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid', onclick: () => askBoss(ask) }, 'Try it again'),
      job.putBack ? h('button', { className: 'quiet', onclick: () => pickVersion(job, v) }, 'Use the new one anyway') : null
    )
  );
}
function pickVersion(job, v) {
  if (isWorkingOn(job)) return say('They are still working on it. Wait for that first.');
  useVersion(job, v);
  delete job.putBack;
  logJob(job, `You went to ${v ? `the version with: ${askOfV(job, v)}` : 'the first version'}`);
  save();
  draw(true);
  say('Done. The other versions are still here, and what you saved in it is too.');
}
function versionsBox(job) {
  const all = allV(job),
    now = versionInUse(job);
  if (all.length < 2) return null;
  return h(
    'div',
    { id: 'versions' },
    h('h2', null, 'Every version'),
    soft('If a change made it worse, go back. The next change starts from the one you use.'),
    ...[...all].reverse().map(v =>
      h(
        'div',
        { className: 'past-row' },
        h('p', { className: 'past' }, h('b', null, `Version ${all.indexOf(v) + 1}`), h('span', { className: 'soft' }, ` · ${v === all[0] ? 'the first one' : short(askOfV(job, v), 140)}`)),
        v === now ? h('span', { className: 'soft' }, 'In use') : h('button', { className: 'quiet', onclick: () => pickVersion(job, v) }, 'Use this one')
      )
    )
  );
}
