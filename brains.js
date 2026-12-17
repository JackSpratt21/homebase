// Free AIs that Homebase can talk to by itself, so you don't have to copy and paste.
// The Gemini key is kept apart from everything else and is never put in a backup.
'use strict';

const MODELS = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite'
];
let keys = { use: '', gemini: '', pc: '', all: false };
try {
  keys = { ...keys, ...JSON.parse(localStorage.getItem('homebase-keys')) };
} catch (e) {
  /* none saved yet */
}
function saveKeys() {
  try {
    localStorage.setItem('homebase-keys', JSON.stringify(keys));
  } catch (e) {
    say('This browser would not save the key.');
  }
}
const brain = () =>
  keys.use === 'Gemini' && keys.gemini ? 'Gemini' : keys.use === 'My PC' && keys.pc ? 'My PC' : '';
// Gemini only does the jobs that are meant for Gemini, unless you let it do everyone's.
// A model on the PC has no jobs of its own, so it does them all.
const doesItself = ai => !!brain() && (brain() === 'My PC' || keys.all || ai === 'Gemini');

const wait = (ms, signal) =>
  new Promise((done, stop) => {
    const t = setTimeout(done, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      stop(new DOMException('Stopped', 'AbortError'));
    });
  });

async function askGemini(prompt, signal) {
  let busy = false;
  for (const model of MODELS) {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys.gemini },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: Array.isArray(prompt) ? prompt : [{ text: prompt }] }]
        })
      }
    );
    if (r.ok) {
      const j = await r.json(),
        parts = j.candidates?.[0]?.content?.parts || [],
        text = parts
          .filter(p => !p.thought)
          .map(p => p.text || '')
          .join('')
          .trim();
      if (!text) throw new Error('Gemini sent back an empty answer. Try again.');
      return text;
    }
    const why = (await r.json().catch(() => ({}))).error?.message || '';
    if (r.status === 401 || r.status === 403 || /api key/i.test(why))
      throw new Error('Gemini did not accept the key. Check it in settings.');
    if (r.status === 429 || r.status === 503)
      busy = true; // limit reached on this model, so try the next one
    else if (r.status !== 404) throw new Error(`Gemini had a problem (${r.status}). Try again.`);
  }
  throw Object.assign(
    new Error(
      busy
        ? "Gemini's free limit is used up for now. Try again later."
        : 'None of the free Gemini models answered.'
    ),
    { busy }
  );
}

// Ollama only answers the PC it runs on, so this one works when Homebase is open on that PC
async function askPC(prompt, signal) {
  let r;
  try {
    r = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      signal,
      body: JSON.stringify({ model: keys.pc, stream: false, messages: [{ role: 'user', content: prompt }] })
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(
      'Could not reach the AI on this PC. Check Ollama is running, and that this is the PC it is on.'
    );
  }
  if (r.status === 404) throw new Error(`Ollama does not have a model called ${keys.pc}.`);
  if (r.status === 403)
    throw new Error('Ollama is blocking this website. It needs the OLLAMA_ORIGINS setting.');
  if (!r.ok) throw new Error(`Ollama had a problem (${r.status}).`);
  return ((await r.json()).message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// Gives up after a few minutes, so a stuck answer can't hold up the whole job
const TOO_LONG = 4 * 60000;
async function ask(prompt, signal) {
  const limit = new AbortController(),
    stop = () => limit.abort();
  let late = false;
  const t = setTimeout(() => {
    late = true;
    stop();
  }, TOO_LONG);
  signal.addEventListener('abort', stop);
  try {
    return await askNow(prompt, limit.signal);
  } catch (e) {
    if (late && !signal.aborted)
      throw new Error(`${brain()} took too long. Try again, do it by hand, or finish without it.`);
    throw e;
  } finally {
    clearTimeout(t);
    signal.removeEventListener('abort', stop);
  }
}
async function askNow(prompt, signal) {
  if (keys.use === 'My PC') return askPC(prompt, signal);
  try {
    return await askGemini(prompt, signal);
  } catch (e) {
    if (!e.busy) throw e;
    say('Gemini is busy. Trying again in a minute.');
    await wait(60000, signal);
    return askGemini(prompt, signal);
  }
}

function brainSettings() {
  const use = h(
    'select',
    null,
    ...[
      ['', 'Nothing, I will copy and paste'],
      ['Gemini', 'Gemini, free'],
      ['My PC', 'An AI on my PC']
    ].map(([v, t]) => h('option', { value: v, selected: v === keys.use }, t))
  );
  const key = h('input', {
      type: 'password',
      autocomplete: 'off',
      value: keys.gemini,
      placeholder: 'Paste your key'
    }),
    model = h('input', { value: keys.pc, placeholder: 'Such as qwen3:8b', autocapitalize: 'off' });
  const jobs = h(
    'select',
    null,
    h('option', { value: '', selected: !keys.all }, 'Only its own jobs'),
    h('option', { value: 'all', selected: keys.all }, "Everyone's jobs")
  );
  const gem = h(
    'div',
    null,
    h('label', null, 'Gemini key', key),
    h('label', null, 'What Gemini does', jobs),
    h(
      'p',
      { className: 'soft' },
      'Make a free key at ',
      h(
        'a',
        { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' },
        'aistudio.google.com'
      ),
      '. Google can use what you send on the free plan to improve its products, so leave out anything private.'
    )
  );
  const pc = h(
    'div',
    null,
    h('label', null, 'Ollama model', model),
    h('p', { className: 'soft' }, 'Only works when Homebase is open on the PC that runs Ollama.')
  );
  const show = () => {
    gem.hidden = use.value !== 'Gemini';
    pc.hidden = use.value !== 'My PC';
  };
  use.onchange = show;
  show();
  const store = async e => {
    e.preventDefault();
    keys = { ...keys, use: use.value, gemini: key.value.trim(), pc: model.value.trim(), all: !!jobs.value };
    saveKeys();
    if (!brain())
      return say(use.value ? 'Fill in the box first.' : 'Saved. The team is back to copy and paste.');
    say('Checking it works.');
    try {
      await ask('Reply with the word ready.', new AbortController().signal);
      say(
        doesItself('Claude')
          ? `${brain()} is connected. The team can run by itself.`
          : 'Gemini is connected. It does its own jobs and stops for the others.'
      );
    } catch (err) {
      say(err.message);
    }
  };
  return h(
    'form',
    { onsubmit: store },
    h('h2', null, 'Let the AI team run by itself'),
    h('div', { className: 'form one' }, h('label', null, 'Who does the work', use), gem, pc),
    h('button', { className: 'solid' }, 'Save and test')
  );
}

// Draws ```mermaid blocks as charts. The library only loads when there is one to draw.
let charts = 0;
async function drawCharts(el) {
  const blocks = [...el.querySelectorAll('code.mermaid-code')];
  if (!blocks.length) return;
  try {
    const { default: mermaid } =
      await import('https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.esm.min.mjs');
    mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'strict' });
    for (const code of blocks) {
      try {
        const { svg } = await mermaid.render('chart' + ++charts, code.textContent);
        const box = h('div', { className: 'chart' });
        box.innerHTML = svg;
        code.parentElement.replaceWith(box);
      } catch (e) {
        document.getElementById('dchart' + charts)?.remove();
      } // not valid, so leave it as code
    }
  } catch (e) {
    /* offline: the code stays visible */
  }
}
