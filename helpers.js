// The Tutor and the Tester. They live on the College screen, apart from the work team,
// and you talk to them one to one.
'use strict';

let helperBusy = null;
const helperItems = () =>
  db.helpers.map(a => ({
    key: 'helper ' + a.name,
    title: a.name,
    kind: 'life',
    size: 8,
    dive: true,
    open: () => go('helper', a.name)
  }));

function helperMessage(agent, chat) {
  const note = db.notes[chat.about],
    notes = note
      ? [chat.about, ...childrenOf(chat.about)]
          .map(t => `## ${t}\n${db.notes[t].text}`)
          .join('\n\n')
          .slice(0, 14000)
      : '';
  return `You are my ${agent.name}. ${agent.brief}${chat.about ? `\n\nThis is about: ${chat.about}` : ''}${notes ? `\n\nMy notes on it:\n${notes}` : ''}\n\nOur conversation so far:\n\n${chat.turns.map(t => `${t.me ? 'Me' : agent.name}: ${t.text}`).join('\n\n')}\n\nReply as the ${agent.name}. ${TEXT_ONLY}`;
}
// Opens a helper already set to the module you were looking at
function askHelper(name, about) {
  const chat = db.chats[name];
  if (!chat || chat.about !== about) {
    if (
      chat &&
      chat.turns.length &&
      !confirm(`Start again with the ${name} on ${about}? Your last chat will be cleared.`)
    )
      return;
    db.chats[name] = { about, turns: [] };
    save();
  }
  go('helper', name);
}

async function helperReply(agent, chat) {
  const me = new AbortController();
  helperBusy = me;
  const here = () => route().page === 'helper' && route().title === agent.name;
  draw();
  try {
    const text = await ask(helperMessage(agent, chat), me.signal);
    if (!text) throw new Error('It sent back nothing. Try again.');
    chat.turns.push({ text });
    save();
    helperBusy = null;
    if (here()) draw();
    say('');
  } catch (e) {
    helperBusy = null;
    if (here()) draw();
    say(
      e.name === 'AbortError'
        ? 'Stopped.'
        : e instanceof TypeError
          ? 'Could not reach the AI. Check the Wi-Fi and try again.'
          : e.message
    );
  }
}

function drawHelper(view, name) {
  const agent = db.helpers.find(a => a.name === name);
  if (!agent) return drawArea(view, 'College');
  const chat = db.chats[name] || (db.chats[name] = { about: '', turns: [] }),
    auto = !!brain() && agent.ai !== 'Gemini Notebook', // that one needs the slides, which only its own app has
    last = chat.turns[chat.turns.length - 1],
    waiting = !!last && last.me;
  const page = h(
    'div',
    { className: 'page helper' },
    h('button', { className: 'quiet', onclick: () => go('area', 'College') }, '‹ College'),
    h('h1', null, name),
    soft(
      agent.name === 'Tester'
        ? 'Tries to break your work before your lecturer does.'
        : agent.name === 'Tutor'
          ? 'Teaches you and asks you questions, like an oral review.'
          : agent.name === 'Lecture expert'
            ? 'Answers only from your slides. Upload them to Gemini Notebook first.'
            : agent.brief
    )
  );
  view.append(page);

  if (!chat.turns.length) {
    const topics = [
      ...inFolder('College').filter(t => !db.notes[t].parent && t !== 'Study plan'),
      ...inFolder('Projects').filter(t => !db.notes[t].parent)
    ];
    const about = h(
      'select',
      {
        onchange: () => {
          chat.about = about.value;
          save();
        }
      },
      h('option', { value: '' }, 'Anything'),
      ...topics.map(t => h('option', { value: t, selected: t === chat.about }, t))
    );
    page.append(h('div', { className: 'form one' }, h('label', null, 'What is it about?', about)));
  } else {
    page.append(
      soft(chat.about ? `About ${chat.about}` : ''),
      ...chat.turns.map(t => {
        const body = h('div', { className: 'md' });
        if (t.me) body.textContent = t.text;
        else {
          body.innerHTML = markdown(t.text);
          drawCharts(body);
        }
        return h('div', { className: 'turn' + (t.me ? ' me' : '') }, body);
      })
    );
    if (last && !last.me)
      page.append(
        h(
          'div',
          { className: 'row' },
          h('button', { className: 'quiet', onclick: () => speak(plain(last.text)) }, 'Read it out')
        )
      );
  }

  if (helperBusy) {
    page.append(
      h('p', { className: 'working' }, `The ${name} is thinking`),
      h('button', { className: 'quiet', onclick: () => helperBusy && helperBusy.abort() }, 'Stop')
    );
  } else if (waiting) {
    const box = h('textarea', { rows: 5, placeholder: `Paste ${agent.ai}'s answer here` });
    box.setAttribute('aria-label', 'Answer');
    page.append(
      h(
        'div',
        { className: 'row' },
        auto
          ? h('button', { className: 'solid', onclick: () => helperReply(agent, chat) }, `Ask ${auto}`)
          : null,
        h(
          'button',
          {
            className: auto ? 'quiet' : 'solid',
            onclick: () => sendTo(agent.ai, helperMessage(agent, chat), agent.link)
          },
          `Copy and open ${agent.ai}`
        )
      ),
      box,
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: auto ? 'quiet' : 'solid',
            onclick: () => {
              if (!box.value.trim()) return say('Paste the answer first.');
              chat.turns.push({ text: box.value.trim() });
              save();
              draw();
            }
          },
          'Add the answer'
        )
      )
    );
  } else {
    const first = !chat.turns.length,
      box = h('textarea', {
        rows: first ? 5 : 3,
        placeholder: !first
          ? 'Your reply'
          : name === 'Tester'
            ? 'Paste your code, or say what it does and how to use it'
            : 'What do you want help with?'
      });
    box.setAttribute('aria-label', 'Your message');
    const send = text => {
      chat.turns.push({ me: true, text });
      save();
      if (auto) helperReply(agent, chat);
      else draw();
    };
    page.append(
      box,
      h(
        'div',
        { className: 'row' },
        h(
          'button',
          {
            className: 'solid',
            onclick: () => (box.value.trim() ? send(box.value.trim()) : say('Type something first.'))
          },
          first ? 'Start' : 'Send'
        ),
        first && name === 'Tutor'
          ? h(
              'button',
              {
                className: 'quiet',
                onclick: () =>
                  send(
                    'Give me a practice oral review. Ask me one question at a time, like my lecturer would.'
                  )
              },
              'Practise an oral review'
            )
          : null
      )
    );
  }
  const foot = h('div', { className: 'foot' });
  if (chat.turns.length)
    foot.append(
      h(
        'button',
        {
          onclick: () => {
            if (helperBusy) helperBusy.abort();
            remember();
            db.chats[name] = { about: chat.about, turns: [] };
            save();
            draw();
            say('Cleared. Say undo to get it back.');
          }
        },
        'New chat'
      ),
      h(
        'button',
        {
          onclick: () => {
            const title = cleanTitle(
                `${name} notes ${shortDate(dayKey())}${chat.about ? ' ' + chat.about : ''}`
              ),
              text = chat.turns.map(t => `${t.me ? '**Me:**' : `**${name}:**`} ${t.text}`).join('\n\n');
            if (db.notes[title]) {
              db.notes[title].text = text;
              save();
              go('note', title);
            } else {
              makeNote(title, 'College', db.notes[chat.about] ? chat.about : null, text);
              editing = false;
            }
          }
        },
        'Save as a note'
      )
    );
  foot.append(h('button', { onclick: () => edit(agent) || go('team') }, 'Change role'));
  page.append(foot);
  page.scrollTop = page.scrollHeight;
  if (!chat.turns.length) page.scrollTop = 0;
}
