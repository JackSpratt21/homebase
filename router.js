// Picks which AI suits a prompt, and hands it over. First rule that matches wins.
'use strict';

const AIS = {
  ChatGPT: { url: 'https://chatgpt.com', job: 'Images, questions' },
  Claude: { url: 'https://claude.ai/new', job: 'Code, writing' },
  Gemini: { url: 'https://gemini.google.com/app', job: 'Documents' },
  Grok: { url: 'https://grok.com', job: 'News, X' }
};
const RULES = [
  [
    'ChatGPT',
    /\b(logo|images?|pictures?|photos?|draw|drawing|poster|icon|illustration|videos?|animation)\b/i
  ],
  ['Grok', /\b(news|trending|latest|twitter|tweets?|happening|on x)\b/i],
  [
    'Claude',
    /\b(code|coding|bug|debug|errors?|function|java|javascript|python|html|css|sql|mongodb|express|node|script|program|algorithm|api|app|website|regex|git|github|malloc|pointers?|class|refactor)\b/i
  ],
  ['Gemini', /\b(pdf|lecture|slides?|notes|summar\w+|document|google|docs?|youtube)\b/i],
  ['Claude', /\b(write|essay|email|letter|report|cv|rewrite|edit)\b/i]
];

function pickAI(prompt) {
  const named = prompt.match(/^(?:ask|tell)\s+(chat\s?gpt|claude|gemini|grok)\s+(?:to\s+|about\s+)?(.+)$/i);
  if (named) {
    const ai = Object.keys(AIS).find(n => n.toLowerCase() === named[1].toLowerCase().replace(/\s/g, ''));
    return { ai, prompt: firstUpper(named[2]) };
  }
  const rule = RULES.find(r => r[1].test(prompt));
  return { ai: rule ? rule[0] : 'ChatGPT', prompt };
}

async function sendTo(ai, prompt) {
  // Copy first. Once the other app opens, the browser blocks it.
  let copied = true;
  try {
    await navigator.clipboard.writeText(prompt);
  } catch (e) {
    copied = false;
  }
  window.open(AIS[ai].url, '_blank');
  say(copied ? `Copied. Paste it into ${ai}.` : `Opened ${ai}, but copying was blocked.`);
}

function offer(text) {
  const { ai, prompt } = pickAI(text);
  say(`That suits ${ai}. Tap to copy your prompt and open it.`);
  $('offer').replaceChildren(
    h(
      'div',
      { className: 'chips' },
      ...Object.keys(AIS).map(name =>
        h(
          'button',
          { className: name === ai ? 'picked' : '', onclick: () => sendTo(name, prompt) },
          h('b', null, name),
          h('span', null, AIS[name].job)
        )
      )
    )
  );
}
