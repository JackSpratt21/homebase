// The home screen redesigns itself. Three times a week it becomes a completely different page, built around
// something real: a name in the news, a place, or a photograph. The jobs, the clock and the menu are the same.
// It all comes from Wikipedia, which is free and needs no key. Nothing about me is sent there.
// The photo is kept on the device, so the page still works with no internet.
'use strict';

const LOOK_KEY = 'homebase-look';
const LOOK_STORE = 'homebase-look';
// [day of the week, hour, what it's about, the three ways it can look]. Changes at Sunday midnight,
// Tuesday midnight and Friday morning.
const LOOK_TIMES = [
  [1, 0, 'news', ['paper', 'live', 'cover']],
  [3, 0, 'place', ['poster', 'postcard', 'ticket']],
  [5, 7, 'photo', ['gallery', 'glass', 'film']]
];
// Each of these has a good wide photo on Wikipedia
const PLACES =
  'Lauterbrunnen|Amazon rainforest|Zermatt|Chefchaouen|Hallstatt|Kyoto|Petra|Machu Picchu|Cappadocia|Lofoten|Salar de Uyuni|Hạ Long Bay|Bagan|Ladakh|Table Mountain|Skellig Michael|Dolomites|Cinque Terre|Matera|Mostar|Meteora|Istanbul|Samarkand|Mount Fuji|Hokkaido|Seoraksan|Guilin|Li River|Zhangjiajie National Forest Park|Banaue Rice Terraces|Banff National Park|Yosemite Valley|Monument Valley|Havana|Rio de Janeiro|Iguazu Falls|Easter Island|Galápagos Islands|Milford Sound|Uluru|Jökulsárlón|Bruges|Lucerne|Matterhorn|Lake Bled|Tallinn|Sigiriya|Wadi Rum|Timbuktu|Lalibela|Okavango Delta|Mont-Saint-Michel|Neuschwanstein Castle|Prague|Jaipur'.split(
    '|'
  );
// Not what you want to wake up to
const GRIM =
  /\b(kill\w*|dead|deaths?|dies|died|murder\w*|massacre|shoot\w*|shot|stabb\w*|bomb\w*|explo\w*|attack\w*|terror\w*|war|genocide|rape\w*|sex\w*|porn\w*|abuse\w*|suicide|assassin\w*|crash\w*|disaster|earthquake|flood\w*|victims?|convicted|criminal|killer|pandemic|nazi\w*|hostages?|kidnap\w*)\b/i;

// Off unless asked for, because it covers the usual home screen (homeview.js)
let look = { on: false, keep: false, skip: 0, seen: [], now: null };
let lookPhoto = '', // where the photo is on this device
  lookBusy = null,
  lookTried = 0;
try {
  const saved = JSON.parse(localStorage.getItem(LOOK_KEY));
  look = { ...look, ...saved, asked: true };
  if (saved && !saved.asked) look.on = false; // saved back when it was on for everyone
} catch (e) {
  /* first run, or storage is blocked */
}
function saveLook() {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch (e) {
    /* works until the page is closed */
  }
}

/* ----- When ----- */
function lookSlot(now = new Date()) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)),
    week = Math.round((monday - new Date(2026, 11, 21)) / (7 * 86400000)),
    at = w =>
      LOOK_TIMES.map(([day, hour, kind, looks]) => ({
        from: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (w - week) * 7 + day - 1, hour),
        week: w,
        kind,
        looks
      }));
  const slot = [...at(week - 1), ...at(week)].filter(s => s.from <= now).pop();
  return { ...slot, key: dayKey(slot.from) };
}
// The same number on every device, so the iPad and the PC pick the same place
function lookNumber(text) {
  let n = 2166136261;
  for (const ch of text) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return (n >>> 0) / 4294967296;
}

/* ----- What it's about ----- */
async function wiki(url) {
  const stop = new AbortController(),
    timer = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error('Wikipedia answered ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}
const wikiApi = o =>
  wiki(
    'https://en.wikipedia.org/w/api.php?' +
      new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', redirects: 1, ...o })
  );
const wikiDay = d => wiki(`https://en.wikipedia.org/api/rest_v1/feed/featured/${dayKey(d).replace(/-/g, '/')}`);
const daysAgo = n => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};
const noTags = html => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
// Only photos that are free to use. Film posters and logos on Wikipedia aren't.
const freePhoto = url => /\/commons\//.test(url || '') && /\.jpe?g(\?|$)/i.test(url);
const isLogo = file => /logo|poster|flag|map|icon|coat_of|seal_of|signature/i.test(file);
const fileIn = url => decodeURIComponent(url.split('?')[0].split('/').pop());
// The first few sentences. A full stop after an initial, like Samuel L. Jackson, isn't the end of one.
const sentences = (text, n) =>
  (text.replace(/\b([A-Z]|St|Mr|Dr|Mt|c|lit)\. /g, '$1.\u00a0').match(/[^.!?]+(?:[.!?]+(?!\s|$)[^.!?]*)*[.!?]*\s*/g) || [text])
    .slice(0, n)
    .join('')
    .trim();

async function lookNews(seen) {
  let d;
  try {
    d = await wikiDay(new Date());
  } catch (e) {
    d = await wikiDay(daysAgo(1)); // today's isn't there just after midnight
  }
  const out = [],
    year = new Date().getFullYear();
  const add = (page, line, big) => {
    const photo = page.originalimage,
      name = page.titles.normalized,
      all = [name, page.description, line, sentences(page.extract || '', 2)].join(' ');
    if (!photo || !freePhoto(photo.source) || isLogo(fileIn(photo.source)) || photo.width < 700 || seen.includes(name)) return;
    if (GRIM.test(all) || new RegExp(`[–-]${year}\\)`).test(all) || /^(list of|deaths in|\d{4} in )/i.test(name)) return;
    out.push({
      title: name,
      kicker: big ? 'In the news' : 'Everyone is reading about',
      line,
      text: sentences(page.extract || '', 3),
      file: fileIn(photo.source),
      page: page.content_urls.desktop.page
    });
  };
  for (const n of d.news || []) {
    const story = noTags(n.story).replace(/\s*\((pictured|[^)]*pictured)\)/gi, '').replace(/ ([.,])/g, '$1');
    if (!GRIM.test(story)) for (const p of n.links) add(p, story, true);
  }
  for (const p of (d.mostread && d.mostread.articles) || []) add(p, '', false);
  return out;
}
async function lookPlace(seen, key) {
  const left = PLACES.filter(p => !seen.includes(p)),
    name = (left.length ? left : PLACES)[Math.floor(lookNumber(key) * (left.length || PLACES.length))];
  const r = await wikiApi({
      prop: 'pageimages|extracts|description|info|coordinates',
      piprop: 'original',
      exintro: 1,
      explaintext: 1,
      inprop: 'url',
      titles: name
    }),
    p = r.query.pages[0];
  if (!p.original || !freePhoto(p.original.source)) return [];
  return [
    {
      title: p.title,
      asked: name,
      kicker: 'Today you are in',
      line: firstUpper(p.description || ''),
      text: sentences(p.extract || '', 2).replace(/\s*\([^()]*\)/g, ''),
      file: fileIn(p.original.source),
      page: p.fullurl,
      at: p.coordinates ? [p.coordinates[0].lat, p.coordinates[0].lon] : null
    }
  ];
}
// Wikipedia picks one picture every day. This takes one from the last few years.
async function lookPicture(seen, key) {
  const d = daysAgo(0),
    back = 30 + Math.floor(lookNumber(key) * 1800);
  // Counted from a fixed day, so it doesn't matter when each device looks
  const [y, m, day] = key.split('-').map(Number),
    r = await wikiDay(new Date(y || d.getFullYear(), (m || 1) - 1, (parseInt(day) || 1) - back)),
    i = r.image;
  if (!i || !freePhoto(i.image.source) || i.image.width < i.image.height * 1.15 || seen.includes(i.title)) return [];
  const about = noTags(i.description && (i.description.html || i.description.text));
  if (GRIM.test(about)) return [];
  const name = i.title.replace(/^File:/, '').replace(/\.\w+$/, '');
  return [
    {
      title: short(sentences(about, 1) || name, 90),
      asked: i.title,
      kicker: 'One good photograph',
      line: '',
      text: about,
      file: i.title.replace(/^File:/, ''),
      page: i.file_page
    }
  ];
}
// Who took it, and a copy that's the right size for the screen
async function lookFile(file) {
  const r = await wikiApi({
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: 1280,
      iiextmetadatafilter: 'Artist|LicenseShortName',
      titles: 'File:' + file
    }),
    i = r.query.pages[0].imageinfo[0],
    m = i.extmetadata || {};
  return {
    img: i.thumburl || i.url,
    credit: [short(noTags(m.Artist && m.Artist.value), 40), m.LicenseShortName && m.LicenseShortName.value].filter(Boolean).join(', '),
    file: i.descriptionurl
  };
}
// The strongest colour in the photo, for the headings
async function lookColour(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = h('canvas', { width: 40, height: 30 }),
    x = c.getContext('2d');
  x.drawImage(img, 0, 0, 40, 30);
  const px = x.getImageData(0, 0, 40, 30).data,
    hues = new Array(12).fill(0);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]],
      hi = Math.max(r, g, b),
      d = hi - Math.min(r, g, b);
    if (d < 25) continue;
    const hue = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hues[Math.floor(hue * 2) % 12] += d;
  }
  const top = hues.indexOf(Math.max(...hues));
  return Math.max(...hues) ? top * 30 + 15 : 210;
}

async function makeLook(slot) {
  const find = { news: lookNews, place: lookPlace, photo: lookPicture }[slot.kind];
  for (let go = 0; go < 6; go++) {
    const list = await find(look.seen, `${slot.key}-${look.skip}-${go}`),
      it = list[0];
    if (!it) {
      if (slot.kind === 'news') break; // asking again gives the same news
      continue;
    }
    const photo = await lookFile(it.file);
    let src = photo.img,
      hue = 210;
    try {
      const r = await fetch(photo.img);
      if (!r.ok) throw new Error('No photo');
      const store = await caches.open(LOOK_STORE),
        blob = await r.blob();
      await store.put('look-photo', new Response(blob));
      src = URL.createObjectURL(blob);
      hue = await lookColour(src);
    } catch (e) {
      /* shown straight from Wikipedia instead */
    }
    return { src, now: { ...it, ...photo, hue, slot: slot.key, kind: slot.kind, look: slot.looks[(((slot.week + look.skip) % 3) + 3) % 3] } };
  }
  throw new Error('Nothing good turned up');
}

/* ----- Changing it ----- */
async function checkLook(force) {
  if (!look.on || lookBusy || !isWide()) return;
  const slot = lookSlot();
  if (!force && look.now && (look.keep || look.now.slot === slot.key)) return;
  // No internet, so leave what's there and try again in ten minutes
  if (!force && Date.now() - lookTried < 10 * 60000) return;
  lookTried = Date.now();
  if (!force && look.now) look.skip = 0;
  lookBusy = makeLook(slot);
  try {
    const { src, now } = await lookBusy;
    if (lookPhoto.startsWith('blob:')) URL.revokeObjectURL(lookPhoto);
    lookPhoto = src;
    look.now = now;
    look.seen = [...look.seen, now.asked || now.title].slice(-40);
    saveLook();
    if (look.on && route().page === 'home') redrawLook();
    return true;
  } catch (e) {
    return false;
  } finally {
    lookBusy = null;
  }
}
function redrawLook() {
  const said = $('reply').textContent;
  draw();
  if (said) say(said);
}
async function openLook() {
  if (look.now) {
    try {
      const saved = await (await caches.open(LOOK_STORE)).match('look-photo');
      lookPhoto = saved ? URL.createObjectURL(await saved.blob()) : look.now.img;
    } catch (e) {
      lookPhoto = look.now.img;
    }
    if (route().page === 'home') redrawLook();
  }
  checkLook();
}
function changeLook() {
  if (!isWide()) return 'The designs are only for the iPad and the PC.';
  look.on = true;
  look.keep = false;
  look.skip++;
  saveLook();
  checkLook(true).then(ok => ok === false && say('I could not get a new design. Check the Wi-Fi and try again.'));
  return 'Finding a new design.';
}
function keepLook(keep) {
  if (!lookReady()) return 'There is no design up to keep.';
  look.keep = keep;
  saveLook();
  if (route().page === 'home') draw();
  return keep ? 'Kept. It stays until you let it change again.' : 'It will change at the next time again.';
}
function stopLook(on = false) {
  look.on = on;
  saveLook();
  if (route().page === 'home') draw();
  else if (!on) go('home');
  if (on) checkLook();
  return on ? 'The home screen redesigns itself again.' : 'Back to your normal home. Say new design to bring it back.';
}
const lookReady = () => look.on && !!look.now && !!lookPhoto && isWide();
function lookCommand(l) {
  if (/^(?:(?:show|give|get)(?: me)? |make )?(?:a |the )?(?:new|another|different|next) (?:design|redesign|look)$|^(?:redesign|change (?:the |my )?(?:design|look|home ?screen))(?: yourself)?$/.test(l)) return changeLook();
  if (/^keep (?:this|the) (?:design|look|one)$/.test(l)) return keepLook(true);
  if (/^(?:show |use |go back to )?(?:the |my )?(?:normal|old|usual) (?:home|design|look)(?: ?screen)?$|^(?:back to |show )the orbit$|^(?:stop|turn off) (?:the )?(?:redesigns?|designs?)(?:ing)?$/.test(l)) return stopLook();
  return null;
}

/* ----- The page. Every look has the same pieces, and style.css puts them somewhere different ----- */
function drawLook(view) {
  const n = look.now,
    { first } = homeScene(),
    big = n.look === 'paper' || n.look === 'live' ? n.line || n.title : n.title,
    piece = (name, ...kids) => h('div', { className: 'lk-' + name }, ...kids);
  document.body.classList.add('look', 'look-' + n.look);
  document.body.style.setProperty('--hue', n.hue);
  const photo = h('img', { className: 'lk-photo', src: lookPhoto, alt: n.title });
  photo.onerror = () => {
    // The saved photo is gone, so show the orbit until there's a new one
    lookPhoto = '';
    if (route().page === 'home') draw();
    checkLook(true);
  };
  const menu = h('div', { className: 'lk-menu', hidden: true });
  menu.append(
    h('button', { onclick: () => say(changeLook()) }, 'Another one'),
    h('button', { onclick: () => say(keepLook(!look.keep)) }, look.keep ? 'Let it change' : 'Keep this one'),
    h('button', { onclick: () => say(stopLook()) }, 'Normal home')
  );
  const jobs = todayRows(first).map(r =>
    h('button', { className: 'lk-job', onclick: r.open }, h('b', null, r.top), h('span', null, r.under))
  );
  const page = h(
    'div',
    { className: 'lk' + (big.length > 60 ? ' longest' : big.length > 18 || /\S{10}/.test(big) ? ' long' : '') },
    photo,
    piece('shape'),
    piece('mast', { paper: 'The Homebase Times', live: 'Live', cover: 'Homebase', ticket: 'Boarding pass' }[n.look] || ''),
    piece('subject', h('i', null, n.kicker), h('h1', null, big), n.text && n.text !== big ? h('p', null, n.text) : null),
    piece('time', h('span', { id: 'clock' }), h('b', { id: 'date' }), h('span', { id: 'weather' })),
    piece('jobs', h('i', null, 'Today'), ...jobs),
    h(
      'nav',
      { className: 'lk-nav' },
      ...['College', 'Projects', 'Life'].map(a => h('button', { onclick: () => go('area', a) }, a)),
      h('button', { onclick: () => go('note', 'Gym') }, isSick() ? 'No gym today' : db.gym.last === dayKey() ? 'Gym done' : SPLIT[db.gym.next]),
      h('button', { onclick: () => go('games') }, 'Games')
    ),
    piece(
      'credit',
      h('a', { href: n.page, target: '_blank', rel: 'noopener' }, 'Read about it'),
      h('a', { href: n.file, target: '_blank', rel: 'noopener' }, n.credit ? `Photo: ${n.credit}` : 'Photo'),
      h('button', { onclick: () => (menu.hidden = !menu.hidden) }, 'Change'),
      menu
    )
  );
  if (n.look === 'ticket') {
    const [lat, lon] = n.at || [0, 0];
    page.querySelector('.lk-shape').append(
      h('b', null, short(db.settings.town, 14)),
      h('span', null, n.at ? `${kmTo(lat, lon).toLocaleString('en-IE')} km` : 'to'),
      h('b', null, short(n.title, 16))
    );
  }
  view.append(page);
  drawClock();
  drawWeather();
}
function kmTo(lat, lon) {
  const r = Math.PI / 180,
    { lat: a, lon: b } = db.settings,
    x = Math.sin(((lat - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(lat * r) * Math.sin(((lon - b) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(x)));
}

function lookSettings() {
  const on = h('input', { type: 'checkbox', checked: look.on });
  on.onchange = () => say(stopLook(on.checked) && (on.checked ? 'The home screen will redesign itself.' : 'The home screen stays as the photo.'));
  return h(
    'div',
    null,
    h('h2', null, 'Redesigns'),
    soft(
      'The home screen becomes a different page at Sunday midnight, Tuesday midnight and Friday morning, about the news, a place or a photo from Wikipedia. For this device only, and not on phones.'
    ),
    h('label', { className: 'tick' }, on, 'Let the home screen redesign itself')
  );
}
