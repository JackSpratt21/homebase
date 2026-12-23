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
      return { text: await askGemini(prompt, signal, { perModel: 100000, ...opts }), by: 'Gemini' };
    } catch (e) {
      if (signal.aborted || !keys.openrouter) throw e;
    }
  const text = await askOpenRouter('DeepSeek', prompt, signal);
  return { text, by: orMaker(orLast) };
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
  let j;
  try {
    j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  } catch (e) {
    throw new Error('the list of ideas came back broken');
  }
  const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : ''),
    seen = new Set(ideasIn(m).map(i => i.title.toLowerCase()));
  let n = Math.max(0, ...ideasIn(m).map(i => i.n));
  return (Array.isArray(j.ideas) ? j.ideas : [])
    .map(i => ({
      title: text(i && i.title, 70),
      by: text(i && i.by, 60),
      what: text(i && i.what, 260),
      other: text(i && i.other, 260),
      show: text(i && i.show, 700)
    }))
    .filter(i => i.title && !seen.has(i.title.toLowerCase()) && seen.add(i.title.toLowerCase()))
    .slice(0, 24)
    .map(i => ({ n: ++n, ...i }));
}
// The same list in words, for Gemma, for reading out and for saving as a note
const ideasText = ideas =>
  `The ideas, by number:\n\n${ideas.map(i => `${i.n}. ${i.title}${i.by ? ` (${i.by})` : ''}: ${i.what}${i.other ? ` Or: ${i.other}` : ''}`).join('\n')}`;

/* ----- Drawing them ----- */
const HOMEBASE_LOOK = `This is for Homebase, my dashboard on an iPad, so make it look like one of its screens: a near-black background (#05080f), light text (#e3edf7), softer text (#8ba0b6), blue (#7cc4ff), purple (#c3a2ff), green (#8fe0b0) and orange (#ffb454), thin lines and lots of empty space. Along the bottom is a dark bar with "Tap and talk, or type" on the left and small links on the right: My day, AI team, Find, Settings.`;
function drawPrompt(m, idea, other) {
  return `You are a designer who draws in SVG. Draw one picture that shows me what this idea would look like, finished and in use.

The project: ${m.topic.slice(0, 1500)}

The idea: ${idea.title}. ${idea.what}
${other ? `Draw this version of it: ${idea.other}` : `What to show: ${idea.show || idea.what}`}

${/\b(homebase|dashboard)\b/i.test(m.topic) ? HOMEBASE_LOOK : "Pick colours that suit the project. If it's an app or website, draw the real screen, filling the picture. If it's a thing or a place, draw that instead."}

Rules:
- Reply with only the SVG, starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900"> and ending with </svg>.
- Fill the whole 1200 by 900, background first. Make it look like a finished design, with one clear main thing, good spacing and a few well-chosen colours. Gradients are fine.
- Use real-looking words and numbers, not placeholders. Text is font-family="sans-serif", at least 26 high, with nothing overlapping and nothing running off the edge. SVG text doesn't wrap, so split long lines yourself.
- Draw everything with shapes, paths and text. No <image>, <foreignObject>, <script>, animation, links or outside files.
- Keep it under 12,000 characters, so it isn't cut off.`;
}
// Finds the picture in an answer and tidies it. Gives back '' if it's no good.
function cleanPicture(text) {
  const from = text.search(/<svg[\s>]/i),
    to = text.toLowerCase().lastIndexOf('</svg>');
  if (from < 0 || to < from) return '';
  // Read as a web page, which forgives small mistakes, then written back out properly
  const svg = new DOMParser().parseFromString(text.slice(from, to + 6), 'text/html').querySelector('svg');
  svg
    .querySelectorAll('script, foreignObject, image, iframe, a, animate, animateTransform, animateMotion, set')
    .forEach(el => (el.localName === 'a' ? el.replaceWith(...el.childNodes) : el.remove()));
  if (svg.querySelectorAll('rect, path, circle, ellipse, polygon, polyline, line, text').length < 5) return '';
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

async function drawIdea(m, idea, signal, other) {
  for (let go = 0; go < 2; go++) {
    const { text } = await askVisualiser(drawPrompt(m, idea, other), signal);
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    const svg = cleanPicture(text);
    if (svg && (await opens(pictureSrc(svg)))) {
      idea.svg = svg;
      idea.swapped = !!other;
      delete idea.why;
      return;
    }
  }
  throw new Error("The drawing didn't come out right.");
}
// Two at a time. One that fails is left with a button to try again, and the rest carry on.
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
  await Promise.all([worker(), worker()]);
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
        models: [...new Set(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', ...MODELS])]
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
  db.meetings.slice(PICTURES_KEPT).forEach(m => ideasIn(m).forEach(i => delete i.svg));
}

/* ----- On the page ----- */
function drawingNote(text) {
  if (busyNote) busyNote = text;
  const el = document.querySelector('.office .working');
  if (el) el.textContent = text;
}
function ideaCard(m, t, idea) {
  const waiting = !!t.drawing && idea.auto && !idea.why;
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
          idea.why ? soft(idea.why) : null,
          meetingBusy || !canDraw()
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
          to.other && !meetingBusy && canDraw()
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
