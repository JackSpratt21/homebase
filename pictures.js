// Iris, who draws. In a team meeting she speaks last before Gemma: she gathers everyone's ideas,
// numbers them, and draws a picture of each one, so you can see it and not just read it.
//
// Image AIs aren't free to use from an app, so a text AI draws each picture as SVG, which is
// a picture written as code. It's shown as an image, so nothing in it can run or load anything.
'use strict';

const VISUALISER = {
  name: 'Visualiser',
  ai: 'Gemini',
  brief: "Gather everyone's ideas and draw a picture of each one."
};
const DRAW_AT_ONCE = 8; // the rest are listed, with a button to draw them
const PICTURES_KEPT = 5; // meetings that keep their pictures, because the browser's storage is small

// She only works by herself, never by copy and paste
const canDraw = () => brain() === 'My PC' || !!keys.gemini || !!keys.openrouter;
async function askVisualiser(prompt, signal, opts) {
  if (brain() === 'My PC') return { text: await askPC(prompt, signal), by: 'My PC' };
  if (keys.gemini)
    try {
      return { text: await askGemini(prompt, signal, { perModel: 60000, ...opts }), by: 'Gemini' };
    } catch (e) {
      if (signal.aborted || !keys.openrouter) throw e;
    }
  const text = await askOpenRouter('DeepSeek', prompt, signal);
  return { text, by: orMaker(orLast) };
}

// Four pictures are drawn at once. Each starts on a different model, because the free limit is a few
// goes a minute on each one. The Lite models are only for when the others have run out.
const DRAWERS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash'];
const LITE = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
let nextDrawer = 0;
function drawerModels() {
  const at = nextDrawer++ % DRAWERS.length;
  return [...DRAWERS.slice(at), ...DRAWERS.slice(0, at), ...LITE];
}

/* ----- Gathering the ideas ----- */
const ideasIn = m => m.turns.flatMap(t => t.ideas || []);
function gatherPrompt(m) {
  const said = m.turns
      .slice(1)
      .filter(t => !t.ideas && !t.second && t.name !== 'Boss')
      .map(t => `${t.me ? 'Me' : t.who}: ${t.text.slice(0, 5000)}`)
      .join('\n\n')
      .slice(-70000),
    had = ideasIn(m).map(i => `- ${i.title}`);
  return `You are ${personOf(VISUALISER)}, the ${VISUALISER.name} in a team of AIs. Gather the ideas from this team meeting so that each one can be drawn.

The meeting was about: ${m.topic.slice(0, 6000)}

What was said:

${said || '(Nothing yet.)'}
${had.length ? `\nThese are drawn already, so leave them out:\n${had.join('\n')}\n` : ''}
Reply with JSON only:
{"ideas": [{"title": "a short name", "by": "first name of whoever had it", "what": "what it does, in one plain sentence", "other": "another way to do it, in one plain sentence", "show": "what the picture should show, in two or three sentences"}]}

- Only ideas somebody really gave: a feature, a design, a way to do it or a thing to make. Never make one up. "other" is the one part you can come up with yourself.
- Put the same idea from two people together, and name both in "by".
- Leave out warnings, questions, and anything nobody could draw.
- Start with the best idea from each person, then the rest, up to 24.
- "show" describes the finished thing being used: the screen if it's an app or website, or the object or place if it isn't.
- If there are no ideas to draw, reply {"ideas": []}.`;
}
function readIdeas(raw, m) {
  try {
    return tidyIdeas(JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).ideas, ideasIn(m));
  } catch (e) {
    throw new Error('the list of ideas came back broken');
  }
}
// had is the ideas drawn already, so none is drawn twice and the numbers carry on
function tidyIdeas(list, had) {
  const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : ''),
    seen = new Set(had.map(i => i.title.toLowerCase()));
  let n = Math.max(0, ...had.map(i => i.n));
  return (Array.isArray(list) ? list : [])
    .map(i => ({
      title: text(i && i.title, 70),
      by: text(i && i.by, 60),
      what: text(i && i.what, 260),
      other: text(i && i.other, 260),
      show: text(i && i.show, 700)
    }))
    .filter(i => i.title && !seen.has(i.title.toLowerCase()) && seen.add(i.title.toLowerCase()))
    .slice(0, 24)
    .map(i => ({ n: ++n, id: Math.random().toString(36).slice(2, 10), ...i }));
}
// The same list in words, for Gemma, for reading out and for saving as a note
const ideasText = ideas =>
  `The ideas, by number:\n\n${ideas.map(i => `${i.n}. ${i.title}${i.by ? ` (${i.by})` : ''}: ${i.what}${i.other ? ` Or: ${i.other}` : ''}`).join('\n')}`;

/* ----- Drawing them ----- */
const HOMEBASE_LOOK = `This is for Homebase, my dashboard on an iPad, so make it look like one of its screens: a warm near-black background (#1a1815), bone text (#ece6da), softer text (#b0a797), thin lines (#38332c), corners of 4px, and one thing in amber (#e2a65e) with dark writing on it, which is what to do next. There's a real-looking picture down the left or along the top, and the writing is beside it or under it, with lots of empty space. "‹ Home" is at the top left, and a round bone microphone button and the word "More" are at the top right. There's no bar along the bottom.`;
function drawPrompt(m, idea, other) {
  return `You are a designer who draws in SVG. Draw one picture that shows me what this idea would look like, finished and in use.

The project: ${m.topic.slice(0, 1500)}

The idea: ${idea.title}. ${idea.what}
${other ? `Draw this version of it: ${idea.other}` : `What to show: ${idea.show || idea.what}`}

${/\b(homebase|dashboard)\b/i.test(`${m.topic} ${idea.what} ${idea.show}`) ? HOMEBASE_LOOK : "Pick colours that suit the project. If it's an app or website, draw the real screen, filling the picture. If it's a thing or a place, draw that instead."}

Rules:
- Reply with only the SVG, starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900"> and ending with </svg>.
- Fill the whole 1200 by 900, background first. Make it look like a finished design, with one clear main thing, good spacing and a few well-chosen colours. Gradients are fine.
- Use real-looking words and numbers, not placeholders. Text is font-family="sans-serif", at least 26 high, with nothing overlapping and nothing running off the edge. SVG text doesn't wrap, so split long lines yourself.
- Draw everything with shapes, paths and text. No <image>, <foreignObject>, <script>, animation, links or outside files.
- Draw from back to front, because I watch it appear. Start straight away with the background and the main thing, and add the details last.
- Keep it under 7,000 characters, so it's quick. A few well-placed shapes beat lots of tiny ones. Use <defs> and <use> for anything repeated, whole numbers, and no comments or ids you don't need.`;
}
// Finds the picture in an answer and tidies it. Gives back '' if it's no good.
// half is true while it's still being drawn, so the end is missing.
function cleanPicture(text, half) {
  const from = text.search(/<svg[\s>]/i),
    to = half ? text.lastIndexOf('>') - 5 : text.toLowerCase().lastIndexOf('</svg>');
  if (from < 0 || to < from) return '';
  // Read as a web page, which forgives small mistakes, then written back out properly
  const svg = new DOMParser().parseFromString(text.slice(from, to + 6), 'text/html').querySelector('svg');
  if (!svg) return '';
  svg
    .querySelectorAll('script, foreignObject, image, iframe, a, animate, animateTransform, animateMotion, set')
    .forEach(el => (el.localName === 'a' ? el.replaceWith(...el.childNodes) : el.remove()));
  if (svg.querySelectorAll('rect, path, circle, ellipse, polygon, polyline, line, text').length < (half ? 2 : 5)) return '';
  if (!svg.getAttribute('viewBox'))
    svg.setAttribute('viewBox', `0 0 ${parseFloat(svg.getAttribute('width')) || 1200} ${parseFloat(svg.getAttribute('height')) || 900}`);
  svg.setAttribute('width', 1200); // Safari needs a size to show it as an image
  svg.setAttribute('height', 900);
  const out = new XMLSerializer().serializeToString(svg);
  return out.length < 40000 ? out : '';
}
const pictureSrc = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const opens = src =>
  new Promise(done => {
    const img = new Image();
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = src;
  });

// The ones being drawn now, and how far each has got. Kept apart from the ideas, so it's never saved.
const sketches = new Map();
async function drawIdea(m, idea, signal, other) {
  let shown = 0;
  const watch = text => {
    // Not too often, and less so on a call, when the device is busy making the voices
    if (Date.now() - shown < (call ? 1500 : 500)) return;
    shown = Date.now();
    const half = cleanPicture(text, true);
    if (!half) return;
    sketches.set(idea.id || idea, pictureSrc(half));
    showSketch(idea);
  };
  sketches.set(idea.id || idea, '');
  try {
    for (let go = 0; go < 2; go++) {
      const { text } = await askVisualiser(drawPrompt(m, idea, other), signal, {
        think: 'low',
        models: drawerModels(),
        onText: watch
      });
      if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
      const svg = cleanPicture(text);
      if (svg && (await opens(pictureSrc(svg)))) {
        // Syncing can swap the saved ideas for new copies while it's being drawn
        const kept = idea.id && [db.meeting, ...(db.meetings || [])].filter(Boolean).flatMap(ideasIn).find(i => i.id === idea.id);
        for (const i of new Set([idea, kept || idea])) {
          i.svg = svg;
          i.swapped = !!other;
          delete i.why;
        }
        return;
      }
    }
    throw new Error("The drawing didn't come out right.");
  } finally {
    sketches.delete(idea.id || idea);
  }
}
// Four at a time. One that fails is left with a button to try again, and the rest carry on.
async function drawThese(m, t, ideas, signal) {
  const left = [...ideas];
  let done = 0,
    empty = null; // out of free messages, so stop asking
  const note = () => drawingNote(`${personOf(VISUALISER)} is drawing. ${done} of ${ideas.length} done.`);
  note();
  const worker = async () => {
    while (left.length && !empty) {
      const idea = left.shift();
      try {
        await drawIdea(m, idea, signal);
      } catch (e) {
        if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
        idea.why = e instanceof TypeError ? "Couldn't reach the AI." : e.message;
        if (e.busy) empty = e;
      }
      done++;
      save();
      showIdea(t, idea);
      note();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (empty) for (const idea of left) idea.why = empty.message;
  save();
}

// Her turn in the meeting. If it was paused half way, it carries on with the ones left.
async function visualise(m, signal) {
  let t = [...m.turns].reverse().find(x => x.drawing);
  if (!t) {
    drawingNote(`${personOf(VISUALISER)} is gathering the ideas…`);
    const { text, by } = await askVisualiser(gatherPrompt(m), signal, {
        json: true,
        // The Lite models allow hundreds of goes a day for free, so the others are saved for drawing
        models: [...new Set([...LITE, ...MODELS])]
      }),
      ideas = readIdeas(text, m);
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    if (!ideas.length) return false;
    ideas.forEach((i, at) => (i.auto = at < DRAW_AT_ONCE));
    t = { who: whoIs(VISUALISER), name: VISUALISER.name, text: ideasText(ideas), ai: by, meant: by, ideas, drawing: true };
    m.turns.push(t);
    save();
    if (route().page === 'office') draw();
  }
  await drawThese(m, t, t.ideas.filter(i => i.auto && !i.svg && !i.why), signal);
  delete t.drawing;
  save();
  return true;
}
// Drawing outside her turn: one idea, the ones left over, or an idea done the other way
async function drawMore(m, t, ideas, other) {
  if (meetingBusy) return;
  const me = new AbortController();
  meetingBusy = me;
  busyNote = `${personOf(VISUALISER)} is drawing…`;
  draw(true);
  try {
    if (other) await drawIdea(m, ideas[0], me.signal, !ideas[0].swapped);
    else await drawThese(m, t, ideas, me.signal);
    const bad = ideas.filter(i => i.why);
    say(bad.length ? `${plural(bad.length, 'picture')} didn't work. ${bad[0].why}` : 'Drawn.');
  } catch (e) {
    say(e.name === 'AbortError' ? 'Stopped drawing.' : e instanceof TypeError ? 'Could not reach the AI. Check the Wi-Fi and try again.' : e.message);
  } finally {
    meetingBusy = null;
    busyNote = '';
    save();
    if (route().page === 'office') draw(true);
  }
}
// Old meetings keep the words but not the pictures. They can be drawn again.
function dropOldPictures() {
  (db.meetings || []).slice(PICTURES_KEPT).forEach(m => ideasIn(m).forEach(i => delete i.svg));
}

/* ----- On the page ----- */
function drawingNote(text) {
  if (busyNote) busyNote = text;
  const el = document.querySelector('.office .working');
  if (el) el.textContent = text;
}
function ideaCard(m, t, idea) {
  const sketch = sketches.get(idea.id || idea),
    waiting = sketch !== undefined || (!!t.drawing && idea.auto && !idea.why);
  return h(
    'figure',
    { className: 'idea', 'data-idea': idea.n },
    idea.svg
      ? h(
          'button',
          { className: 'picture', 'aria-label': `Make picture ${idea.n} bigger`, onclick: () => openPicture(m, t, idea) },
          h('img', { src: pictureSrc(idea.svg), alt: idea.title })
        )
      : h(
          'div',
          { className: 'picture' },
          sketch ? h('img', { src: sketch, alt: '' }) : null,
          idea.why ? soft(idea.why) : null,
          sketch
            ? null
            : waiting || meetingBusy || !canDraw()
            ? soft(waiting ? 'Being drawn…' : 'Not drawn yet')
            : h('button', { className: 'quiet', onclick: () => drawMore(m, t, [idea]) }, idea.why ? 'Try again' : 'Draw it')
        ),
    h(
      'figcaption',
      null,
      h('b', null, h('i', null, idea.n), ` ${idea.title}`),
      idea.by ? h('span', null, `From ${idea.by}`) : null,
      h('span', null, idea.what),
      idea.other ? h('span', null, h('em', null, 'Or: '), idea.other) : null
    )
  );
}
function ideaGallery(m, t) {
  const left = t.ideas.filter(i => !i.svg);
  return h(
    'div',
    { className: 'ideas' },
    soft('A picture of each idea. The words and numbers in them are made up. Tap one to make it bigger.'),
    h('div', { className: 'idea-grid' }, ...t.ideas.map(i => ideaCard(m, t, i))),
    left.length > 1 && !meetingBusy && canDraw()
      ? h('button', { className: 'quiet', onclick: () => drawMore(m, t, left) }, `Draw the other ${left.length}`)
      : null
  );
}
// Puts one new picture in without drawing the page again, so it doesn't jump while you're looking
function showIdea(t, idea) {
  const m = db.meeting;
  if (!m || route().page !== 'office') return;
  const old = document.querySelector(`.turn[data-turn="${m.turns.indexOf(t)}"] [data-idea="${idea.n}"]`);
  if (old) old.replaceWith(ideaCard(m, t, idea));
  tvShow();
}
// The picture so far, while it's being drawn
function showSketch(idea) {
  const src = sketches.get(idea.id || idea);
  if (call) return showCallPicture();
  const t = db.meeting && db.meeting.turns.find(x => x.ideas && x.ideas.some(i => i === idea || (i.id && i.id === idea.id))),
    box = t && document.querySelector(`.office .turn[data-turn="${db.meeting.turns.indexOf(t)}"] [data-idea="${idea.n}"] .picture`),
    img = box && box.querySelector('img');
  if (img) img.src = src;
  else if (box) box.replaceChildren(h('img', { src, alt: '' }));
  if (box) tvShow();
}
function openPicture(m, t, idea) {
  const box = h('dialog', { className: 'big-picture', 'aria-label': 'Bigger picture' }),
    show = to => {
      const all = t.ideas.filter(i => i.svg),
        step = by => show(all[(all.indexOf(to) + by + all.length) % all.length]);
      box.onkeydown = e => (e.key === 'ArrowLeft' ? step(-1) : e.key === 'ArrowRight' ? step(1) : null);
      box.replaceChildren(
        h('img', { src: pictureSrc(to.svg), alt: to.title }),
        h('h2', null, h('i', null, to.n), ` ${to.title}`),
        h('p', null, to.swapped ? to.other : to.what),
        h(
          'div',
          { className: 'row' },
          all.length > 1 ? h('button', { className: 'quiet', onclick: () => step(-1) }, 'Previous') : null,
          h('button', { className: 'solid', onclick: () => box.close() }, 'Close'),
          all.length > 1 ? h('button', { className: 'quiet', onclick: () => step(1) }, 'Next') : null,
          to.other && !meetingBusy && !call && canDraw()
            ? h(
                'button',
                {
                  className: 'quiet',
                  onclick: () => {
                    box.close();
                    drawMore(m, t, [to], true);
                  }
                },
                to.swapped ? 'Draw it the first way' : 'Draw it the other way'
              )
            : null
        )
      );
    };
  box.onclose = () => box.remove();
  window.addEventListener('hashchange', () => box.remove(), { once: true });
  show(idea);
  document.body.append(box);
  box.showModal();
}

/* ----- On a call: she draws while everyone talks ----- */
// What she's told goes on the end of the call's own instructions, in call.js
function callDrawingRules() {
  const had = [...ideasIn(db.meeting || { turns: [] }), ...call.pictures.map(p => p.idea)];
  return `- ${personOf(VISUALISER)} is on the call to draw. I can see her pictures while we talk. When somebody describes a design, a screen, a thing or a place that's worth seeing, or I ask to see something, put it in "draw", like this: "draw": [{"title": "a short name", "by": "whose idea", "what": "what it does, in one plain sentence", "other": "another way to do it, in one plain sentence", "show": "which project it's for, and what the picture should show, in two or three sentences"}]. One at most, or up to three if I ask for several. Leave "draw" empty when there's nothing new to look at, which is most of the time.
- If I want a picture changed, put it in "draw" again under a new title, with the change in "show" along with everything that stays the same.
- If I ask to see a picture she's already drawn, put its number in "look", like "look": 2.
- ${personOf(VISUALISER)} only speaks when she's drawing or I talk to her, in one short sentence. She never says a picture is finished, because it takes her a few seconds. Nobody else says they'll draw.${had.length ? `\n- Already drawn: ${[...new Map(had.map(i => [i.id || i.n, `${i.n}. ${i.title}`])).values()].join('; ')}.` : ''}`;
}
// Starts drawing straight away and doesn't hold up the call. If you hang up first,
// she finishes, and the picture is in the meeting.
function drawOnCall(reply) {
  const m = db.meeting,
    look = call.pictures.find(p => p.idea.n === reply.look);
  if (look) call.looking = look.idea;
  const ideas = tidyIdeas(reply.draw, [...ideasIn(m), ...call.pictures.map(p => p.idea)]).slice(0, 3);
  if (ideas.length) {
    const t = { who: whoIs(VISUALISER), name: VISUALISER.name, text: ideasText(ideas), ai: 'Gemini', meant: 'Gemini', ideas };
    writeDown(t);
    call.pictures.push(...ideas.map(idea => ({ t, idea })));
    call.looking = ideas[0];
    ideas.forEach(async idea => {
      try {
        await drawIdea(m, idea, new AbortController().signal);
        dropOldPictures();
      } catch (e) {
        idea.why = e instanceof TypeError ? "Couldn't reach the AI." : e.message;
      }
      save();
      if (call) showCallPicture();
      else showIdea(t, idea);
    });
  }
  showCallPicture();
}
// The one you're looking at, with small ones to switch between
function showCallPicture() {
  const box = document.querySelector('.call-pictures');
  if (!box || !call) return;
  const now = call.pictures.find(p => p.idea === call.looking),
    srcOf = i => (i.svg ? pictureSrc(i.svg) : sketches.get(i.id));
  box.closest('.call').classList.toggle('drawing', !!now);
  box.hidden = !now;
  if (!now) return;
  const { t, idea } = now,
    src = srcOf(idea),
    big = box.querySelector('.call-picture'),
    old = big && big.dataset.id === idea.id && big.querySelector('img');
  // While it's being drawn only the image changes, so it doesn't flicker
  if (old && src && !idea.svg) return void (old.src = src);
  box.replaceChildren(
    ...[
      h(
        'button',
        {
          className: 'call-picture',
          'data-id': idea.id,
          'aria-label': `Make picture ${idea.n} bigger`,
          onclick: () => idea.svg && openPicture(db.meeting, t, idea)
        },
        src ? h('img', { src, alt: idea.title }) : soft(idea.why || `${personOf(VISUALISER)} is drawing…`)
      ),
      h('p', null, h('i', null, idea.n), ` ${idea.title}`),
      call.pictures.length > 1
        ? h(
            'div',
            { className: 'call-thumbs' },
            ...call.pictures.map(p =>
              h(
                'button',
                {
                  'aria-label': `See picture ${p.idea.n}, ${p.idea.title}`,
                  'aria-pressed': String(p === now),
                  onclick: () => {
                    call.looking = p.idea;
                    showCallPicture();
                  }
                },
                srcOf(p.idea) ? h('img', { src: srcOf(p.idea), alt: '' }) : String(p.idea.n)
              )
            )
          )
        : null
    ].filter(Boolean)
  );
}
