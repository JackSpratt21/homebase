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
const KEYS_AT = OWN_APP ? 'homebase-team-keys' : 'homebase-keys';
let keys = { use: '', gemini: '', pc: '', all: false, openrouter: '' };
try {
  keys = { ...keys, ...JSON.parse(localStorage.getItem(KEYS_AT)) };
} catch (e) {
  /* none saved yet */
}
function saveKeys() {
  try {
    localStorage.setItem(KEYS_AT, JSON.stringify(keys));
  } catch (e) {
    say('This browser would not save the key.');
  }
}
const brain = () =>
  keys.use === 'Gemini' && keys.gemini ? 'Gemini' : keys.use === 'My PC' && keys.pc ? 'My PC' : '';
// Gemini only does the jobs that are meant for Gemini, unless you let it do everyone's.
// A model on the PC has no jobs of its own, so it does them all.
const doesItself = ai => orCan(ai) || (!!brain() && (brain() === 'My PC' || keys.all || ai === 'Gemini'));
// Who really answers a turn: OpenRouter for its AIs, otherwise the connected brain
const answeredBy = ai => (orCan(ai) ? (orLast ? orMaker(orLast) : ai) : brain());

/* ----- OpenRouter: free versions of DeepSeek, Mistral and Llama, each answering as itself ----- */
const OR_AIS = { DeepSeek: /^deepseek\//, Mistral: /^mistralai\//, Llama: /^meta-llama\// };
const orCan = ai => !!keys.openrouter && !!OR_AIS[ai];
let orModels = null;
async function orFreeModels(signal) {
  if (orModels) return orModels;
  try {
    const saved = JSON.parse(localStorage.getItem('homebase-or-models-3'));
    if (saved && saved.day === dayKey()) return (orModels = saved.ids);
  } catch (e) {
    /* look them up again */
  }
  const r = await fetch('https://openrouter.ai/api/v1/models', { signal });
  if (!r.ok) throw new Error('Could not get the list of free models from OpenRouter.');
  // Free ones end in :free or cost nothing. Newest first, so a new release is picked up by itself.
  const free = m =>
    /:free$/.test(m.id) || (m.pricing && +m.pricing.prompt === 0 && +m.pricing.completion === 0);
  const ids = (await r.json()).data
    .filter(
      m =>
        free(m) &&
        !m.id.startsWith('openrouter/') &&
        !/vision|guard|embed|image|audio|tts|whisper/i.test(m.id) &&
        (!m.architecture?.output_modalities || m.architecture.output_modalities.includes('text'))
    )
    .sort((a, b) => (b.created || 0) - (a.created || 0))
    .map(m => m.id);
  try {
    localStorage.setItem('homebase-or-models-3', JSON.stringify({ day: dayKey(), ids }));
  } catch (e) {
    /* fine, it just looks them up next time */
  }
  return (orModels = ids);
}
// Which company made a model, from its id, so answers say who really gave them
const OR_NAMES = {
  deepseek: 'DeepSeek',
  mistralai: 'Mistral',
  'meta-llama': 'Llama',
  qwen: 'Qwen',
  google: 'Gemma',
  openai: 'OpenAI',
  nvidia: 'Nvidia',
  'z-ai': 'GLM',
  moonshotai: 'Kimi',
  microsoft: 'Microsoft',
  openrouter: 'OpenRouter'
};
const orMaker = id => {
  const v = id.split('/')[0];
  return OR_NAMES[v] || firstUpper(v.replace(/-ai$/, ''));
};
let orLast = ''; // the model that gave the last answer
// Reads an answer as it's written. alive is called whenever more of it arrives
async function readOpenRouter(r, alive) {
  const clean = t => t.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!/event-stream/.test(r.headers.get('content-type') || '')) {
    const c = (await r.json()).choices?.[0] || {};
    return { text: clean(c.message?.content || ''), cut: c.finish_reason === 'length' };
  }
  const reader = r.body.getReader(),
    words = new TextDecoder();
  let left = '',
    text = '',
    cut = false,
    error = '';
  for (;;) {
    const { done, value } = await reader.read(),
      lines = (left + (done ? words.decode() + '\n' : words.decode(value, { stream: true }))).split(/\r?\n/);
    left = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue; // the rest only says it's waiting
      const j = JSON.parse(line.slice(5)),
        c = j.choices?.[0] || {};
      if (j.error) error = j.error.message || 'it stopped half way';
      if (c.delta && (c.delta.content || c.delta.reasoning)) alive();
      text += c.delta?.content || '';
      if (c.finish_reason === 'length') cut = true;
    }
    if (done) return { text: clean(text), cut, error };
  }
}
// most is how long one model may take in all. While it's still writing it isn't stuck, so a job allows longer.
async function askOpenRouter(ai, prompt, signal, most = 50000) {
  const all = await orFreeModels(signal),
    own = all.filter(id => OR_AIS[ai].test(id)).slice(0, 3),
    // If that AI has no free model today, a different free AI answers, so it's still a real second opinion
    others = all.filter(id => !Object.values(OR_AIS).some(re => re.test(id))).slice(0, 3),
    models = [...own, ...others, 'openrouter/free'];
  let busy = false,
    why = '';
  for (const model of models) {
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    // Free models can hang. One that writes nothing for a while is left, and the next is tried
    const one = new AbortController(),
      quit = () => one.abort(),
      timer = setTimeout(quit, most);
    let quiet = setTimeout(quit, 50000);
    const alive = () => {
      clearTimeout(quiet);
      quiet = setTimeout(quit, 30000);
    };
    signal.addEventListener('abort', quit);
    let r, text;
    try {
      r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: one.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + keys.openrouter,
        'X-Title': 'Homebase'
      },
        body: JSON.stringify({ model, stream: true, messages: [{ role: 'user', content: prompt }] })
      });
      if (r.ok || isBusy(r)) countMessage(ai, isBusy(r));
      if (r.status === 401) throw new Error('OpenRouter did not accept the key. Check it in Settings.');
      if (!r.ok) {
        // This model can't take it right now (busy, gone, or not allowed), so try the next one
        why = (await r.json().catch(() => ({}))).error?.message || `error ${r.status}`;
        if (r.status === 429 || r.status >= 500) busy = true;
        continue;
      }
      const got = await readOpenRouter(r, alive);
      text = got.text;
      if (got.cut) {
        why = `${model} stopped before the end`;
        text = '';
      } else if (got.error) {
        why = got.error;
        busy = true;
        text = '';
      }
    } catch (e) {
      if (signal.aborted) throw e;
      if (e.name !== 'AbortError') throw e;
      why = `${model} took too long`;
      busy = true;
      continue;
    } finally {
      clearTimeout(timer);
      clearTimeout(quiet);
      signal.removeEventListener('abort', quit);
    }
    if (text) {
      orLast = model;
      return text;
    }
  }
  throw new Error(
    busy
      ? `The free ${ai} models are busy or out of free messages for today. Try later or do it by hand.`
      : why
        ? `None of the free models on OpenRouter would answer. It said: ${why}`
        : `${ai} sent back nothing. Try again.`
  );
}

const wait = (ms, signal) =>
  new Promise((done, stop) => {
    const t = setTimeout(done, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      stop(new DOMException('Stopped', 'AbortError'));
    });
  });

// Reads an answer as it's being written. onText gets everything so far, each time more arrives.
// If nothing comes for 20 seconds, it gives up on that model.
async function readStream(r, onText, one, signal, silence = 20000) {
  const reader = r.body.getReader(),
    words = new TextDecoder(),
    quit = () => one.abort();
  let timer,
    left = '',
    text = '';
  if (signal) signal.addEventListener('abort', quit);
  if (signal && signal.aborted) quit();
  try {
    for (;;) {
      timer = setTimeout(quit, silence);
      const { done, value } = await reader.read();
      clearTimeout(timer);
      const lines = (left + (done ? words.decode() + '\n' : words.decode(value, { stream: true }))).split(/\r?\n/);
      left = lines.pop();
      for (const line of lines)
        if (line.startsWith('data:'))
          for (const p of JSON.parse(line.slice(5)).candidates?.[0]?.content?.parts || []) if (!p.thought) text += p.text || '';
      if (done) return text.trim();
      onText(text);
    }
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', quit);
  }
}

// Counts each message for the data centre: how many every AI answered, and how many it turned away.
// Each device keeps its own count for the day, so two devices never overwrite each other.
let countTimer = null;
function countMessage(ai, turnedAway) {
  let device = '';
  try {
    device = localStorage.getItem(KEY + '-device') || '';
    if (!device) localStorage.setItem(KEY + '-device', (device = Math.random().toString(36).slice(2, 8)));
  } catch (e) {
    return; // storage is blocked, so nothing is saved anyway
  }
  const day = dayKey(),
    id = `s${day}-${device}`;
  db.facts = db.facts || [];
  let today = db.facts.find(f => f.id === id);
  if (!today) db.facts.unshift((today = { id, kind: 'sent', day, ai: {} }));
  const n = (today.ai[ai] = today.ai[ai] || [0, 0]);
  n[turnedAway ? 1 : 0]++;
  clearTimeout(countTimer);
  countTimer = setTimeout(save, 3000);
}
const isBusy = r => r.status === 429 || r.status >= 500;

// opts: models, perModel, tools, json, whole, think ('low' answers sooner) and onText (see readStream)
async function askGemini(prompt, signal, opts = {}) {
  let busy = false;
  for (const model of opts.models || MODELS) {
    // With a time per model, a slow one is skipped and the next is tried
    const one = new AbortController(),
      quit = () => one.abort(),
      timer = opts.perModel ? setTimeout(quit, opts.perModel) : null;
    if (signal) signal.addEventListener('abort', quit);
    let r;
    try {
      r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:${opts.onText ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
      {
        method: 'POST',
        signal: one.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys.gemini },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: Array.isArray(prompt) ? prompt : [{ text: prompt }] }],
          ...(opts.tools && { tools: opts.tools }),
          ...((opts.json || opts.think) && {
            generationConfig: {
              ...(opts.json && { responseMimeType: 'application/json' }),
              ...(opts.think && { thinkingConfig: { thinkingLevel: opts.think } })
            }
          })
        })
      }
    );
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (e.name !== 'AbortError') throw e;
      busy = true; // this model was too slow, so try the next one
      continue;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', quit);
    }
    if (r.ok || isBusy(r)) countMessage('Gemini', isBusy(r));
    if (r.ok && opts.onText) {
      let text;
      try {
        text = await readStream(r, opts.onText, one, signal, opts.silence);
      } catch (e) {
        if (signal && signal.aborted) throw e;
        busy = true; // it stopped half way, so try the next one
        continue;
      }
      if (text) return text;
      continue;
    }
    if (r.ok) {
      const j = await r.json(),
        answer = j.candidates?.[0] || {},
        parts = answer.content?.parts || [],
        text = parts
          .filter(p => !p.thought)
          .map(p => p.text || '')
          .join('')
          .trim();
      if (!text) throw new Error('Gemini sent back an empty answer. Try again.');
      return opts.whole ? { ...answer, text } : text; // the whole answer also says which pages it opened
    }
    const why = (await r.json().catch(() => ({}))).error?.message || '';
    if (r.status === 401 || r.status === 403 || /api key/i.test(why))
      throw new Error('Gemini did not accept the key. Check it in settings.');
    if (r.status === 429 || r.status === 503)
      busy = true; // limit reached on this model, so try the next one
    else if (r.status !== 404 && !((opts.tools || opts.think) && r.status === 400)) throw new Error(`Gemini had a problem (${r.status}). Try again.`);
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
  if (r.ok) countMessage('My PC');
  if (!r.ok) throw new Error(`Ollama had a problem (${r.status}).`);
  return ((await r.json()).message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// Gives up after a few minutes, so a stuck answer can't hold up the whole job
const TOO_LONG = 4 * 60000;
async function ask(prompt, signal, ai, limitMs = TOO_LONG, opts) {
  const limit = new AbortController(),
    stop = () => limit.abort();
  let late = false;
  const t = setTimeout(() => {
    late = true;
    stop();
  }, limitMs);
  signal.addEventListener('abort', stop);
  try {
    // Raced against the stop signal, so Stop and the time limit work even if a request hangs
    const stopped = new Promise((_, fail) =>
      limit.signal.addEventListener('abort', () => fail(new DOMException('Stopped', 'AbortError')))
    );
    return await Promise.race([
      orCan(ai) ? askOpenRouter(ai, prompt, limit.signal, limitMs > TOO_LONG ? 4 * 60000 : undefined) : askNow(prompt, limit.signal, opts),
      stopped
    ]);
  } catch (e) {
    if (late && !signal.aborted)
      throw Object.assign(new Error(`${answeredBy(ai)} took too long. Try again, do it by hand, or finish without it.`), {
        late: true
      });
    throw e;
  } finally {
    clearTimeout(t);
    signal.removeEventListener('abort', stop);
  }
}
async function askNow(prompt, signal, opts) {
  if (keys.use === 'My PC') return askPC(prompt, signal);
  try {
    return await askGemini(prompt, signal, opts);
  } catch (e) {
    if (!e.busy) throw e;
    say('Gemini is busy. Trying again in a minute.');
    await wait(60000, signal);
    return askGemini(prompt, signal, opts);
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
    h('option', { value: '', selected: !keys.all }, 'Its own jobs, and standing in on projects'),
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
    h('p', { className: 'soft' }, 'Only works when this is open on the PC that runs Ollama.')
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

// AI team opinions: keys that let other AIs answer as themselves in meetings and jobs
function opinionSettings() {
  const orKey = h('input', {
    type: 'password',
    autocomplete: 'off',
    value: keys.openrouter || '',
    placeholder: 'Paste your OpenRouter key'
  });
  const or = h(
    'div',
    null,
    h('label', null, 'OpenRouter key', orKey),
    h(
      'p',
      { className: 'soft' },
      'Make a free key at ',
      h('a', { href: 'https://openrouter.ai/keys', target: '_blank', rel: 'noopener' }, 'openrouter.ai/keys'),
      ". Don't add credit, so it stays free. Free models have a daily limit, and some of them can keep what you send, so leave out anything private."
    )
  );
  const store = async e => {
    e.preventDefault();
    keys = { ...keys, openrouter: orKey.value.trim() };
    orModels = null;
    saveKeys();
    if (!keys.openrouter) return say('Saved. DeepSeek, Mistral and Llama are back to copy and paste.');
    say('Checking the OpenRouter key.');
    try {
      await ask('Reply with the word ready.', new AbortController().signal, 'DeepSeek');
      const ids = await orFreeModels(new AbortController().signal),
        have = Object.keys(OR_AIS).filter(ai => ids.some(id => OR_AIS[ai].test(id)));
      say(
        `OpenRouter works, answered by ${orLast}. ` +
          (have.length === 3
            ? 'DeepSeek, Mistral and Llama all have free models today.'
            : `Free today: ${have.join(', ') || 'none of DeepSeek, Mistral or Llama'}. The others get a different free AI, like ${orMaker(ids[0] || 'qwen/x')}, and each answer says which one it was.`)
      );
    } catch (err) {
      say(err.message);
    }
  };
  return h(
    'form',
    { onsubmit: store },
    h('h2', null, 'AI team opinions'),
    h(
      'p',
      { className: 'soft' },
      'Lets DeepSeek, Mistral and Llama answer as themselves in meetings and jobs, so you get real second opinions. Claude and ChatGPT stay copy and paste.'
    ),
    h('div', { className: 'form one' }, or),
    h('button', { className: 'solid' }, 'Save and test')
  );
}
