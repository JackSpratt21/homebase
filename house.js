// The shape the pages share: a picture down the left or along the top, with the writing beside or under it.
// Also the More panel at the top right, and the message that comes up when Homebase says something.
'use strict';

const SVG = 'http://www.w3.org/2000/svg';
const short = (t, n = 30) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const tilePicture = name => `home/tiles/${name}.webp`;
const backButton = (text, open) => h('button', { className: 'back-link', onclick: open }, `‹ ${text}`);
// A picture with the way back at the top and the name of the page at the bottom
function pictureHead(cls, picture, at, back, title, under, ...more) {
  return h(
    'header',
    { className: cls },
    h('img', { src: picture, alt: '', style: `object-position:${at}` }),
    back,
    h('div', { className: 'caption' }, h('h1', null, title), under ? h('p', null, under) : null),
    ...more
  );
}
// Picture down the left. The writing on the right scrolls by itself
function splitPage(view, { picture, at = '50% 50%', back, title, under, cls = '' }, ...kids) {
  const page = h('div', { className: 'page pane ' + cls }, ...kids);
  view.append(h('div', { className: 'split-page' }, pictureHead('side-picture', picture, at, back, title, under), page));
  return page;
}
// Picture along the top. Everything scrolls together
function bandPage(view, { picture, at = '50% 50%', back, title, under, cls = '' }, corner, ...kids) {
  const page = h('div', { className: 'page band-page ' + cls }, pictureHead('band', picture, at, back, title, under, corner), ...kids);
  view.append(page);
  return page;
}
// The one orange thing on a page: what to do next
const nextCard = (label, title, under, button, open) =>
  h(
    'div',
    { className: 'next-card' },
    h('div', null, h('span', null, label), h('b', null, title), under ? h('small', null, under) : null),
    button ? h('button', { onclick: open }, button) : null
  );
// Name, what's next and when, one under the other
const listRow = ({ name, under, when, now, onclick }) =>
  h('button', { className: 'list-row' + (now ? ' now' : ''), onclick }, h('span', null, h('b', null, name), under ? h('i', null, under) : null), when ? h('em', null, when) : null);
// Buttons where one is picked, used in place of a drop-down when there are only a few. It has a value, like one
function pickOneOf(options, value, label) {
  const el = h('div', { className: 'pick-one', role: 'group', 'aria-label': label });
  const show = () => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.value === value));
  for (const [v, text] of Object.entries(options)) {
    const b = h('button', { type: 'button', onclick: () => ((value = v), show()) }, text);
    b.dataset.value = v;
    el.append(b);
  }
  if (!(value in options)) value = Object.keys(options)[0];
  show();
  return {
    el,
    get value() {
      return value;
    },
    set value(v) {
      value = v;
      show();
    }
  };
}

/* ----- More, at the top right ----- */
function openMore(open) {
  $('panel').hidden = !open;
  $('more').setAttribute('aria-expanded', open);
}
$('more').onclick = () => openMore($('panel').hidden);
$('panel').addEventListener('click', e => e.target.closest('.tools button, a') && openMore(false));
$('ask').addEventListener('submit', () => openMore(false));
document.addEventListener('pointerdown', e => !e.target.closest('#panel, .helm') && openMore(false));
document.addEventListener('keydown', e => e.key === 'Escape' && openMore(false));
addEventListener('hashchange', () => openMore(false));

/* ----- What Homebase says ----- */
// It goes away by itself once there's been time to read it, unless there's something in it to pick
let wordsGone = 0;
function showWords() {
  const words = $('words'),
    text = $('reply').textContent;
  clearTimeout(wordsGone);
  words.hidden = !text && !$('offer').childElementCount;
  if (!words.hidden && !$('offer').childElementCount) wordsGone = setTimeout(() => (words.hidden = true), Math.min(40000, 6000 + text.length * 70));
}
new MutationObserver(showWords).observe($('reply'), { childList: true, characterData: true, subtree: true });
new MutationObserver(showWords).observe($('offer'), { childList: true, subtree: true });
$('reply').onclick = () => !$('offer').childElementCount && ($('words').hidden = true);
