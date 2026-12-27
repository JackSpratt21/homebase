// How the team keeps itself honest on a project: short lines everyone can use in an answer, real web pages
// for the researcher and the fact checker, Pixel trying the finished page, and what broke going straight
// back to be fixed. Pixel runs the page on this device, so testing uses no messages.
'use strict';

const FIXES = 2; // times the team fixes its own work before it asks me
const ASKS_MOST = 2; // questions between teammates on one project, because each one is a message

/* ----- How each role works. Goes with their brief, which I can still change ----- */
const CRAFT = {
  Boss: 'Think about what I am really after, not only the words I used. Judge by evidence: a test that was run beats an opinion.',
  Planner: 'Give an order of work, and for each step how anyone could tell it is done. Name the riskiest step and put it first.',
  Researcher: 'Look for the strongest case against the obvious answer too. Give dates, because old advice goes stale. Say what you could not find.',
  'Fact checker': 'Go claim by claim: true, false or unproven, and what shows it. Check the numbers and dates first. Unproven is a fine answer.',
  Designer: 'Phone first, then bigger screens. Give real sizes, spacing and colours with enough contrast. Say what each screen looks like when it is empty, busy or has gone wrong.',
  Artist: 'One clear idea for each picture. Say the size, the colours and what it must not show. Prefer pictures that can be drawn in SVG or CSS.',
  Coder: 'Handle empty boxes, silly input and a second tap on every button. Use names that say what things are. Keep working parts working when you change something.',
  'Second coder': 'Follow the code line by line with a normal case, an empty case and a strange case. Only call something a bug when you can say what triggers it.',
  Reviewer: 'Hold the work against what I asked for, one thing at a time. Put what matters most first, and leave taste out of it.',
  'Security checker': 'Look at what goes in, what is stored, what is sent out and what is put on the page as HTML. Rank each problem by the harm it could really do.',
  Writer: 'Say the useful thing first. Short words, real names, no sales talk. Never claim something the work does not do.',
  'Systems architect': 'Name the parts, what each one owns and how they talk to each other. Pick the simplest shape that works, and say what would break it.',
  'Data analyst': 'Give the figure, where it came from and how sure it is. Say what the numbers do not show. Put anything worth charting in a small table.',
  Tester: 'Try it the way a real person in a hurry would, then try to break it. Say exactly how to make each problem happen.'
};
const craftOf = role => (CRAFT[role] ? `\nHow you work: ${CRAFT[role]}` : '');

/* ----- Lines anyone can put in an answer, which Homebase understands ----- */
const LINE_RULES = `Lines you can use, each on its own line and never inside code:
CHALLENGE: their role | what looks wrong in their work, and how you know
ASK: their role | one question, only if you can't do your part without the answer
IDEA: something good that is outside what I asked for. Don't build it
SURE: high, medium or low | what that rests on. Always finish with this one`;
const CHECK_RULES = `Under the verdict, one line for each thing I asked for, and be honest, because I check:
CHECK: what I asked for | yes, partly or no | how you know
Then one last line:
SURE: high, medium or low | what that rests on
A CHALLENGE line from the team has to be settled: say who was right and why. If you can't tell, say so.`;
const MARK_LINE = /^[^\w\n]*(CHALLENGE|ASK|IDEA|SURE|CHECK)\s*:\s*(.+)$/gim;
// The words around the code, because code can have lines like these too
function wordsOf(text) {
  const p = findPage(text);
  return (p ? p.verdict : text).replace(/```[\s\S]*?(?:```|$)/g, '');
}
const withoutMarks = text => text.replace(MARK_LINE, '').replace(/\n{3,}/g, '\n\n').trim();
function marksIn(text) {
  const out = { challenges: [], asks: [], ideas: [], checks: [], sure: null };
  for (const [, kind, rest] of wordsOf(text || '').matchAll(MARK_LINE)) {
    const [a, b = '', c = ''] = rest.replace(/[*_`]+/g, '').split('|').map(x => x.trim()),
      type = kind.toUpperCase();
    if (type === 'IDEA') out.ideas.push(rest.replace(/[*_`]+/g, '').trim());
    else if (type === 'CHALLENGE') b && out.challenges.push({ to: a, text: b });
    else if (type === 'ASK') b && out.asks.push({ to: a, text: b });
    else if (type === 'SURE') out.sure = { level: (a.match(/high|medium|low/i) || [''])[0].toLowerCase(), why: b };
    else if (/^(yes|partly|no)\b/i.test(b)) out.checks.push({ what: a, is: b.match(/^\w+/)[0].toLowerCase(), why: c });
  }
  if (out.sure && !out.sure.level) out.sure = null;
  return out;
}
const roleCalled = who => {
  const name = who.replace(/^the\s+/i, '').toLowerCase();
  return [db.boss, ...db.agents].find(a => a.name.toLowerCase() === name || personOf(a).toLowerCase() === name);
};

/* ----- One teammate asking another. The answer comes before the next turn ----- */
function askTeammate(job, step) {
  if (step.kind || step.fix) return;
  for (const { to, text } of marksIn(step.out).asks) {
    const a = roleCalled(to);
    if ((job.asked || 0) >= ASKS_MOST || !a || a === db.boss || a.name === step.agent || !jobDoes(aiFor(a), job)) continue;
    const round = (step.round ?? job.steps.indexOf(step)) + 0.5,
      next = job.steps.findIndex(s => (s.round ?? 0) > round),
      turn = { agent: a.name, ai: aiFor(a), task: `Answer the ${step.agent}'s question: ${text}`, from: step.agent, out: '', round };
    job.steps.splice(next < 0 ? job.steps.length : next, 0, turn);
    job.asked = (job.asked || 0) + 1;
    logJob(job, `${step.agent} asked the ${a.name}: ${text}`);
  }
}

/* ----- Real pages for the researcher and the fact checker ----- */
const LOOKS_UP = ['Researcher', 'Fact checker'];
const cleanLink = u => {
  try {
    const x = new URL(u.replace(/[.,;:!?'"*\])>]+$/, ''));
    // DuckDuckGo wraps every result in a link of its own
    const inside = /(^|\.)duckduckgo\.com$/.test(x.hostname) && x.searchParams.get('uddg');
    return inside ? cleanLink(inside) : x.href;
  } catch (e) {
    return '';
  }
};
const sameLink = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
const pagesIn = text => {
  const seen = new Set();
  return (wordsOf(text).match(/https?:\/\/[^\s<>|`]+/g) || []).map(cleanLink).filter(u => u && !seen.has(sameLink(u)) && seen.add(sameLink(u)));
};
const SEARCH_PAGE = /(^|\.)(duckduckgo\.com|bing\.com|news\.google\.com|google\.com)$/;
const openedIn = answer =>
  (answer.urlContextMetadata?.urlMetadata || []).filter(m => m.urlRetrievalStatus === 'URL_RETRIEVAL_STATUS_SUCCESS').map(m => m.retrievedUrl || '').filter(Boolean);
// Only Gemini can open pages for free. Anyone else is given what it found
const canLook = step => LOOKS_UP.includes(step.agent) && brain() === 'Gemini';

async function findPages(about, signal) {
  const q = encodeURIComponent([...keyWords(about)].slice(0, 9).join(' ') || short(about, 80)),
    search = askGemini(
      `Open these three search pages:\nhttps://html.duckduckgo.com/html/?q=${q}\nhttps://www.bing.com/search?format=rss&q=${q}\nhttps://news.google.com/rss/search?q=${q}&hl=en-IE&gl=IE&ceid=IE:en\n\nPick up to 6 results that would help most with this: ${short(about, 400)}\nPrefer the original source over people writing about it. One per line and nothing else: title | the full address exactly as it is on the page`,
      signal,
      { tools: [{ urlContext: {} }], whole: true, perModel: 25000, models: QUICK }
    ).then(r => (openedIn(r).length ? pagesIn(r.text).filter(u => !SEARCH_PAGE.test(new URL(u).hostname)).slice(0, 6) : [])),
    wiki = getJson(
      `https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrlimit=2&prop=extracts&explaintext=1&exintro=1&exlimit=2&gsrsearch=${q}`,
      signal
    ).then(j =>
      Object.values(j.query?.pages || {}).map(p => ({ url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, text: (p.extract || '').slice(0, 1500) }))
    ),
    [found, known] = await Promise.allSettled([search, wiki]);
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
  return { urls: found.value || [], wiki: (known.value || []).filter(w => w.text) };
}
// An answer, and for these two which pages were really opened for it
async function answerFor(step, signal, ai, job) {
  const prompt = messageFor(step, job);
  // Read as it's written, so a long page isn't mistaken for a stuck one
  const writing = orCan(ai) ? undefined : { onText: () => {}, perModel: 110000, silence: 110000 };
  if (!canLook(step)) return { text: await ask(prompt, signal, ai, JOB_TURN, writing) };
  const { urls, wiki } = await findPages(`${step.task} ${short(job.goal, 200)}`, signal),
    rules = `\n\nRules for this one: open the pages below and any others whose address you are sure of, and answer from what they say. Put the page's full address straight after each claim. If no page you opened shows it, write [unchecked] after it. Never write an address you did not open.${urls.length ? `\n\nOpen these:\n${urls.join('\n')}` : ''}${wiki.length ? `\n\nAlready opened for you:\n${wiki.map(w => `${w.url}\n${w.text}`).join('\n\n')}` : ''}`;
  let text = '',
    opened = [];
  if (!orCan(ai))
    try {
      const r = await ask(prompt + rules, signal, ai, JOB_TURN, { tools: [{ urlContext: {} }], whole: true });
      text = r.text;
      opened = openedIn(r);
    } catch (e) {
      if (signal.aborted || e.late || e.busy) throw e;
    }
  if (!text) text = await ask(prompt + rules.replace('open the pages below and any others whose address you are sure of, and answer', 'you can only see the pages given here, so answer'), signal, ai, JOB_TURN, writing);
  const real = new Set([...opened, ...wiki.map(w => w.url)].map(sameLink));
  return { text, links: pagesIn(text).map(url => ({ url, ok: real.has(sameLink(url)) })) };
}
// Answers I paste in have links too. Nobody has opened those yet
const linksOf = s => s.links || (LOOKS_UP.includes(s.agent) && s.out ? pagesIn(s.out).map(url => ({ url, ok: false })) : []);
const linkNote = s => {
  const all = linksOf(s),
    list = ok => all.filter(l => l.ok === ok).map(l => l.url).join(' ');
  return all.length ? `\n(Pages really opened: ${list(true) || 'none'}. Not opened, so don't rely on them or link to them: ${list(false) || 'none'})` : '';
};
let openingLinks = false;
async function checkLinks(step) {
  const id = db.job.id,
    at = db.job.steps.indexOf(step),
    links = linksOf(step);
  if (openingLinks) return;
  openingLinks = true;
  draw(true);
  try {
    const r = await askGemini(`Open each of these pages. For each, write its address and a few words on what it is.\n${links.slice(0, 15).map(l => l.url).join('\n')}`, new AbortController().signal, {
        tools: [{ urlContext: {} }],
        whole: true,
        perModel: 40000,
        models: QUICK
      }),
      real = new Set(openedIn(r).map(sameLink)),
      job = [db.job, ...db.jobs].find(j => j && j.id === id),
      s = job && job.steps[at];
    if (s) {
      s.links = links.map(l => ({ ...l, ok: l.ok || real.has(sameLink(l.url)), tried: true }));
      save();
    }
  } catch (e) {
    say(e.message);
  }
  openingLinks = false;
  draw(true);
}
function linkList(s) {
  const links = linksOf(s),
    row = l => h('li', null, h('a', { href: l.url, target: '_blank', rel: 'noopener' }, short(l.url.replace(/^https?:\/\/(www\.)?/, ''), 70)), h('i', null, l.ok ? ' opened' : l.tried ? " wouldn't open" : ' not opened'));
  if (!links.length) return null;
  const left = links.some(l => !l.ok && !l.tried);
  return h(
    'div',
    { className: 'pages-read' },
    h('p', { className: 'soft' }, `${links.filter(l => l.ok).length} of ${plural(links.length, 'page')} really opened.${left ? ' Treat the rest as unchecked.' : ''}`),
    h('ul', null, ...links.map(row)),
    left && brain() === 'Gemini' ? h('button', { className: 'quiet', disabled: openingLinks, onclick: () => checkLinks(s) }, openingLinks ? 'Opening them' : 'Check the rest') : null
  );
}

/* ----- Pixel tries the page ----- */
// Runs inside the page, after bridge(). It waits to be told, then presses and types like a clumsy person.
function pokePage() {
  const tell = m => parent.postMessage({ homebase: true, ...m }, '*'),
    rest = ms => new Promise(done => setTimeout(done, ms)),
    label = el => (el.innerText || el.value || el.getAttribute('aria-label') || el.title || el.placeholder || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40),
    seen = el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !el.disabled && getComputedStyle(el).visibility !== 'hidden';
    },
    all = q => [...document.querySelectorAll(q)].filter(seen);
  window.alert = window.print = () => {};
  window.confirm = () => true;
  window.prompt = () => 'Test';
  window.open = () => null;
  // A form with nothing listening would swap the page for an empty one
  addEventListener('submit', e => e.preventDefault());
  const press = async (list, most) => {
    let n = 0;
    for (const done = new Set(); n < most; n++) {
      const el = list().find(x => !done.has(x));
      if (!el) break;
      done.add(el);
      tell({ doing: `after pressing "${label(el)}"` });
      el.click();
      await rest(50);
    }
    return n;
  };
  const buttons = () => all('button, input[type=button], input[type=submit], [role=button], [onclick], input[type=checkbox], input[type=radio], summary');
  const wide = () => Math.round(document.documentElement.scrollWidth - innerWidth);
  const run = async () => {
    const wideAt = wide(),
      links = [...document.querySelectorAll('a[href]')],
      dead = links
        .map(a => a.getAttribute('href').trim())
        .filter(x => x !== '#' && x !== '' && !/^([a-z]+:|\/\/)/i.test(x))
        .filter(x => !(x[0] === '#' && (document.getElementById(decodeURIComponent(x.slice(1))) || document.getElementsByName(x.slice(1)).length || /^#\//.test(x)))),
      pictures = [...document.images].filter(i => i.complete && !i.naturalWidth && i.getAttribute('src')).length;
    let pressed = await press(buttons, 25),
      typed = 0;
    const odd = { number: '-1', range: '', date: '2020-02-29', email: 'a@b.c', tel: '000', url: 'https://x.y', time: '23:59', color: '#ff0000' };
    for (const el of all('input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), textarea').slice(0, 15)) {
      tell({ doing: `after typing in "${label(el)}"` });
      el.focus();
      const value = el.type in odd ? odd[el.type] : 'Zoë O\'Brien <b>"100%"</b> 🐎 ' + 'long '.repeat(30);
      if (value) el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      typed++;
    }
    for (const el of all('select').slice(0, 8)) {
      tell({ doing: `after changing "${el.name || el.id || 'a list'}"` });
      el.selectedIndex = el.options.length - 1;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    pressed += await press(buttons, 25);
    tell({ doing: 'after pressing keys' });
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', ' ', 'Enter', 'Escape']) (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await rest(400);
    tell({ tried: { pressed, typed, wide: Math.max(wideAt, wide()), dead: [...new Set(dead)].slice(0, 5), pictures, gone: !document.body.innerText.trim() && !document.querySelector('canvas,svg,img,input,button,video') } });
  };
  addEventListener('message', e => e.source === parent && e.data && e.data.poke && run().catch(err => tell({ tried: { stopped: String(err) } })));
}
const putFirst = (html, script) => {
  const top = `<script>${script}</` + 'script>',
    head = html.match(/<head[^>]*>|<html[^>]*>/i);
  return head ? html.replace(head[0], () => head[0] + top) : top + html;
};
// Opens the page the size of a phone and gives back what happened. poke false only opens it
function openForTest(html, data, poke, signal) {
  return new Promise((done, stop) => {
    const frame = h('iframe', { title: 'Being tested', className: 'test-frame', tabIndex: -1 }),
      got = { errors: [], data, ready: false, tried: null };
    let doing = 'as it opened';
    const end = () => {
      clearTimeout(late);
      removeEventListener('message', hear);
      signal.removeEventListener('abort', quit);
      frame.remove();
      done(got);
    };
    const quit = () => {
      end();
      stop(new DOMException('Stopped', 'AbortError'));
    };
    const hear = e => {
      if (e.source !== frame.contentWindow || !e.data || !e.data.homebase) return;
      const m = e.data;
      if (m.data) got.data = m.data;
      if (m.doing) doing = m.doing;
      if (m.error && got.errors.length < 5) {
        const text = `${String(m.error).slice(0, 260)} (${doing})`;
        if (!got.errors.some(x => x.startsWith(String(m.error).slice(0, 260)))) got.errors.push(text);
      }
      if (m.ready) {
        if (got.ready) return end(); // it loaded itself again, so that's as far as this goes
        got.ready = true;
        got.blank = m.blank;
        if (!poke || m.blank) setTimeout(end, 200);
        else frame.contentWindow.postMessage({ poke: true }, '*');
      }
      if (m.tried) {
        got.tried = m.tried;
        end();
      }
    };
    const late = setTimeout(end, poke ? 40000 : 12000);
    addEventListener('message', hear);
    signal.addEventListener('abort', quit);
    frame.setAttribute('sandbox', 'allow-scripts allow-forms');
    frame.srcdoc = putFirst(html, `(${bridge})(${JSON.stringify(data).replace(/</g, '\\u003c')});(${pokePage})()`);
    document.body.append(frame);
  });
}
const marked = new Map(); // working it out again for a long page is slow on the iPad
const pageMark = html => {
  if (marked.has(html)) return marked.get(html);
  let n = 5381;
  for (let i = 0; i < html.length; i++) n = ((n * 33) ^ html.charCodeAt(i)) >>> 0;
  if (marked.size > 40) marked.clear();
  marked.set(html, n.toString(36) + html.length.toString(36));
  return marked.get(html);
};
async function tryOut(html, signal) {
  const first = await openForTest(html, {}, true, signal),
    t = first.tried || {},
    problems = [...first.errors],
    notes = [],
    did = [];
  if (!first.ready) problems.push('The page never finished loading');
  else if (first.blank) problems.push('The page opened with nothing on it');
  else {
    did.push('opened it at the size of a phone');
    if (t.pressed) did.push(`pressed ${plural(t.pressed, 'button')}`);
    if (t.typed) did.push(`typed awkward things in ${plural(t.typed, 'box').replace('boxs', 'boxes')}`);
    if (t.wide > 8) problems.push(`On a phone (390 wide) the page is ${t.wide} pixels too wide, so it scrolls sideways`);
    if ((t.dead || []).length) problems.push(`Links that go nowhere: ${t.dead.join(', ')}`);
    if (t.pictures && !problems.some(x => x.startsWith('Could not load'))) problems.push(`${plural(t.pictures, 'picture')} did not load`);
    if (t.gone) problems.push('After pressing everything the page was left with nothing on it');
    if (!first.tried) notes.push('Pixel could not press everything, because the page loaded itself again or ran out of time.');
    if (Object.keys(first.data).length) {
      const again = await openForTest(html, first.data, false, signal);
      did.push('closed it and opened it again with what it had saved');
      if (again.errors.length || again.blank || !again.ready) problems.push(`Opened again with its saved data, it breaks: ${again.errors[0] || 'nothing shows'}`);
    }
  }
  return { at: Date.now(), of: pageMark(html), problems: problems.slice(0, 6), notes, did };
}

/* ----- After the last turn: test it, and send what broke back to be fixed ----- */
// Something to open was asked for, so writing about it isn't an answer
const mustOpen = job => job.type !== 'answer' && (!!job.makes || job.type === 'homebase' || (/\b(?:web ?site|web ?page|web ?app|app|game|dashboard|tracker|calculator|tool|quiz|timer|portfolio)\b/i.test(job.goal) && !/^\W*(?:please\s+)?(?:write|explain|compare|research|review|summari[sz]e|find|list|plan)\b/i.test(job.goal)));
let testing = ''; // the id of the project Pixel is on
const testOf = job => {
  const { html } = jobPage(job);
  return html && (job.tests || []).find(t => t.of === pageMark(html));
};
const checksOf = job => {
  for (const s of [...job.steps].reverse()) {
    const c = s.out && s.kind !== 'plan' ? marksIn(s.out).checks : [];
    if (c.length) return c;
  }
  return [];
};
const needsTest = job => !!job && !openStep(job) && job.type !== 'answer' && !!jobPage(job).html && !testOf(job);
function problemsWith(job) {
  const page = jobPage(job),
    t = testOf(job);
  return [
    ...(page.cut ? ['The newest page was cut off before the end. Make it shorter, but whole'] : []),
    ...((t && t.problems) || []),
    ...checksOf(job)
      .filter(c => c.is === 'no')
      .map(c => `Missing: ${c.what}${c.why ? ` (${c.why})` : ''}`)
  ];
}
function askForFix(job, problems) {
  const coder = db.agents.find(a => a.name === 'Coder'),
    own = coder && jobDoes(aiFor(coder), job),
    last = Math.max(...job.steps.map((s, i) => s.round ?? i)),
    who = own ? { agent: 'Coder', ai: aiFor(coder) } : { agent: 'Boss', ai: aiFor(db.boss), kind: 'review' };
  job.steps.push({ ...who, [own ? 'task' : 'ask']: `Fix what the test found: ${problems.join('. ')}`, fix: problems, out: '', round: last + 1 });
  job.fixes = (job.fixes || 0) + 1;
  logJob(job, `Tester sent it back to be fixed: ${problems[0]}`);
  save();
}
let pixelFree = Promise.resolve(); // Pixel tests one page at a time, because the iPad is slow
async function inTurn(work) {
  const before = pixelFree;
  let done;
  pixelFree = new Promise(ok => (done = ok));
  try {
    await before;
    return await work();
  } finally {
    done();
  }
}
// True when there's another turn to do
async function checkWork(signal, id) {
  const start = anyJob(id),
    first = jobPage(start);
  if (start.type === 'answer') return false;
  if (!first.html) {
    // They wrote about it instead of making it, or the end was missing. The boss is asked for the page itself, twice at most
    if ((!first.cut && !mustOpen(start)) || (start.fixes || 0) >= FIXES) return false;
    start.steps.push({ agent: 'Boss', ai: aiFor(db.boss), kind: 'review', ask: `${first.cut ? 'The page was cut off before the end, so it will not open. Make it shorter, but whole.' : 'There is no page in what you gave me, only writing about it.'} Give me the finished thing now as one complete HTML file that I can open and use.`, out: '', round: Math.max(...start.steps.map((s, i) => s.round ?? i)) + 1 });
    start.fixes = (start.fixes || 0) + 1;
    logJob(start, first.cut ? 'The page was cut off, so it went back to the boss' : 'There was no page to open, so it went back to the boss');
    save();
    return jobDoes(currentStep(start).ai, start);
  }
  if (!testOf(start)) {
    const there = await inTurn(async () => {
      if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
      if (!anyJob(id)) return false;
      testing = id;
      say('Pixel is trying it out.');
      if (route().page === 'team' && db.job && db.job.id === id && !editingAgent) draw(true);
      officeMoved();
      const t = await tryOut(jobPage(anyJob(id)).html, signal),
        job = anyJob(id);
      if (!job) return false;
      job.tests = [...(job.tests || []), t].slice(-6);
      logJob(job, `Tester tried it: ${t.problems.length ? plural(t.problems.length, 'problem') : 'nothing broke'}`);
      save();
      return true;
    }).finally(() => testing === id && (testing = ''));
    if (!there) return false;
  }
  const job = anyJob(id),
    problems = problemsWith(job);
  if (!problems.length || (job.fixes || 0) >= FIXES) return false;
  askForFix(job, problems);
  return jobDoes(currentStep(job).ai, job);
}
const fixMessage = (step, job) =>
  `You are the ${step.agent} on a team made of different AIs. ${agentOf(step)?.brief || ''}${craftOf(step.agent)}\n\nThe whole job: ${job.goal}\n\nThe page as it is now:\n\n\`\`\`html\n${jobPage(job).html}\n\`\`\`\n\nIt was opened and tried for real, and this is what is wrong:\n${step.fix.map(x => `- ${x}`).join('\n')}\n\nFind the cause of each one and fix it, without breaking or removing anything that works.\n\n${houseRules(job)}\n\nStart with one or two short, plain sentences on what was wrong and what you changed. ${CHECK_RULES}\n\nThen the whole fixed page as one complete HTML file in a single html code block, with every line written out.\n\n${TEXT_ONLY}`;

/* ----- Things worth knowing before they become a problem. Worked out from what's saved ----- */
function warningsOf(job) {
  const done = job.steps.filter(s => s.out && s.kind !== 'plan'),
    out = [];
  for (const s of done) {
    const { sure, challenges } = marksIn(s.out),
      settled = done.some(x => x.kind === 'review' && done.indexOf(x) > done.indexOf(s));
    if (sure && sure.level === 'low' && !settled) out.push(`The ${s.agent} isn't sure of their part${sure.why ? `: ${sure.why}` : '.'}`);
    if (!settled) for (const c of challenges) out.push(`The ${s.agent} thinks something is wrong in what the ${c.to} did: ${c.text}`);
    const links = linksOf(s);
    if (links.length && !links.some(l => l.ok)) out.push(`Nobody has opened any of the pages the ${s.agent} gave.`);
  }
  for (const s of job.steps) if (s.skipped && ['Security checker', 'Reviewer', 'Fact checker'].includes(s.agent)) out.push(`The ${s.agent} was skipped, so nobody did that check.`);
  if ((job.fixes || 0) >= FIXES && problemsWith(job).length) out.push(`It was fixed ${FIXES} times and still has a problem.`);
  return [...new Set(out)];
}

/* ----- On the project's page ----- */
const sureTag = text => {
  const { sure } = marksIn(text);
  return sure ? h('span', { className: `sure ${sure.level}`, title: sure.why }, `${sure.level === 'high' ? 'sure' : sure.level === 'medium' ? 'fairly sure' : 'not sure'}`) : null;
};
function warningBox(job) {
  const all = warningsOf(job);
  return all.length ? h('div', { className: 'warnings' }, h('h2', null, 'Worth knowing'), ...all.slice(0, 5).map(x => h('p', null, x))) : null;
}
async function testNow() {
  if (isWorkingOn(db.job)) return say('They are still working on it. Wait for that first.');
  await runTeam();
}
function testBox(job) {
  const t = testOf(job);
  if (testing === job.id) return h('div', { className: 'test-box' }, h('h2', null, "Pixel's test"), h('p', { className: 'working' }, 'Pixel is pressing everything'));
  if (!t) return h('div', { className: 'test-box' }, h('h2', null, "Pixel's test"), soft('This version has not been tested yet. It uses no messages.'), h('button', { className: 'quiet', onclick: testNow }, 'Test it'));
  const problems = problemsWith(job),
    fixes = job.fixes || 0;
  return h(
    'div',
    { className: `test-box ${t.problems.length ? 'bad' : 'good'}` },
    h('h2', null, t.problems.length ? 'Pixel found a problem' : 'Pixel found nothing broken'),
    t.did.length ? soft(`Pixel ${t.did.join(', ').replace(/, ([^,]*)$/, ' and $1')}. This really ran, on ${t.at ? shortDate(dayKey(new Date(t.at))) : 'this device'}.`) : null,
    ...t.problems.map(x => h('p', null, x)),
    ...t.notes.map(soft),
    fixes ? soft(`The team has already fixed it ${fixes === 1 ? 'once' : `${fixes} times`} because of a test.`) : null,
    problems.length && !isWorkingOn(job)
      ? h(
          'button',
          {
            className: 'solid',
            onclick: () => {
              askForFix(job, problems);
              carryOn();
            }
          },
          'Send it back to be fixed'
        )
      : null
  );
}
function checkBox(job) {
  const checks = checksOf(job);
  if (!checks.length) return null;
  return h(
    'div',
    { className: 'asked-for' },
    h('h2', null, 'What you asked for'),
    ...checks.map(c => h('p', { className: c.is }, h('b', null, c.is === 'yes' ? 'Done' : c.is === 'no' ? 'Missing' : 'Partly'), ` ${c.what}`, c.why ? h('i', null, ` ${c.why}`) : null)),
    soft("This is Gemma's view from reading the work. Only Pixel's test above really ran it.")
  );
}
