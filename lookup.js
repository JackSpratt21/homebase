// Where Hey Homebase goes when what it already knows isn't enough: the forecast, one of my notes,
// past team meetings, the horse market or the web. Also what I ask it to remember, and spoken reminders.
'use strict';

/* ----- Looking things up ----- */
async function getJson(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('No answer from there.');
  return r.json();
}

async function lookForecast(signal) {
  const s = db.settings,
    j = await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&timezone=auto&forecast_days=7` +
        '&hourly=temperature_2m,precipitation_probability,weather_code' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset',
      signal
    ),
    d = j.daily,
    hr = j.hourly,
    now = `${dayKey()}T${pad(new Date().getHours())}:00`,
    from = Math.max(0, hr.time.indexOf(now));
  return [
    `Forecast for ${s.town}, from Open-Meteo.`,
    ...d.time.map(
      (day, i) =>
        `${DAYS[fromKey(day).getDay()]} ${day}: ${skyName(d.weather_code[i])}, ${Math.round(d.temperature_2m_min[i])} to ${Math.round(d.temperature_2m_max[i])} degrees, ${d.precipitation_probability_max[i]}% chance of rain, wind up to ${Math.round(d.wind_speed_10m_max[i])} km/h, sun up ${d.sunrise[i].slice(11)}, down ${d.sunset[i].slice(11)}`
    ),
    'Hour by hour:',
    ...hr.time
      .slice(from, from + 24)
      .map(
        (t, i) =>
          `${t.replace('T', ' ')}: ${Math.round(hr.temperature_2m[from + i])} degrees, ${skyName(hr.weather_code[from + i])}, ${hr.precipitation_probability[from + i]}% chance of rain`
      )
  ].join('\n');
}

function lookNote(name) {
  const t = guessNote(name);
  if (!t) return '';
  return [t, ...childrenOf(t)]
    .map(x => `## ${x}\n${db.notes[x].text}`)
    .join('\n\n')
    .slice(0, 14000);
}

function lookMeetings(about) {
  const all = [db.meeting, ...(db.meetings || [])].filter(m => m && m.turns && m.turns.length),
    want = words(about),
    hits = m => {
      const said = words(`${m.topic} ${m.turns.map(t => t.text).join(' ')}`);
      return want.filter(w => said.includes(w)).length;
    },
    // The ones about it first, and the newest when it's a draw
    best = all
      .map((m, i) => ({ m, i, score: hits(m) }))
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, 2);
  return best
    .map(({ m }) => {
      const turns = m.turns.map(t => `${t.me ? 'Me' : t.who || t.name}: ${short(plain(t.text), 900)}`).join('\n');
      // The end is kept, because that's where the boss sums up
      return `Meeting on ${m.day}, about ${short(m.topic, 200)}\n${turns.length > 9000 ? '…' + turns.slice(-9000) : turns}`;
    })
    .join('\n\n');
}

async function lookHorses() {
  const { db: market, man } = await openHorseDb(),
    x = horseSummary(market);
  return [
    `Horse market data from my tracker, last updated ${man.updated}.`,
    `Middle sale price by month: ${x.months.map(m => `${m.month} ${euro(m.mid)} (${m.n} sold)`).join(', ')}`,
    `Last two weeks of news: ${x.ups} things that might push prices up, ${x.downs} that might push them down.`,
    ...x.news.slice(0, 6).map(n => `- ${n.title}. ${n.note || ''}`),
    'Where prices are heading:',
    ...x.outlook.map(o => `- ${o.breed_group}: ${o.sentence}`),
    'Latest sales:',
    ...x.sales.map(s => `- ${s.source}: ${s.sale_name}, ${s.sale_date}${s.lots_offered ? `, ${s.lots_sold || 0} of ${s.lots_offered} sold` : ''}`)
  ].join('\n');
}

// Gemini's own Google search isn't free any more, so this reads Wikipedia itself,
// and asks Gemini to open a news search and a web search page
async function lookWikipedia(about, signal) {
  const j = await getJson(
    'https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrlimit=3' +
      '&prop=extracts&explaintext=1&exintro=1&exlimit=3&gsrsearch=' +
      encodeURIComponent(about),
    signal
  );
  return Object.values(j.query?.pages || {})
    .sort((a, b) => a.index - b.index)
    .map(p => `From Wikipedia, ${p.title}: ${(p.extract || '').slice(0, 2500)}`)
    .join('\n\n');
}
async function lookNewsPages(about, signal) {
  const q = encodeURIComponent(about),
    r = await askGemini(
      `Open these two pages and write down what they say that helps with: ${about}\n` +
        `https://news.google.com/rss/search?q=${q}&hl=en-IE&gl=IE&ceid=IE:en\n` +
        `https://html.duckduckgo.com/html/?q=${q}\n\n` +
        `Today is ${dayKey()}. Up to ten short facts, newest first, each with its date and where it's from. Only what's on the pages, and nothing from memory.`,
      signal,
      { tools: [{ urlContext: {} }], whole: true, perModel: 20000, models: QUICK }
    ),
    opened = (r.urlContextMetadata?.urlMetadata || []).some(m => m.urlRetrievalStatus === 'URL_RETRIEVAL_STATUS_SUCCESS');
  // If neither page opened, whatever it wrote is a guess
  return opened ? `From the web just now:\n${r.text}` : '';
}
async function lookWeb(about, signal) {
  const got = await Promise.allSettled([lookNewsPages(about, signal), lookWikipedia(about, signal)]);
  return got.map(x => (x.status === 'fulfilled' ? x.value : '')).filter(Boolean).join('\n\n');
}

// what is like "forecast" or "web: who won the match". Gives back what it found, or '' for nothing.
async function lookUp(what, signal) {
  const [, kind, about] = what.match(/^(\w+)\s*:?\s*([\s\S]*)$/) || [];
  try {
    if (kind === 'forecast') return await lookForecast(signal);
    if (kind === 'note') return lookNote(about);
    if (kind === 'meetings') return lookMeetings(about);
    if (kind === 'horses') return await lookHorses();
    if (kind === 'web') return await lookWeb(about, signal);
  } catch (e) {
    if (signal.aborted) throw e;
  }
  return '';
}

/* ----- What it remembers about me ----- */
const REMEMBER_MOST = 60;
function memoryCommand(c) {
  let m;
  db.remembered = db.remembered || [];
  if ((m = c.match(/^remember\s+(?:that\s+)?(?!to\b)(.+)$/i))) {
    const fact = firstUpper(m[1]);
    if (db.remembered.some(f => f.toLowerCase() === fact.toLowerCase())) return 'I already know that.';
    if (db.remembered.length >= REMEMBER_MOST) return "I can't remember any more. Clear some out in Settings, under Hey Homebase.";
    remember();
    db.remembered = [...db.remembered, fact];
    save();
    return "Okay, I'll remember that.";
  }
  if ((m = c.match(/^forget\s+(?:that\s+|about\s+)?(.+)$/i))) {
    const want = words(m[1]),
      score = f => want.filter(w => words(f).includes(w)).length,
      best = [...db.remembered].sort((a, b) => score(b) - score(a))[0];
    if (!best || !score(best)) return "I don't have anything like that remembered.";
    remember();
    db.remembered = db.remembered.filter(f => f !== best);
    save();
    return `Forgotten: ${best}`;
  }
  return null;
}

/* ----- Reminders it says out loud, on this device ----- */
const PING_KEY = 'homebase-pings';
let pings = [];
try {
  pings = JSON.parse(localStorage.getItem(PING_KEY)) || [];
} catch (e) {
  /* none saved, or storage is blocked */
}
function savePings() {
  try {
    localStorage.setItem(PING_KEY, JSON.stringify(pings));
  } catch (e) {
    /* works until the page is closed */
  }
}
const pingTime = at => {
  const d = new Date(at),
    day = dayKey(d);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}${day === dayKey() ? '' : daysUntil(day) === 1 ? ' tomorrow' : ` on ${shortDate(day)}`}`;
};
// "reminder 2026-12-24 21:30 check the oven"
function pingCommand(c) {
  if (/^clear (?:my |the |all )*reminders?$/i.test(c)) {
    pings = [];
    savePings();
    return 'All your reminders are cleared.';
  }
  const m = c.match(/^reminder\s+(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})\s+(.+)$/i);
  if (!m) return null;
  const at = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime();
  if (!(at > Date.now())) return 'That time has already gone.';
  pings = [...pings, { at, text: m[6] }].sort((a, b) => a.at - b.at);
  savePings();
  return `I'll remind you at ${pingTime(at)}, as long as Homebase is open.`;
}
function checkPings() {
  // Not while you're talking to it or to the team
  if (!pings.length || pings[0].at > Date.now() || recording) return;
  const { at, text } = pings.shift(),
    late = Date.now() - at > 5 * 60000;
  savePings();
  const line = `${late ? `Reminder from ${pingTime(at)}` : 'Reminder'}: ${text}`;
  if (typeof wakeScreen === 'function') wakeScreen();
  beep(true);
  say(line);
  speak(line);
}
if (!OWN_APP) setInterval(checkPings, 1000); // the team's app shares them, but only Homebase says them

function assistantSettings() {
  const known = db.remembered || [],
    list = (items, empty) => (items.length ? h('ul', { className: 'known' }, ...items) : soft(empty)),
    row = (text, drop) => h('li', null, h('span', null, text), h('button', { type: 'button', className: 'quiet', onclick: drop }, 'Remove'));
  return h(
    'section',
    null,
    h('h2', null, 'Hey Homebase'),
    soft('Say "remember that…" and it keeps it here, and uses it when it answers you. Gemini sees these, so leave out anything private.'),
    list(
      known.map(f =>
        row(f, () => {
          db.remembered = db.remembered.filter(x => x !== f);
          save();
          draw(true);
        })
      ),
      'Nothing remembered yet.'
    ),
    pings.length ? h('h3', null, 'Reminders on this device') : null,
    pings.length
      ? list(
          pings.map(p =>
            row(`${pingTime(p.at)}: ${p.text}`, () => {
              pings = pings.filter(x => x !== p);
              savePings();
              draw(true);
            })
          )
        )
      : null
  );
}
