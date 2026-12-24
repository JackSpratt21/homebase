// Horse app page: live market data from the horse price tracker.
// The tracker publishes its public database (sale results and news headlines, no private notes)
// to JackSpratt21/yardstick-market-data once a day. Homebase downloads it, keeps one copy,
// and reads it with sql.js.
'use strict';

const HORSE_DATA = 'https://raw.githubusercontent.com/JackSpratt21/yardstick-market-data/main/';
const HORSE_LINKS = [
  ['Full app overview, with screenshots', 'https://claude.ai/artifact/8RjkQacFnBQ9EJ4jfkpU6K'],
  ['Live price charts', 'https://claude.ai/artifact/41qvZrr2jvvgHmXhGGEiXd'],
  ['Market news', 'https://claude.ai/artifact/PCAKaomAVgPLmprHowhcjR'],
  ['How it works (doc)', 'https://claude.ai/artifact/VXNwZgnmY7Vt4FNtkysDWU'],
  ['Code on GitHub', 'https://github.com/JackSpratt21/Horse-ai-prices']
];
let horseDb = null;

function loadScript(src) {
  return new Promise((done, fail) => {
    const s = h('script', { src });
    s.onload = done;
    s.onerror = () => fail(new Error('Could not load ' + src));
    document.head.append(s);
  });
}

async function openHorseDb() {
  if (horseDb) return horseDb;
  const man = await (await fetch(HORSE_DATA + 'manifest.json', { cache: 'no-cache' })).json();
  const store = 'caches' in window ? await caches.open('horse-data') : null,
    name = HORSE_DATA + 'db-' + man.sha256;
  let res = store && (await store.match(name));
  if (!res) {
    const r = await fetch(HORSE_DATA + man.file, { cache: 'no-cache' });
    if (!r.ok) throw new Error('The market data did not download.');
    if (!('DecompressionStream' in window)) throw new Error('This browser is too old to open the market data.');
    const raw = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    res = new Response(raw);
    if (store) {
      for (const k of await store.keys()) await store.delete(k);
      await store.put(name, res.clone());
    }
  }
  if (!window.initSqlJs) await loadScript('lib/sql-wasm.js');
  const SQL = await initSqlJs({ locateFile: f => 'lib/' + f });
  horseDb = { db: new SQL.Database(new Uint8Array(await res.arrayBuffer())), man };
  return horseDb;
}

function horseRows(db, sql, args) {
  const st = db.prepare(sql),
    out = [];
  if (args) st.bind(args);
  while (st.step()) out.push(st.getAsObject());
  st.free();
  return out;
}
const euro = n => '€' + Math.round(n).toLocaleString('en-IE');
const median = a => {
  const s = [...a].sort((x, y) => x - y),
    m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function horsePriceGraph(points) {
  const W = innerWidth > 700 ? 620 : 350,
    H = 200,
    L = 54,
    R = 14,
    T = 14,
    B = 30,
    vals = points.map(p => p.mid),
    lo = 0,
    hi = Math.ceil(Math.max(...vals) / 1000) * 1000 || 1000;
  const x = i => (points.length === 1 ? (L + W - R) / 2 : L + (i / (points.length - 1)) * (W - L - R)),
    y = v => T + ((hi - v) / (hi - lo)) * (H - T - B);
  let s = '';
  for (let k = 0; k <= hi; k += hi / 4)
    s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(k)}" y2="${y(k)}"/><text x="${L - 8}" y="${y(k) + 5}" text-anchor="end">${euro(k)}</text>`;
  s += `<polyline class="trend-line" points="${points.map((p, i) => `${x(i)},${y(p.mid)}`).join(' ')}"/>`;
  points.forEach((p, i) => (s += `<circle class="point" cx="${x(i)}" cy="${y(p.mid)}" r="4"/>`));
  const mon = m => new Date(m + '-01').toLocaleString('en-IE', { month: 'short', year: '2-digit' });
  s += `<text x="${L}" y="${H - 6}">${mon(points[0].month)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${mon(points[points.length - 1].month)}</text>`;
  const box = h('div', { className: 'weight-graph' });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Typical sale price by month">${s}</svg>`;
  return box;
}

// The numbers and news on the page, also used when Hey Homebase is asked about the market
function horseSummary(db) {
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const news = horseRows(
    db,
    `SELECT title, note, url, direction, published FROM news_items
     WHERE published >= ? ORDER BY importance DESC, published DESC`,
    [since]
  );
  const ups = news.filter(n => n.direction === 'up').length,
    downs = news.filter(n => n.direction === 'down').length;
  const lots = horseRows(
    db,
    `SELECT substr(s.sale_date, 1, 7) AS month, l.price_eur AS p FROM auction_lots l
     JOIN auction_sales s ON s.id = l.sale_id
     WHERE l.sold = 1 AND l.price_eur > 0 ORDER BY s.sale_date`
  );
  const byMonth = {};
  lots.forEach(r => (byMonth[r.month] = byMonth[r.month] || []).push(r.p));
  const months = Object.keys(byMonth)
    .sort()
    .slice(-12)
    .map(m => ({ month: m, mid: median(byMonth[m]), n: byMonth[m].length }));
  const sales = horseRows(
    db,
    `SELECT s.sale_name, s.sale_date, s.lots_sold, s.lots_offered, src.name AS source
     FROM auction_sales s JOIN sources src ON src.id = s.source_id
     ORDER BY s.sale_date DESC LIMIT 5`
  );
  const outlook = horseRows(
    db,
    `SELECT breed_group, sentence FROM breed_outlook
     WHERE country = 'ALL' AND age_band = 'all' AND direction IS NOT NULL ORDER BY sales_n DESC`
  );
  return { news, ups, downs, months, sales, outlook };
}

function horseLive(box) {
  box.replaceChildren(soft('Loading the latest market data…'));
  openHorseDb()
    .then(({ db, man }) => {
      const { news, ups, downs, months, sales, outlook } = horseSummary(db);
      box.replaceChildren(
        soft(`Market data from ${shortDate(man.updated)}. It updates by itself every day.`),
        h('h2', null, 'Market mood'),
        h(
          'p',
          null,
          `In the last two weeks: ${plural(downs, 'thing')} that might push prices down and ${ups} that might push them up.`
        ),
        h(
          'ul',
          null,
          ...news.slice(0, 5).map(n =>
            h(
              'li',
              null,
              h('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.title),
              h('br'),
              soft(`${n.direction === 'up' ? 'Might push prices up' : n.direction === 'down' ? 'Might push prices down' : 'No clear effect'}. ${n.note || ''}`)
            )
          )
        ),
        months.length ? h('h2', null, 'Typical sale price, all breeds') : null,
        months.length ? horsePriceGraph(months) : null,
        months.length
          ? soft(`Middle price of horses sold each month. Latest: ${euro(months[months.length - 1].mid)} from ${months[months.length - 1].n} sold.`)
          : null,
        h('h2', null, 'Where prices are heading'),
        h('ul', null, ...outlook.map(o => h('li', null, h('b', null, o.breed_group + ': '), o.sentence))),
        h('h2', null, 'Latest sales'),
        h(
          'ul',
          null,
          ...sales.map(s =>
            h(
              'li',
              null,
              `${s.source}: ${s.sale_name}, ${shortDate(s.sale_date)}` +
                (s.lots_offered ? ` (${s.lots_sold || 0} of ${s.lots_offered} sold)` : '')
            )
          )
        ),
        soft('The notes on prices are the tracker’s opinion, not a prediction.')
      );
    })
    .catch(e =>
      box.replaceChildren(
        soft((e.message || 'Something went wrong.') + ' Check the internet connection and open this page again.')
      )
    );
}

function horsePanel() {
  const live = h('div', { className: 'horse-live' });
  horseLive(live);
  return [
    h(
      'div',
      { className: 'chips' },
      ...HORSE_LINKS.map(([name, url]) => h('a', { className: 'chip', href: url, target: '_blank', rel: 'noopener' }, name))
    ),
    live
  ];
}
