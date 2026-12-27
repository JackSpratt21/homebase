// Runs the things the AI team makes, so there is nothing to set up.
// They run in a sandboxed frame. They can't read my notes or the Gemini key, and each one keeps its own data.
'use strict';

/* What a job can be. The first one is the usual. */
const KINDS = {
  app: 'Its own app or website',
  homebase: 'Something for Homebase',
  answer: 'A written answer'
};
const PAGE_RULES =
  "it is one HTML file with its CSS and JavaScript inside, and it works on a phone, a tablet and a PC just by opening it. Use plain JavaScript, with no React, npm or build tools, unless the job asks for them. Keep the user's data in localStorage. A link to another site is a normal <a href> with the full https:// address, never a guessed address or a placeholder. Never say something was tested unless you really ran it.";
const KEY_RULES =
  "Only if it cannot work without an API key, read it with localStorage.getItem('key:NAME'), where NAME is the service, and show a small box to paste it in when it is missing. Never write a real or made-up key in the code. The boss then adds a line to the verdict for each one, like this: KEY: NAME | https://where-to-get-one";
// Jobs about me (a portfolio, CV or LinkedIn post) get my real projects, so the team doesn't make them up
const PROJECT_LINKS = {
  'Homebase dashboard': 'https://jackspratt21.github.io/homebase/ (code: https://github.com/JackSpratt21/homebase)'
};
function aboutMe(goal) {
  if (!/\b(portfolio|my projects|cv|resume|résumé|linkedin|about me|showcase|personal (site|website)|personali[sz]\w*|my (\w+ )?(skills?|experience|background|strengths)|(towards?|suits?|fits?|match(es)?) me|internships?)\b/i.test(goal))
    return '';
  const list = inFolder('Projects')
    .filter(t => !db.notes[t].parent && !db.notes[t].app && db.notes[t].stage !== 'Idea')
    .map(t => {
      const text = db.notes[t].text
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/\n## To do[\s\S]*$/, '')
        .replace(/^- \[[ x]\] .*$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 1200);
      return `### ${t}${PROJECT_LINKS[t] ? `\nLink: ${PROJECT_LINKS[t]}` : ''}\n${text}`;
    });
  return list.length
    ? `\n\nMy real projects. Use these, with their real names, details and links, and don't invent others. Only say I have a skill if it shows in them. Every project link must go to the real link given here or open a section on the same page, never to another page of the site:\n\n${list.join('\n\n')}${db.settings.name ? `\n\nMy name: ${db.settings.name}` : ''}\nMy GitHub: https://github.com/JackSpratt21`
    : '';
}
// The changes I asked for count too. "Personalise it to me" was no use when only the first words were read
const jobWords = job => [job.goal || '', ...job.steps.filter(s => s.kind === 'review' && s.ask && !s.undone).map(s => s.ask)].join('\n');
const houseRules = job =>
  aboutMe(jobWords(job)).trimStart() + (aboutMe(jobWords(job)) ? '\n\n' : '') +
  houseRulesOnly(job);
const houseRulesOnly = job =>
  job.type === 'answer'
    ? 'House rules: this is a written job, so there is nothing to build. Use plain words. Never say something was checked unless you really checked it.'
    : job.type === 'homebase'
      ? `House rules: this is a new part for Homebase, my dashboard, which has a warm near-black background (#1a1815), bone text (#ece6da), softer text (#b0a797), square-cornered buttons (4px) in amber (#e2a65e) with dark writing, and the font Hanken Grotesk. Make it work on its own page first, so ${PAGE_RULES} ${KEY_RULES}`
      : `House rules: ${job.type === 'app' ? 'this is its own app, not part of anything else, so' : 'if this job makes something to use, like a website, app, tool or game,'} ${PAGE_RULES} ${KEY_RULES}`;

/* ----- API keys for the things the team makes. Kept with the Gemini key, so never in notes, backups or the file ----- */
const KEY_LINE = /^[^\w\n]*KEY:\s*([^|\n*`]+?)\s*[*`]*(?:\|\s*<?(https:\/\/[^\s>]+)>?)?[^\w\n]*$/gm;
const appId = owner => owner.appId || (owner.appId = Math.random().toString(36).slice(2, 12));
const keysFor = owner => (keys.apps || {})[owner.appId] || {};
function setAppKeys(owner, values) {
  const id = appId(owner);
  keys.apps = { ...keys.apps, [id]: Object.fromEntries(Object.entries(values).filter(([, v]) => v)) };
  saveKeys();
  save();
}
/* Which keys a page needs, from its code and from the boss's KEY lines */
function keysNeeded(html, verdict = '') {
  const need = new Map();
  for (const m of html.matchAll(/['"`]key:([^'"`$]{1,40})['"`]/g)) need.set(m[1].trim(), '');
  for (const m of verdict.matchAll(KEY_LINE)) {
    const same = [...need.keys()].find(k => k.toLowerCase() === m[1].toLowerCase());
    need.set(same || m[1], m[2] || '');
  }
  return [...need].map(([name, url]) => ({ name, url }));
}
function keyBox(html, owner, done) {
  const links = owner.keyLinks || {},
    need = keysNeeded(html).map(k => ({ ...k, url: k.url || links[k.name] })),
    have = keysFor(owner);
  if (!need.length) return null;
  const boxes = need.map(k => [
    k,
    h('input', {
      type: 'password',
      autocomplete: 'off',
      value: have[k.name] || '',
      placeholder: 'Paste the key'
    })
  ]);
  const missing = need.some(k => !have[k.name]);
  return h(
    'form',
    {
      className: 'key-box',
      onsubmit: e => {
        e.preventDefault();
        setAppKeys(owner, {
          ...have,
          ...Object.fromEntries(boxes.map(([k, box]) => [k.name, box.value.trim()]))
        });
        done();
        say('Key saved on this device.');
      }
    },
    h('h2', null, missing ? 'It needs a key to work' : 'Its keys'),
    h(
      'div',
      { className: 'form one' },
      ...boxes.map(([k, box]) =>
        h(
          'div',
          null,
          h('label', null, `${k.name} key`, box),
          k.url
            ? h(
                'p',
                { className: 'soft' },
                h('a', { href: k.url, target: '_blank', rel: 'noopener' }, `Get your ${k.name} key`)
              )
            : null
        )
      )
    ),
    soft(
      'It stays on this device, and is left out of backups and the file. The page can use it, so make a free key just for this and leave billing off.'
    ),
    h('button', { className: missing ? 'solid' : 'quiet' }, 'Save the key')
  );
}
/* Forget keys whose job or note is gone */
function tidyKeys() {
  const used = new Set([db.job, ...db.jobs, ...Object.values(db.notes)].map(x => x && x.appId));
  const left = Object.entries(keys.apps || {}).filter(([id]) => used.has(id));
  if (left.length !== Object.keys(keys.apps || {}).length) {
    keys.apps = Object.fromEntries(left);
    saveKeys();
  }
}

/* Finds a whole web page in an answer. cut is true when the end is missing. */
function findPage(text) {
  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start < 0) return null;
  const rest = text.slice(start),
    end = rest.toLowerCase().lastIndexOf('</html>');
  return end < 0
    ? { html: '', cut: true, verdict: text.slice(0, start) }
    : { html: rest.slice(0, end + 7), cut: false, verdict: text.slice(0, start) + rest.slice(end + 7) };
}
const verdictOf = text => {
  const p = findPage(text);
  return p
    ? p.verdict
        .replace(/```(\w+)?/g, '')
        .replace(KEY_LINE, '')
        .replace(MARK_LINE, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : withoutMarks(text);
};
/* The newest complete page in a job, and whether a newer one was cut off */
function jobPage(job) {
  let cut = false;
  for (const s of [...job.steps].reverse()) {
    const p = s.out && !s.undone && s.kind !== 'plan' && findPage(s.out);
    if (p && !p.cut) return { html: p.html, cut };
    if (p) cut = true;
  }
  return { html: '', cut };
}

/* Goes at the top of the page. A sandboxed frame has no storage of its own, so this passes it to Homebase. */
function bridge(data) {
  const tell = m => parent.postMessage({ homebase: true, ...m }, '*');
  const store = (start, keep) => {
    const all = new Map(Object.entries(start)),
      save = () => keep && tell({ data: Object.fromEntries(all) });
    const api = {
      getItem: k => (all.has(String(k)) ? all.get(String(k)) : null),
      setItem: (k, v) => {
        all.set(String(k), String(v));
        save();
      },
      removeItem: k => {
        all.delete(String(k));
        save();
      },
      clear: () => {
        all.clear();
        save();
      },
      key: i => [...all.keys()][i] ?? null
    };
    return new Proxy(api, {
      get: (o, k) => (k === 'length' ? all.size : k in o ? o[k] : all.get(k)),
      set: (o, k, v) => {
        o.setItem(k, v);
        return true;
      },
      deleteProperty: (o, k) => {
        o.removeItem(k);
        return true;
      },
      has: (o, k) => k in o || all.has(k),
      ownKeys: () => [...all.keys()],
      getOwnPropertyDescriptor: (o, k) =>
        all.has(k) ? { value: all.get(k), writable: true, enumerable: true, configurable: true } : undefined
    });
  };
  Object.defineProperty(window, 'localStorage', { value: store(data, true), configurable: true });
  Object.defineProperty(window, 'sessionStorage', { value: store({}, false), configurable: true });
  addEventListener(
    'error',
    e => tell({ error: e.message || `Could not load ${e.target.src || e.target.href || 'a file'}` }),
    true
  );
  addEventListener('unhandledrejection', e =>
    tell({ error: String((e.reason && e.reason.message) || e.reason) })
  );
  // The page runs inside Homebase, so a link to another page of it (like projects.html, / or "")
  // would load Homebase in the frame. Links within the page scroll, outside links open a new tab,
  // and anything else says it isn't there.
  const toast = text => {
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText =
      'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);max-width:90%;padding:10px 16px;' +
      'background:#222;color:#fff;font:15px sans-serif;border-radius:6px;z-index:2147483647';
    document.body.append(t);
    setTimeout(() => t.remove(), 3500);
  };
  // Outside links are left for the browser to open, in a new tab. Most sites refuse to load inside a frame.
  // This listens first (true), because a link on a card often stops the click going any further.
  const outside = href =>
    /^https?:\/\//i.test(href)
      ? href
      : /^\/\/[^/]/.test(href)
        ? 'https:' + href
        : /^(www\.|([\w-]+\.)+(com|ie|org|net|io|co|eu|uk|dev|ai|jobs)(?=[/?#]|$))/i.test(href)
          ? 'https://' + href
          : '';
  addEventListener(
    'click',
    e => {
      const a = e.target.closest && e.target.closest('a[href]'),
        to = a && outside(a.getAttribute('href').trim());
      if (!to) return;
      a.href = to;
      a.target = '_blank';
      a.rel = 'noopener';
    },
    true
  );
  addEventListener(
    'click',
    e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented) return;
      const href = a.getAttribute('href').trim();
      if (/^(mailto|tel|data|blob|javascript):/i.test(href) || a.hasAttribute('download') || outside(href)) return;
      e.preventDefault();
      if (href.startsWith('#')) {
        const id = decodeURIComponent(href.slice(1)),
          to = id ? document.getElementById(id) || document.querySelector(`[name="${CSS.escape(id)}"]`) : null;
        if (to) to.scrollIntoView({ behavior: 'smooth' });
        else if (!id) scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      toast("That link goes to a page that isn't part of this app yet.");
    },
    false
  );
  addEventListener('load', () =>
    setTimeout(
      () =>
        tell({
          ready: true,
          wide: Math.round(document.documentElement.scrollWidth - innerWidth),
          blank:
            !document.body.innerText.trim() && !document.querySelector('canvas,svg,img,input,button,video')
        }),
      300
    )
  );
}

/* owner is the job or note the page belongs to. Its data is kept in owner.appData. */
function runPage(html, owner, onCheck) {
  const frame = h('iframe', { title: 'What the team made' }),
    data = JSON.stringify({
      ...owner.appData,
      ...Object.fromEntries(Object.entries(keysFor(owner)).map(([k, v]) => ['key:' + k, v]))
    }).replace(/</g, '\\u003c');
  // escape-sandbox is for the sites it links to. Without it they open with their storage blocked, and many break.
  frame.setAttribute(
    'sandbox',
    'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads'
  );
  const errors = [];
  let ready = false;
  const report = text => onCheck && onCheck(text, errors);
  const hear = e => {
    if (!frame.isConnected) return removeEventListener('message', hear);
    if (e.source !== frame.contentWindow || !e.data || !e.data.homebase) return;
    if (e.data.data) {
      // a page can ask for its key itself, so keep those with the other keys
      const all = Object.entries(e.data.data),
        mine = all.filter(([k]) => k.startsWith('key:')).map(([k, v]) => [k.slice(4), v]);
      owner.appData = Object.fromEntries(all.filter(([k]) => !k.startsWith('key:')));
      if (JSON.stringify(Object.fromEntries(mine)) !== JSON.stringify(keysFor(owner)))
        setAppKeys(owner, Object.fromEntries(mine));
      save();
    }
    if (e.data.error && errors.length < 5) errors.push(String(e.data.error).slice(0, 300));
    if (e.data.ready) {
      ready = true;
      if (e.data.blank) errors.push('The page opened but there was nothing on it.');
    }
    if (e.data.error || e.data.ready)
      report(
        errors.length
          ? `It has a problem: ${errors[0]}`
          : ready
            ? 'It opened with no errors. Try it properly yourself before you rely on it.'
            : ''
      );
  };
  addEventListener('message', hear);
  setTimeout(() => {
    if (frame.isConnected && !ready) {
      errors.push('The page did not finish loading.');
      report('It did not finish loading.');
    }
  }, 10000);
  const top = `<script>(${bridge})(${data})</` + 'script>',
    head = html.match(/<head[^>]*>|<html[^>]*>/i);
  frame.srcdoc = head ? html.replace(head[0], () => head[0] + top) : top + html;
  return frame;
}

// #solo/Title shows only the app, in a window of its own.
// #app/Title opens a saved one, #app on its own opens the one from the current job
function drawApp(view, title) {
  const mine = title && title.startsWith('own/') ? ownById(title.slice(4)) : null, // something they made in their own time
    owner = mine || (title ? db.notes[title] : db.job),
    html = owner && (mine ? ownHtml(mine) : title ? owner.app : jobPage(owner).html),
    back = () => (mine ? ownOpen(mine) : title ? go(OWN_APP ? 'note' : 'orbit', title) : go('team'));
  if (!html)
    return view.append(
      h(
        'div',
        { className: 'page' },
        h('h1', null, 'Nothing to open here'),
        h('button', { className: 'solid', onclick: () => go('home') }, 'Home')
      )
    );
  const name = mine ? mine.title : title || owner.goal,
    own = route().page === 'solo';
  if (own) document.title = name;
  view.append(
    h(
      'div',
      { className: 'app' },
      own
        ? null
        : h(
            'div',
            { className: 'app-bar' },
            h('button', { className: 'quiet', onclick: back }, OWN_APP || mine ? '‹ Back' : '‹ Homebase'),
            h('b', null, short(name, 40)),
            h(
              'span',
              { className: 'row' },
              title && !mine && !navigator.standalone
                ? h(
                    'button',
                    {
                      className: 'quiet',
                      onclick: () => window.open('#solo/' + encodeURIComponent(title), '_blank')
                    },
                    'Own window'
                  )
                : null,
              h('button', { className: 'quiet', onclick: () => sendPage(name, html) }, 'Get the file')
            )
          ),
      runPage(html, owner)
    )
  );
}
/* The page as a normal file, to send to a phone or put online */
async function sendPage(name, html) {
  const file = new File(
    [html],
    `${
      cleanTitle(name)
        .slice(0, 40)
        .replace(/[^\w -]/g, '') || 'page'
    }.html`,
    { type: 'text/html' }
  );
  if (
    navigator.canShare &&
    navigator.canShare({ files: [file] }) &&
    matchMedia('(pointer: coarse)').matches
  ) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
