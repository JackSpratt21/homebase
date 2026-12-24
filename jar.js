// The jar: a tiny forest under glass that lives by the real weather where I live. It rains in there when it's
// raining here, the pond freezes when it freezes, and the trees grow with the warmth and rain of each real day.
// The weather comes from Open-Meteo, which needs no key. The sun, moon and seasons are worked out from the date.
// Nothing has to be looked after. Days when Homebase wasn't open are filled in the next time it is.
'use strict';

const JAR_KEY = 'homebase-jar';
const JAR_PLANTED = '2026-12-23'; // the same on every device, so they all grow the same forest
const JAR_W = 600,
  JAR_H = 660;
// Each finished day is kept as [coldest, warmest, mm of rain, cm of snow]
let jarSaved = { days: {}, now: null },
  jar = null, // the one on the page now
  jarLoading = null;
try {
  jarSaved = { ...jarSaved, ...JSON.parse(localStorage.getItem(JAR_KEY)) };
} catch (e) {
  /* first run, or storage is blocked */
}

/* ----- Small sums ----- */
const jarClamp = n => Math.max(0, Math.min(1, n));
const jarEase = (from, to, n) => {
  const k = jarClamp((n - from) / (to - from));
  return k * k * (3 - 2 * k);
};
const jarDayOn = (key, n) => {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
};
const jarDaysFrom = (a, b) => {
  const at = k => Date.UTC(...k.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
  return Math.round((at(b) - at(a)) / 86400000);
};
// The same "random" numbers every time, so a tree keeps its shape as it grows
function jarDice(seed) {
  let n = seed * 7919 + 13;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Mixes two colours written as [r, g, b]
const jarMix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const jarRgb = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;

/* ----- The weather ----- */
// 0 is New Year's Day in Ireland. South of the equator it's half a year out.
function jarSeason(date) {
  const n = (date - new Date(date.getFullYear(), 0, 1)) / 86400000;
  return db.settings.lat < 0 ? (n + 182) % 365 : n;
}
// What a normal day is like at this time of year, for days with no reading
function normalJarDay(season) {
  const warm = 10.5 - 5 * Math.cos(((season - 25) / 365) * 2 * Math.PI);
  return [warm - 3, warm + 3, 3, 0];
}
const jarDay = key => jarSaved.days[key] || normalJarDay(jarSeason(new Date(key + 'T12:00')));
// How much a day helps the trees: nothing under 5°, and less when it's been dry
const jarGrowth = ([low, high], rain14) => jarClamp(((low + high) / 2 - 5) / 12) * (0.4 + 0.6 * jarClamp(rain14 / 25));

function loadJar() {
  if (jarLoading) return jarLoading;
  const { lat, lon } = db.settings,
    last = Object.keys(jarSaved.days).sort().pop(),
    back = last ? Math.min(92, Math.max(15, jarDaysFrom(last, dayKey()) + 1)) : 92;
  jarLoading = (async () => {
    try {
      const r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
          '&current=temperature_2m,weather_code,wind_speed_10m,cloud_cover' +
          '&daily=temperature_2m_min,temperature_2m_max,precipitation_sum,snowfall_sum' +
          `&past_days=${back}&forecast_days=2&timezone=auto`
      );
      if (!r.ok) throw new Error('Open-Meteo answered ' + r.status);
      const j = await r.json(),
        today = j.current.time.slice(0, 10),
        days = { ...jarSaved.days };
      let low = null,
        tonight = null;
      j.daily.time.forEach((key, i) => {
        const day = ['temperature_2m_min', 'temperature_2m_max', 'precipitation_sum', 'snowfall_sum'].map(k => j.daily[k][i]);
        if (key === today) low = day[0];
        if (key > today) tonight = day[0];
        if (key < today && day.every(Number.isFinite)) days[key] = day;
      });
      const c = j.current;
      if (!Number.isFinite(c.temperature_2m) || !Number.isFinite(c.weather_code)) throw new Error('No reading');
      // Moved house in Settings while this was on its way
      if (lat !== db.settings.lat || lon !== db.settings.lon) return;
      jarSaved = {
        days,
        now: {
          at: Date.now(),
          lat,
          lon,
          temp: c.temperature_2m,
          code: c.weather_code,
          wind: c.wind_speed_10m || 0,
          cloud: Number.isFinite(c.cloud_cover) ? c.cloud_cover : 50,
          low,
          tonight
        }
      };
      try {
        localStorage.setItem(JAR_KEY, JSON.stringify(jarSaved));
      } catch (e) {
        /* works until the page is closed */
      }
    } catch (e) {
      /* offline, so it goes by the last reading, or the time of year */
    } finally {
      jarLoading = null;
    }
    if (jar) freshJar();
  })();
  return jarLoading;
}
const jarReading = () => {
  const n = jarSaved.now;
  return n && n.lat === db.settings.lat && n.lon === db.settings.lon && Date.now() - n.at < 3 * 3600000 ? n : null;
};

// How high the sun is, in degrees. Under 0 is below the horizon.
function jarSun(date, at = db.settings) {
  const r = Math.PI / 180,
    { lat, lon } = at,
    n = (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000,
    a = ((2 * Math.PI) / 365) * (n - 0.5),
    tilt = 0.006918 - 0.399912 * Math.cos(a) + 0.070257 * Math.sin(a) - 0.006758 * Math.cos(2 * a) + 0.000907 * Math.sin(2 * a),
    drift = 229.18 * (0.000075 + 0.001868 * Math.cos(a) - 0.032077 * Math.sin(a) - 0.014615 * Math.cos(2 * a) - 0.040849 * Math.sin(2 * a)),
    turn = ((date.getUTCHours() * 60 + date.getUTCMinutes() + drift + 4 * lon) / 4 - 180) * r;
  return Math.asin(Math.sin(lat * r) * Math.sin(tilt) + Math.cos(lat * r) * Math.cos(tilt) * Math.cos(turn)) / r;
}
// 0 is a new moon, 0.5 is full
const jarMoon = date => ((((date - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) % 1) + 1) % 1;

// Everything the drawing needs to know
function jarState() {
  const date = new Date(),
    today = dayKey(date),
    n = jarReading(),
    season = jarSeason(date),
    normal = normalJarDay(season),
    past = Array.from({ length: 30 }, (_, i) => jarDay(jarDayOn(today, i - 30)));
  let grown = 0;
  const wet = [];
  for (let i = -14, end = jarDaysFrom(JAR_PLANTED, today); i < end; i++) {
    const day = jarDay(jarDayOn(JAR_PLANTED, i));
    wet.push(day[2]);
    if (i >= 0) grown += jarGrowth(day, wet.slice(-14).reduce((a, b) => a + b, 0));
  }
  let cover = 0;
  for (const [, high, , snow] of past.slice(-6)) cover = cover * (high > 6 ? 0.15 : high > 3 ? 0.6 : 0.95) + snow / 4;
  const mean = past.reduce((a, d) => a + (d[0] + d[1]) / 2, 0) / past.length;
  return finishJarState({
    date,
    season,
    real: !!n,
    temp: n ? n.temp : (normal[0] + normal[1]) / 2,
    code: n ? n.code : 2,
    wind: n ? n.wind : 10,
    cloud: n ? n.cloud : 40,
    low: n && n.low !== null ? n.low : normal[0],
    tonight: n && n.tonight !== null ? n.tonight : normal[0],
    sun: jarSun(date),
    moon: jarMoon(date),
    rain14: past.slice(-14).reduce((a, d) => a + d[2], 0),
    // A warm month brings spring on early, and a cold one holds it back
    early: Math.max(-12, Math.min(12, (mean - (normal[0] + normal[1]) / 2) * 4)),
    cover,
    grown
  });
}
function finishJarState(s) {
  const c = s.code,
    falls = c >= 51 && c !== 0;
  s.storm = c >= 95;
  s.fog = c === 45 || c === 48;
  // It snows in there when it snows here, and whenever it's 2° or colder
  const snowing = (c >= 71 && c <= 77) || c === 85 || c === 86;
  s.cold = Math.round(s.temp) <= 2;
  s.snow = snowing ? ([75, 86].includes(c) ? 1 : 0.7) : s.cold ? (falls ? 0.8 : 0.35) : 0;
  s.realSnow = snowing;
  s.rain = falls && !s.snow ? ([65, 67, 82, 99].includes(c) ? 1 : c <= 57 ? 0.3 : [61, 66, 80].includes(c) ? 0.5 : 0.75) : 0;
  s.frost = Math.max(jarEase(4, 0, s.temp), s.low <= 1 && s.date.getHours() < 11 ? 0.7 : 0);
  s.ice = s.temp <= 0 || (s.low <= -1 && s.temp < 3) ? 1 : 0;
  s.cover = jarClamp(Math.max(s.cover, s.snow ? 0.4 * s.snow + 0.15 : 0));
  s.light = jarEase(-9, 7, s.sun);
  s.grey = Math.max(jarClamp(s.cloud / 100) * 0.8, s.rain || s.snow || s.fog ? 0.85 : 0);
  return s;
}

/* ----- What grows ----- */
// [kind, across, front (1) to back (0), how grown it is on day one]. The rest come up from seed as it grows.
const JAR_TREES = [
  ['pine', 212, 0.05, 250],
  ['oak', 398, 0.2, 210],
  ['birch', 298, 0.0, 150],
  ['birch', 130, 0.32, 170],
  ['holly', 492, 0.42, 130],
  ['rowan', 84, 0.62, 85],
  ['pine', 520, 0.08, 110],
  ['oak', 176, 0.5, -8],
  ['birch', 452, 0.1, -25],
  ['holly', 64, 0.25, -45],
  ['rowan', 352, 0.02, -70],
  ['pine', 100, 0.02, -95],
  ['birch', 536, 0.5, -125],
  ['oak', 256, 0.12, -165],
  ['pine', 432, 0.0, -210],
  ['holly', 330, 0.3, -260]
];
const JAR_KINDS = {
  // tall: how tall it can get. out, turn, fall: the days its leaves open, change colour and drop
  pine: { tall: 330 },
  holly: { tall: 130 },
  oak: { tall: 265, out: 116, turn: 280, fall: 308, green: [84, 128, 62], gold: [186, 118, 48], bark: [92, 74, 60] },
  birch: { tall: 300, out: 98, turn: 266, fall: 292, green: [122, 164, 82], gold: [226, 180, 62], bark: [216, 214, 204] },
  rowan: { tall: 190, out: 104, turn: 262, fall: 296, green: [96, 146, 76], gold: [204, 82, 44], bark: [120, 100, 86] }
};
const jarTreeSize = (t, grown) => {
  const age = t[3] + grown;
  return age <= 0 ? 0 : 0.08 + 0.92 * (1 - Math.exp(-age / 170));
};
const jarTreesUp = s => JAR_TREES.filter(t => jarTreeSize(t, s.grown) > 0).length;
function jarLeaves(kind, s) {
  const k = JAR_KINDS[kind];
  if (!k.out) return { much: 1, gold: 0, fresh: 0 };
  const d = s.season,
    out = k.out - s.early;
  return {
    much: jarEase(out, out + 26, d) * (1 - jarEase(k.fall, k.fall + 34, d)),
    gold: jarEase(k.turn, k.turn + 30, d),
    fresh: 1 - jarEase(out + 12, out + 60, d)
  };
}
// Wild flowers and mushrooms: [name, first day, last day, how many]
const JAR_FLOWERS = [
  ['snowdrop', 18, 62, 16],
  ['daffodil', 62, 104, 11],
  ['bluebell', 106, 148, 26],
  ['foxglove', 152, 212, 7],
  ['daisy', 128, 262, 16],
  ['mushroom', 262, 330, 9]
];

/* ----- Drawing. The scene is 600 across, and scaled to fit ----- */
const jarGround = (x, front) => 452 + 72 * front + 9 * Math.sin(x / 88 + 1) - 14 * Math.sin((x / JAR_W) * Math.PI) * (1 - front);
const JAR_POND = { x: 282, y: 517, rx: 92, ry: 15 };
const jarPondSize = s => 0.78 + 0.4 * jarClamp(s.rain14 / 90);
const jarSheet = (w, ht, scale) => {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.ceil(w * scale));
  el.height = Math.max(1, Math.ceil(ht * scale));
  const c = el.getContext('2d');
  c.scale(scale, scale);
  return [el, c];
};
function jarOutline(c) {
  c.beginPath();
  c.moveTo(34, 572);
  c.lineTo(34, 262);
  c.bezierCurveTo(34, 112, 150, 32, 300, 32);
  c.bezierCurveTo(450, 32, 566, 112, 566, 262);
  c.lineTo(566, 572);
  c.bezierCurveTo(566, 606, 34, 606, 34, 572);
  c.closePath();
}
const jarBlob = (c, x, y, rx, ry = rx, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, 7);
  c.fill();
};
// Everything in there gets darker and bluer at night
const jarDim = (col, s) => jarMix(col, [26, 42, 74], (1 - s.light) * 0.66);

function paintJarSky(c, s) {
  const sun = s.sun,
    day = jarEase(-3, 12, sun),
    dusk = jarEase(-10, -1, sun) * (1 - jarEase(4, 14, sun)) * (1 - s.grey * 0.75),
    grey = s.grey,
    top = jarMix(jarMix([9, 14, 32], [60, 126, 184], day), jarMix([13, 18, 32], [122, 142, 160], day), grey),
    low = jarMix(jarMix(jarMix([24, 38, 66], [178, 214, 232], day), jarMix([26, 34, 50], [176, 188, 198], day), grey), [244, 156, 92], dusk * 0.85);
  const g = c.createLinearGradient(0, 30, 0, 470);
  g.addColorStop(0, jarRgb(jarMix(top, [92, 74, 122], dusk * 0.5)));
  g.addColorStop(1, jarRgb(low));
  c.fillStyle = g;
  c.fillRect(0, 0, JAR_W, 600);

  const clear = 1 - grey,
    dark = 1 - jarEase(-9, -2, sun),
    roll = jarDice(5);
  if (dark > 0 && clear > 0.25)
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(226,236,255,${dark * clear * (0.25 + roll() * 0.7)})`;
      jarBlob(c, 40 + roll() * 520, 40 + roll() * 330, 0.6 + roll() * 1.1);
    }
  if (dark > 0 && s.grey < 0.8) {
    // The real moon, with the lit part the right shape
    const lit = (1 - Math.cos(s.moon * 2 * Math.PI)) / 2,
      side = (s.moon < 0.5 ? 1 : -1) * (db.settings.lat < 0 ? -1 : 1),
      r = 19;
    c.save();
    c.translate(438, 136);
    c.globalAlpha = dark * (1 - s.grey * 0.8);
    if (lit > 0.05) {
      const halo = c.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 4);
      halo.addColorStop(0, `rgba(216,228,255,${0.28 * lit})`);
      halo.addColorStop(1, 'rgba(216,228,255,0)');
      c.fillStyle = halo;
      jarBlob(c, 0, 0, r * 4);
    }
    c.fillStyle = 'rgba(148,164,196,.22)';
    jarBlob(c, 0, 0, r);
    c.scale(side, 1);
    c.fillStyle = '#eef1f6';
    c.beginPath();
    c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    c.ellipse(0, 0, r * Math.abs(1 - 2 * lit), r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
    c.fill();
    c.restore();
  }
  if (sun > -2 && s.grey < 0.8) {
    // Low at the ends of the day and in winter
    const y = 330 - Math.min(1, sun / 62) * 230,
      x = s.date.getHours() < 13 ? 176 : 424,
      warm = 1 - jarEase(4, 25, sun),
      col = jarMix([255, 246, 214], [255, 188, 108], warm),
      halo = c.createRadialGradient(x, y, 8, x, y, 130);
    c.globalAlpha = 1 - s.grey * 0.9;
    halo.addColorStop(0, jarRgb(col, 0.75));
    halo.addColorStop(1, jarRgb(col, 0));
    c.fillStyle = halo;
    jarBlob(c, x, y, 130);
    c.fillStyle = jarRgb(col);
    jarBlob(c, x, y, 22);
    c.globalAlpha = 1;
  }
  // Hills a long way off
  const hill = (y, tall, wide, off, col) => {
    c.fillStyle = jarRgb(col);
    c.beginPath();
    c.moveTo(0, 600);
    for (let x = 0; x <= JAR_W; x += 12) c.lineTo(x, y - tall * (Math.sin(x / wide + off) * 0.6 + Math.sin(x / (wide * 0.43) + off * 2) * 0.4));
    c.lineTo(JAR_W, 600);
    c.fill();
  };
  const white = s.cover * 0.6;
  hill(404, 26, 92, 0.6, jarMix(low, jarDim(jarMix([92, 118, 122], [232, 238, 244], white), s), 0.42));
  hill(432, 20, 70, 2.4, jarMix(low, jarDim(jarMix([72, 102, 84], [232, 238, 244], white), s), 0.66));
}

function paintJarGround(c, s) {
  const d = s.season,
    summer = jarEase(85, 140, d) * (1 - jarEase(262, 320, d)),
    dry = summer * (1 - jarClamp(s.rain14 / 14)),
    white = Math.max(s.cover, s.frost * 0.42);
  const grass = f => jarDim(jarMix(jarMix(jarMix([92, 104, 62], [84, 138, 64], summer), [172, 156, 88], dry * 0.7), [236, 242, 248], white * (0.75 + 0.2 * f)), s);
  const g = c.createLinearGradient(0, 430, 0, 545);
  g.addColorStop(0, jarRgb(jarMix(grass(1), jarDim([40, 60, 50], s), 0.16 * (1 - white))));
  g.addColorStop(1, jarRgb(grass(0)));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 620);
  for (let x = 0; x <= JAR_W; x += 10) c.lineTo(x, jarGround(x, 0) - 4);
  c.lineTo(JAR_W, 620);
  c.fill();

  // Tufts, and the leaves that have come down
  const roll = jarDice(21);
  c.lineCap = 'round';
  for (let i = 0; i < 230; i++) {
    const x = 34 + roll() * 532,
      f = roll(),
      y = jarGround(x, f),
      tall = (2.5 + roll() * 6) * (0.6 + 0.4 * summer) * (0.6 + f * 0.5),
      lean = (roll() - 0.5) * 5;
    c.strokeStyle = jarRgb(jarMix(grass(f), roll() < 0.5 ? jarDim([38, 62, 34], s) : jarDim([176, 190, 112], s), 0.35 * (1 - white * 0.7)));
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x, y - tall * 0.6, x + lean, y - tall);
    c.stroke();
  }
  const litter = (d < 80 ? 1 - jarEase(20, 80, d) : jarEase(284, 330, d)) * (1 - s.cover * 0.85);
  for (let i = 0; i < 120 * litter; i++) {
    const x = 40 + roll() * 520,
      f = roll();
    c.fillStyle = jarRgb(jarDim(jarMix([198, 124, 46], [122, 72, 38], roll()), s), 0.85);
    jarBlob(c, x, jarGround(x, f), 2.9, 1.4, roll() * 3);
  }

  // The pond is higher after a wet fortnight
  const k = jarPondSize(s),
    { x, y } = JAR_POND,
    rx = JAR_POND.rx * k,
    ry = JAR_POND.ry * k;
  c.fillStyle = jarRgb(jarMix(grass(0), jarDim([74, 58, 42], s), 0.6 * (1 - s.cover * 0.7)));
  jarBlob(c, x, y + 1, rx + 5, ry + 3);
  const water = c.createLinearGradient(0, y - ry, 0, y + ry),
    skyish = jarMix(jarDim([132, 178, 204], s), jarDim([138, 152, 164], s), s.grey);
  water.addColorStop(0, jarRgb(s.ice ? jarDim([214, 232, 242], s) : skyish));
  water.addColorStop(1, jarRgb(s.ice ? jarDim([176, 206, 224], s) : jarMix(skyish, jarDim([30, 66, 88], s), 0.6)));
  c.fillStyle = water;
  jarBlob(c, x, y, rx, ry);
  if (s.ice) {
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 1;
    c.beginPath();
    for (const [a, b, e, f] of [[-0.5, -0.3, 0.1, 0.35], [0.1, 0.35, 0.55, -0.1], [-0.12, 0.08, 0.2, -0.6]]) {
      c.moveTo(x + a * rx, y + b * ry);
      c.lineTo(x + e * rx, y + f * ry);
    }
    c.stroke();
  }
  // Stones round the edge
  for (let i = 0; i < 9; i++) {
    const a = 0.3 + i * 0.68 + roll() * 0.3,
      r = 3 + roll() * 4,
      sx = x + Math.cos(a) * (rx + 5),
      sy = y + Math.sin(a) * (ry + 4);
    c.fillStyle = jarRgb(jarDim(jarMix([112, 114, 112], [150, 148, 140], roll()), s));
    jarBlob(c, sx, sy, r * 1.3, r * 0.8);
    if (white > 0.25) {
      c.fillStyle = jarRgb(jarDim([240, 245, 250], s), white);
      jarBlob(c, sx, sy - r * 0.35, r * 1.1, r * 0.4);
    }
  }

  for (const [i, [name, from, to, many]] of JAR_FLOWERS.entries()) {
    const at = jarDice(60 + i);
    for (let n = 0; n < many; n++) {
      const fx = 48 + at() * 504,
        front = 0.12 + at() * 0.86,
        late = at() * 16,
        early = i < 3 ? s.early : 0,
        size = jarEase(from - early + late, from - early + late + 9, d) * (1 - jarEase(to - late - 9, to - late, d)) * (0.75 + front * 0.5),
        fy = jarGround(fx, front);
      if (size < 0.05 || ((fx - x) / (rx + 10)) ** 2 + ((fy - y) / (ry + 7)) ** 2 < 1) continue;
      paintJarFlower(c, s, name, fx, fy, size, at);
    }
  }

  // The side of the jar shows what's under the grass
  const edge = q => 545 + 5 * Math.sin(q / 50) + 17 * Math.sin((q / JAR_W) * Math.PI);
  const band = (from, col) => {
    c.fillStyle = jarRgb(jarDim(col, s));
    c.beginPath();
    c.moveTo(0, 640);
    for (let q = 0; q <= JAR_W; q += 10) c.lineTo(q, edge(q) + from + 2 * Math.sin(q / 23 + from));
    c.lineTo(JAR_W, 640);
    c.fill();
  };
  band(0, jarMix([70, 48, 32], [46, 31, 22], jarClamp(s.rain14 / 60)));
  band(15, [104, 76, 50]);
  for (let i = 0; i < 90; i++) {
    const px = 30 + roll() * 540,
      py = edge(px) + 4 + roll() * 24,
      r = 1 + roll() * 3;
    c.fillStyle = jarRgb(jarDim(jarMix([92, 76, 60], [168, 158, 142], roll()), s));
    jarBlob(c, px, py, r * 1.3, r);
  }
}
function paintJarFlower(c, s, name, x, y, k, roll) {
  const stem = tall => {
    c.strokeStyle = jarRgb(jarDim([82, 128, 66], s));
    c.lineWidth = 1.2 * k;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y - tall * k);
    c.stroke();
  };
  const dot = (dx, dy, r, col, ry = r) => {
    c.fillStyle = jarRgb(jarDim(col, s));
    jarBlob(c, x + dx * k, y + dy * k, r * k, ry * k);
  };
  if (name === 'snowdrop') {
    stem(9);
    dot(2, -8, 2, [250, 252, 255], 3);
  } else if (name === 'daffodil') {
    stem(14);
    for (let i = 0; i < 5; i++) dot(Math.cos(i * 1.257) * 3, -15 + Math.sin(i * 1.257) * 3, 2.1, [250, 220, 84]);
    dot(0, -15, 1.9, [240, 150, 40]);
  } else if (name === 'bluebell') {
    stem(12);
    for (let i = 0; i < 4; i++) dot(1.5 + (i % 2) * 2, -12 + i * 2.6, 1.7, [104, 106, 214], 2.1);
  } else if (name === 'foxglove') {
    stem(34);
    for (let i = 0; i < 9; i++) dot(i % 2 ? 2.4 : -2.4, -10 - i * 2.8, 2.9 - i * 0.2, [196, 92, 168]);
  } else if (name === 'daisy') {
    stem(5);
    dot(0, -6, 2.9, [250, 250, 246], 2);
    dot(0, -6, 1.1, [246, 200, 60], 0.9);
  } else {
    const red = roll() < 0.4;
    dot(0, -3, 1.6, [232, 222, 202], 3.6);
    c.fillStyle = jarRgb(jarDim(red ? [196, 54, 40] : [160, 112, 70], s));
    c.beginPath();
    c.ellipse(x, y - 5.5 * k, 5.4 * k, 4.4 * k, 0, Math.PI, 0);
    c.fill();
    if (red) for (const dx of [-2.6, 0.2, 2.8]) dot(dx, -7.4, 0.8, [252, 246, 238]);
  }
}

// Draws one tree standing at 0,0. A tree is only drawn again when it has changed.
function paintJarTree(c, s, kind, tall, size, seed) {
  const roll = jarDice(seed),
    k = JAR_KINDS[kind],
    snow = Math.max(s.cover, s.frost * 0.3),
    unit = tall / 100;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (kind === 'pine') {
    c.strokeStyle = jarRgb(jarDim([98, 66, 48], s));
    c.lineWidth = 5 * unit;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -60 * unit);
    c.stroke();
    const tiers = Math.round(5 + size * 5);
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers,
        y = -(13 + f * 80) * unit,
        wide = (25 * (1 - f) ** 0.85 + 3) * unit * (0.9 + roll() * 0.2),
        deep = (118 / tiers) * unit,
        n = 9;
      const shape = (drop, reach) => {
        c.beginPath();
        c.moveTo(0, y - deep);
        for (let j = 0; j <= n; j++) {
          const q = (j / n) * 2 - 1;
          c.lineTo(q * wide * reach, y + drop + (1 - q * q) * 3.4 * unit + (j % 2 ? -2.3 : 1.2) * unit);
        }
        c.closePath();
        c.fill();
      };
      c.fillStyle = jarRgb(jarDim(jarMix([26, 60, 48], [58, 104, 70], f * 0.8 + roll() * 0.2), s));
      shape(0, 1);
      c.fillStyle = jarRgb(jarDim([80, 128, 84], s), 0.35);
      shape(-deep * 0.4, 0.62);
      if (snow > 0.1) {
        c.fillStyle = jarRgb(jarDim([240, 246, 252], s), Math.min(0.95, snow * 1.1));
        shape(-deep * (0.62 - 0.3 * snow), 0.45 + 0.35 * snow);
      }
    }
    return;
  }
  if (kind === 'holly') {
    c.strokeStyle = jarRgb(jarDim([92, 82, 72], s));
    c.lineWidth = 5 * unit;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -40 * unit);
    c.stroke();
    const berries = s.season > 300 || s.season < 62;
    for (let i = 0; i < 230; i++) {
      const f = Math.sqrt(roll()),
        y = -(8 + (1 - f) * 90) * unit,
        x = (roll() * 2 - 1) * (4 + 29 * f ** 0.8) * unit * (f > 0.93 ? 0.8 : 1),
        top = f < 0.5 || roll() < 0.4;
      c.fillStyle = jarRgb(jarDim(top && roll() < snow * 0.8 ? [238, 244, 250] : jarMix([22, 58, 36], [74, 122, 62], roll()), s));
      jarBlob(c, x, y, 5 * unit, 2.7 * unit, roll() * 3);
      if (berries && i % 7 === 0 && size > 0.25) {
        c.fillStyle = jarRgb(jarDim([214, 40, 40], s));
        jarBlob(c, x + 2 * unit, y, 1.7 * unit);
      }
    }
    return;
  }

  // The others have branches that split, and leaves on the ends
  const tips = [],
    levels = Math.round(3 + size * 3),
    wide = { oak: 0.58, birch: 0.36, rowan: 0.46 }[kind],
    bark = jarDim(k.bark, s);
  const branch = (x, y, angle, len, w, level) => {
    const x2 = x + Math.sin(angle) * len,
      y2 = y - Math.cos(angle) * len,
      bend = (roll() - 0.5) * len * 0.2;
    c.strokeStyle = jarRgb(kind === 'birch' && level > 1 ? jarMix(bark, jarDim([96, 72, 66], s), Math.min(1, level * 0.3)) : bark);
    c.lineWidth = Math.max(0.7, w);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo((x + x2) / 2 + bend, (y + y2) / 2, x2, y2);
    c.stroke();
    if (snow > 0.2 && level > 0 && Math.abs(angle) > 0.35) {
      c.strokeStyle = jarRgb(jarDim([240, 246, 252], s), snow);
      c.lineWidth = Math.max(0.7, w * 0.5);
      c.beginPath();
      c.moveTo(x, y - w * 0.4);
      c.quadraticCurveTo((x + x2) / 2 + bend, (y + y2) / 2 - w * 0.4, x2, y2 - w * 0.4);
      c.stroke();
    }
    if (level >= 2) tips.push([x2, y2, level]);
    if (level >= levels) return;
    const n = level === 0 ? 3 : roll() < 0.35 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const spread = (n === 1 ? 0 : (i / (n - 1)) * 2 - 1) * wide + (roll() - 0.5) * 0.3;
      branch(x2, y2, angle * 0.88 + spread, len * (0.68 + roll() * 0.16), w * 0.62, level + 1);
    }
  };
  branch(0, 0, (roll() - 0.5) * 0.08, (kind === 'birch' ? 32 : 27) * unit, (kind === 'oak' ? 8 : kind === 'birch' ? 4.4 : 5) * unit, 0);
  if (kind === 'birch') {
    c.strokeStyle = jarRgb(jarDim([62, 56, 54], s), 0.8);
    c.lineWidth = 0.9 * unit;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const y = -(3 + i * 3.7) * unit;
      c.moveTo((i % 2 ? -1.8 : 0) * unit, y);
      c.lineTo((i % 2 ? 0.1 : 1.8) * unit, y + 0.4 * unit);
    }
    c.stroke();
  }
  const { much, gold, fresh } = jarLeaves(kind, s),
    each = Math.max(2, Math.round(260 / tips.length));
  if (much > 0.02)
    for (const [x, y, level] of tips.sort((a, b) => a[2] - b[2]))
      for (let i = 0; i < each; i++) {
        const show = roll(),
          a = roll() * 7,
          far = roll() * 8.5 * unit,
          tone = roll(),
          turned = jarClamp(gold * 1.7 - roll() * 0.7),
          r = (2.2 + roll() * 2.3) * unit * (0.55 + 0.45 * much);
        if (show > much) continue;
        const green = jarMix(jarMix(k.green, [164, 200, 96], fresh * 0.6), tone < 0.5 ? [30, 58, 34] : [188, 210, 122], Math.abs(tone - 0.5) * 0.55);
        c.fillStyle = jarRgb(jarDim(jarMix(green, jarMix(k.gold, [240, 200, 96], tone * 0.35), turned), s), 0.92);
        jarBlob(c, x + Math.cos(a) * far, y + Math.sin(a) * far * 0.8, r * 1.25, r, a);
      }
  const berries = kind === 'rowan' && size > 0.25 ? jarEase(205, 235, s.season) * (1 - jarEase(320, 345, s.season)) : 0;
  if (berries)
    for (let i = 0; i < tips.length; i += 5) {
      c.fillStyle = jarRgb(jarDim([222, 62, 34], s), berries);
      for (let j = 0; j < 4; j++) jarBlob(c, tips[i][0] + (j % 2) * 2.4 * unit, tips[i][1] + j * 1.1 * unit, 1.5 * unit);
    }
}

function paintJarGlass(c, s) {
  c.save();
  jarOutline(c);
  c.clip();
  if (s.fog) {
    const g = c.createLinearGradient(0, 200, 0, 560);
    g.addColorStop(0, jarRgb(jarDim([206, 214, 220], s), 0.35));
    g.addColorStop(1, jarRgb(jarDim([206, 214, 220], s), 0.72));
    c.fillStyle = g;
    c.fillRect(0, 0, JAR_W, 600);
  }
  // Light down one side
  const side = c.createLinearGradient(34, 0, 566, 0);
  side.addColorStop(0, 'rgba(214,236,255,.26)');
  side.addColorStop(0.07, 'rgba(214,236,255,.05)');
  side.addColorStop(0.5, 'rgba(214,236,255,0)');
  side.addColorStop(0.93, 'rgba(214,236,255,.04)');
  side.addColorStop(1, 'rgba(214,236,255,.2)');
  c.fillStyle = side;
  c.fillRect(0, 0, JAR_W, 620);
  c.lineCap = 'round';
  c.strokeStyle = `rgba(255,255,255,${0.12 + 0.18 * s.light})`;
  c.lineWidth = 9;
  c.beginPath();
  c.moveTo(62, 340);
  c.lineTo(62, 262);
  c.bezierCurveTo(64, 172, 108, 114, 168, 84);
  c.stroke();
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(62, 392);
  c.lineTo(62, 368);
  c.stroke();
  const roll = jarDice(88);
  if (s.rain || s.fog)
    // Mist on the inside of the glass
    for (let i = 0; i < 90; i++) {
      const x = 40 + roll() * 520,
        r = 0.8 + roll() * 2.2;
      c.fillStyle = `rgba(230,242,255,${0.12 + roll() * 0.25})`;
      jarBlob(c, x, 50 + roll() * 470, r, r * 1.25);
    }
  const freeze = jarEase(2.5, -1, s.temp);
  if (freeze > 0) {
    // Frost creeps in from the edges
    c.strokeStyle = `rgba(236,246,255,${0.5 * freeze})`;
    const fern = (x, y, angle, len) => {
      if (len < 4) return;
      const x2 = x + Math.cos(angle) * len,
        y2 = y + Math.sin(angle) * len;
      c.lineWidth = Math.max(0.6, len / 22);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x2, y2);
      c.stroke();
      for (let i = 1; i < 4; i++) {
        const f = i / 4;
        for (const way of [-0.9, 0.9]) fern(x + (x2 - x) * f, y + (y2 - y) * f, angle + way, len * 0.42 * (1.1 - f));
      }
    };
    for (let i = 0; i < 13; i++) {
      const left = i % 2,
        y = 210 + roll() * 330;
      fern(left ? 34 : 566, y, (left ? 0 : Math.PI) + (roll() - 0.5) * 1.6, (26 + roll() * 46) * (0.5 + 0.5 * freeze));
    }
  }
  c.restore();
  jarOutline(c);
  c.strokeStyle = 'rgba(206,232,255,.85)';
  c.lineWidth = 4;
  c.stroke();
  // The knob on top
  c.fillStyle = 'rgba(180,212,238,.45)';
  c.strokeStyle = 'rgba(206,232,255,.85)';
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(300, 17, 14, 13, 0, 0, 7);
  c.fill();
  c.stroke();
}
function paintJarBase(c, s) {
  const lit = 0.55 + 0.45 * s.light;
  const wood = (y, col) => {
    const g = c.createLinearGradient(0, 0, JAR_W, 0);
    g.addColorStop(0, jarRgb(jarMix([0, 0, 0], col, 0.45 * lit)));
    g.addColorStop(0.3, jarRgb(jarMix([0, 0, 0], col, lit)));
    g.addColorStop(1, jarRgb(jarMix([0, 0, 0], col, 0.4 * lit)));
    c.fillStyle = g;
    jarBlob(c, 300, y, 298, 38);
  };
  for (let y = 618; y > 596; y -= 2) wood(y, [96, 60, 36]);
  wood(596, [140, 92, 56]);
}

/* ----- What lives there ----- */
function jarFoxDoing(s) {
  if (s.temp <= 3 || s.rain >= 0.5 || s.storm) return 'asleep';
  const h = s.date.getHours();
  if (s.light < 0.9 || h < 10 || h > 17) return 'out';
  return s.temp > 21 ? 'asleep' : 'sitting';
}
function drawJarFox(c, s, t) {
  const doing = jarFoxDoing(s),
    fur = jarRgb(jarDim([204, 104, 48], s)),
    pale = jarRgb(jarDim([246, 226, 204], s)),
    dark = jarRgb(jarDim([54, 38, 34], s));
  let x = 438,
    way = -1;
  if (doing === 'out') {
    // Along the front, a sit at each end, and back
    const lap = (t / 1000) % 64,
      walk = lap < 32 ? Math.min(1, lap / 22) : 1 - Math.min(1, (lap - 32) / 22);
    x = 470 - walk * 80;
    way = lap < 32 ? -1 : 1;
    if (lap % 32 > 22) return jarFoxSits(c, x, way, fur, pale, dark, t);
  }
  const y = jarGround(x, 0.94) - 1;
  if (doing === 'sitting') return jarFoxSits(c, x, way, fur, pale, dark, t);
  c.save();
  c.translate(x, y);
  c.scale(way, 1);
  if (doing === 'asleep') {
    const breath = 1 + Math.sin(t / 1100) * 0.025;
    c.scale(1, breath);
    c.fillStyle = fur;
    jarBlob(c, 0, -9, 21, 11);
    jarBlob(c, 12, -7, 9, 6.5, 0.2);
    c.beginPath();
    c.moveTo(7, -11);
    c.lineTo(8, -18);
    c.lineTo(13, -13);
    c.fill();
    c.strokeStyle = fur;
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-15, -5);
    c.quadraticCurveTo(-2, 1, 10, -2);
    c.stroke();
    c.fillStyle = pale;
    jarBlob(c, 13, -2, 6, 3.6);
    if (s.cover > 0.4) {
      c.fillStyle = jarRgb(jarDim([240, 246, 252], s), 0.7);
      jarBlob(c, -3, -18, 11, 2.4);
    }
  } else {
    const step = t / 170;
    c.lineCap = 'round';
    c.strokeStyle = dark;
    c.lineWidth = 3;
    for (const [lx, off] of [[-11, 0], [-7, Math.PI], [9, Math.PI * 0.6], [13, Math.PI * 1.6]]) {
      c.beginPath();
      c.moveTo(lx, -11);
      c.lineTo(lx + Math.sin(step + off) * 4, 0);
      c.stroke();
    }
    c.fillStyle = fur;
    jarBlob(c, 0, -15, 17, 6.5);
    jarBlob(c, -26, -14 + Math.sin(step / 2), 13, 4.6, 0.15);
    jarBlob(c, 19, -21, 7, 5.6);
    c.beginPath();
    c.moveTo(23, -23);
    c.lineTo(32, -18);
    c.lineTo(22, -16);
    c.moveTo(13, -23);
    c.lineTo(14, -32);
    c.lineTo(19, -26);
    c.moveTo(18, -25);
    c.lineTo(21, -32);
    c.lineTo(24, -24);
    c.fill();
    c.fillStyle = pale;
    jarBlob(c, -36, -13.4 + Math.sin(step / 2), 4.4, 3);
    jarBlob(c, 12, -12, 5, 3.6);
    c.fillStyle = dark;
    jarBlob(c, 31.5, -18, 1.4);
    jarBlob(c, 22, -21.5, 1);
  }
  c.restore();
}
function jarFoxSits(c, x, way, fur, pale, dark, t) {
  c.save();
  c.translate(x, jarGround(x, 0.94) - 1);
  c.scale(way, 1);
  c.strokeStyle = fur;
  c.lineCap = 'round';
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(-7, -4);
  c.quadraticCurveTo(-24, 1, -27 - Math.sin(t / 900) * 2, -11);
  c.stroke();
  c.fillStyle = fur;
  c.beginPath();
  c.moveTo(-12, 0);
  c.quadraticCurveTo(-14, -20, 3, -28);
  c.quadraticCurveTo(11, -18, 9, 0);
  c.fill();
  c.fillStyle = pale;
  jarBlob(c, 6.5, -15, 3.6, 7.5);
  c.fillStyle = fur;
  jarBlob(c, 5, -31, 7.6, 6.4);
  c.beginPath();
  c.moveTo(9, -34);
  c.lineTo(18, -28.5);
  c.lineTo(8, -26);
  c.moveTo(-2, -33);
  c.lineTo(-1, -43);
  c.lineTo(4, -36);
  c.moveTo(4, -36);
  c.lineTo(8, -43);
  c.lineTo(10, -33);
  c.fill();
  c.fillStyle = dark;
  jarBlob(c, 17.6, -28.6, 1.4);
  if (t % 5200 > 180) jarBlob(c, 8.4, -32, 1.1);
  c.restore();
}
const jarRobin = s => (s.season > 270 || s.season < 95) && s.light > 0.45 && !s.storm && s.rain < 0.75;
const jarButterflies = s => s.season > 95 && s.season < 280 && s.temp >= 14 && s.light > 0.8 && !s.rain && s.wind < 30;
const jarHedgehog = s => s.season > 92 && s.season < 310 && s.light < 0.5 && s.temp > 5;
function drawJarRobin(c, s, t) {
  // Hops along for a bit, then stands and looks about
  const hop = Math.floor(t / 2600),
    k = jarClamp((t % 2600) / 420),
    spot = n => 356 + 34 * Math.sin(n * 2.4),
    x = spot(hop) + (spot(hop + 1) - spot(hop)) * k,
    way = spot(hop + 1) < spot(hop) ? -1 : 1;
  c.save();
  c.translate(x, jarGround(x, 0.72) - Math.abs(Math.sin(k * Math.PI * 2)) * 6);
  c.scale(way * 1.15, 1.15);
  c.strokeStyle = jarRgb(jarDim([90, 62, 44], s));
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-1, -4);
  c.lineTo(-1, 0);
  c.moveTo(2, -4);
  c.lineTo(2, 0);
  c.stroke();
  c.fillStyle = jarRgb(jarDim([126, 98, 72], s));
  jarBlob(c, 0, -8, 6.6, 5.2, -0.3);
  jarBlob(c, -8, -7, 4, 1.5, 0.3);
  jarBlob(c, 3.5, -13, 3.8);
  c.fillStyle = jarRgb(jarDim([226, 96, 40], s));
  jarBlob(c, 4, -10, 3.7, 4.2);
  c.fillStyle = jarRgb(jarDim([40, 30, 28], s));
  jarBlob(c, 4.8, -13.6, 0.8);
  c.beginPath();
  c.moveTo(7, -13.4);
  c.lineTo(10, -12.6);
  c.lineTo(7, -12);
  c.fill();
  c.restore();
}
function drawJarButterflies(c, s, t) {
  [[236, 420, [250, 244, 226]], [410, 440, [240, 156, 56]], [150, 446, [126, 158, 232]]].forEach(([x, y, col], i) => {
    const a = t / 2300 + i * 2,
      flap = Math.abs(Math.sin(t / 95 + i)) * 0.85 + 0.15;
    c.fillStyle = jarRgb(col);
    c.save();
    c.translate(x + Math.sin(a) * 46 + Math.sin(a * 2.7) * 14, y + Math.cos(a * 1.4) * 26);
    c.scale(flap, 1);
    jarBlob(c, -3.4, -1.6, 3.6, 3.2, 0.5);
    jarBlob(c, 3.4, -1.6, 3.6, 3.2, -0.5);
    jarBlob(c, -2.4, 2.2, 2.4, 2.4);
    jarBlob(c, 2.4, 2.2, 2.4, 2.4);
    c.restore();
  });
}
function drawJarHedgehog(c, s, t) {
  const lap = (t / 1000) % 90,
    x = 126 + (lap < 45 ? lap : 90 - lap) * 1.2;
  c.save();
  c.translate(x, jarGround(x, 0.9));
  c.scale(lap < 45 ? 1 : -1, 1);
  c.fillStyle = jarRgb(jarDim([196, 164, 128], s));
  jarBlob(c, 9, -4, 5.5, 3.4, 0.2);
  c.fillStyle = jarRgb(jarDim([110, 84, 62], s));
  c.beginPath();
  c.moveTo(-11, 0);
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI * 0.86;
    c.lineTo(Math.cos(a) * 9, -Math.sin(a) * 9 - 1);
    c.lineTo(Math.cos(a - 0.12) * 12.5, -Math.sin(a - 0.12) * 12 - 1);
  }
  c.lineTo(7, 0);
  c.fill();
  c.fillStyle = jarRgb([22, 18, 18]);
  jarBlob(c, 14.4, -4, 1.1);
  jarBlob(c, 10, -5.4, 0.8);
  c.restore();
}
function drawJarOwl(c, t) {
  if (t % 7400 < 200 || t % 31000 < 9000) return; // a blink, or it's looking the other way
  c.fillStyle = 'rgba(255,214,110,.9)';
  jarBlob(c, 379, 262, 2.1);
  jarBlob(c, 387, 262, 2.1);
}

/* ----- One frame ----- */
// The still parts are kept as pictures, so an old iPad only has to move them about
function buildJar(j) {
  const s = j.state,
    scale = j.scale;
  const layer = (name, key, paint) => {
    if (j.layers[name] && j.layers[name].key === key) return;
    const [el, c] = jarSheet(JAR_W, JAR_H, scale);
    paint(c);
    j.layers[name] = { key, el };
  };
  const q = (n, step) => Math.round(n / step),
    look = [scale, q(s.light, 0.04), q(s.cover, 0.1), q(s.frost, 0.2)].join();
  layer('sky', [look, q(s.sun, 1), q(s.grey, 0.05), s.moon.toFixed(2), s.date.getHours() < 13].join(), c => {
    paintJarBase(c, s);
    c.save();
    jarOutline(c);
    c.clip();
    paintJarSky(c, s);
    c.restore();
  });
  layer('ground', [look, q(s.season, 1), q(s.rain14, 6), s.ice, q(s.early, 2)].join(), c => {
    c.save();
    jarOutline(c);
    c.clip();
    paintJarGround(c, s);
    c.restore();
  });
  layer('glass', [scale, q(s.light, 0.04), s.fog, !!s.rain, q(s.temp, 0.5)].join(), c => paintJarGlass(c, s));
  j.trees = JAR_TREES.map((tree, i) => {
    const [kind, x, front] = tree,
      size = jarTreeSize(tree, s.grown),
      old = j.trees[i];
    if (!size) return null;
    const { much, gold, fresh } = jarLeaves(kind, s),
      key = [look, q(size, 0.01), q(much, 0.05), q(gold, 0.07), q(fresh, 0.15), kind === 'rowan' || kind === 'holly' ? q(s.season, 8) : ''].join();
    if (old && old.key === key) return old;
    const tall = JAR_KINDS[kind].tall * size * (0.82 + front * 0.3),
      half = tall * 0.62 + 6,
      high = tall * 1.25 + 10,
      [el, c] = jarSheet(half * 2, high + 8, scale);
    c.translate(half, high);
    paintJarTree(c, s, kind, tall, size, i + 1);
    return { key, el, x, y: jarGround(x, front), front, half, high, w: half * 2, h: high + 8, i };
  });
  // Back to front
  j.order = j.trees.filter(Boolean).sort((a, b) => a.y - b.y);
}
function drawJarFrame(j, t) {
  const { c, state: s, scale } = j,
    put = el => c.drawImage(el, 0, 0, JAR_W, JAR_H * (el.height / Math.ceil(JAR_H * scale)));
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, JAR_W, JAR_H);
  put(j.layers.sky.el);
  c.save();
  jarOutline(c);
  c.clip();

  if (s.grey > 0.15) {
    const col = jarDim(jarMix([250, 252, 255], [148, 158, 170], s.rain || s.storm ? 0.8 : s.grey * 0.5), s);
    for (let i = 0; i < 6; i++) {
      const x = ((i * 137 + (t / 1000) * (1.2 + s.wind * 0.12)) % 860) - 130,
        y = 96 + ((i * 53) % 120);
      c.fillStyle = jarRgb(col, (s.rain || s.snow || s.storm ? 0.3 : 0.16) + 0.4 * s.grey);
      jarBlob(c, x, y, 78, 18);
      jarBlob(c, x - 22, y - 13, 32, 19);
      jarBlob(c, x + 20, y - 18, 38, 24);
    }
  }
  put(j.layers.ground.el);

  if (s.rain && !s.ice)
    for (let i = 0; i < 7; i++) {
      const k = (t / 1100 + i * 0.37) % 1,
        a = i * 2.1 + Math.floor(t / 1100 + i * 0.37) * 1.7;
      c.strokeStyle = `rgba(226,240,255,${0.5 * (1 - k)})`;
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(JAR_POND.x + Math.cos(a) * 56, JAR_POND.y + Math.sin(a * 1.3) * 6, 2 + k * 13, 0.6 + k * 3, 0, 0, 7);
      c.stroke();
    }

  const things = [];
  if (jarRobin(s)) things.push([jarGround(356, 0.72), () => drawJarRobin(c, s, t)]);
  if (jarHedgehog(s)) things.push([jarGround(150, 0.9), () => drawJarHedgehog(c, s, t)]);
  things.push([jarGround(438, 0.94), () => drawJarFox(c, s, t)]);
  const blow = 0.004 + Math.min(60, s.wind) * 0.0011;
  for (const tree of j.order) {
    while (things.length && things[0][0] < tree.y) things.shift()[1]();
    // Leans with the wind, more at the top than at the foot
    const lean = blow * (0.6 + Math.sin(t / (900 + tree.i * 37) + tree.i * 1.9)) * (0.7 + 0.3 * Math.sin(t / 3100 + tree.x / 90));
    c.save();
    c.transform(1, 0, -lean, 1, tree.x, tree.y);
    c.drawImage(tree.el, -tree.half, -tree.high, tree.el.width / scale, tree.el.height / scale);
    c.restore();
  }
  things.forEach(x => x[1]());
  if (jarButterflies(s)) drawJarButterflies(c, s, t);
  if (s.light < 0.12 && !s.storm) drawJarOwl(c, t);

  // Leaves coming down in autumn
  const drop = jarEase(284, 300, s.season) * (1 - jarEase(326, 344, s.season));
  for (let i = 0; i < 14 * drop; i++) {
    const k = (t / (7000 + (i % 5) * 900) + i * 0.173) % 1;
    c.fillStyle = jarRgb(jarDim([[214, 142, 52], [196, 92, 44], [226, 186, 74]][i % 3], s), 0.9);
    jarBlob(c, ((i * 97) % 480) + 60 + Math.sin(k * 15 + i) * 16 + k * s.wind, 250 + k * 250, 3, 1.7, k * 18 + i);
  }

  const slant = Math.min(0.5, s.wind / 90);
  if (s.rain) {
    c.strokeStyle = `rgba(206,226,246,${0.3 + 0.25 * s.light})`;
    c.lineWidth = 1.3;
    c.beginPath();
    for (let i = 0; i < 40 + 110 * s.rain; i++) {
      const speed = 0.42 + ((i * 31) % 17) / 60,
        y = ((i * 71.7 + t * speed) % 520) + 30,
        x = ((i * 137.5 + Math.floor((i * 71.7 + t * speed) / 520) * 53) % 700) - 60 + y * slant * 0.6;
      c.moveTo(x, y);
      c.lineTo(x + 11 * slant, y + 11);
    }
    c.stroke();
  }
  if (s.snow)
    for (let i = 0; i < 25 + 95 * s.snow; i++) {
      const r = 1.1 + ((i * 13) % 10) / 6,
        fall = i * 61.3 + t * (0.016 + r * 0.007),
        y = (fall % 500) + 30;
      c.fillStyle = jarRgb(jarDim([252, 254, 255], { light: 0.45 + 0.55 * s.light }), 0.92);
      jarBlob(c, ((i * 137.5 + Math.floor(fall / 500) * 71 + Math.sin(t / 1500 + i) * 12 + y * slant * 0.8) % 560) + 20, y, r);
    }
  if (s.storm) {
    // One slow, soft flicker every now and then, never a strobe
    const k = (t % 17000) / 900;
    if (k < 1) {
      c.fillStyle = `rgba(214,226,255,${0.22 * Math.sin(k * Math.PI)})`;
      c.fillRect(0, 0, JAR_W, 540);
    }
  }
  c.restore();
  put(j.layers.glass.el);
}

/* ----- Keeping it going ----- */
const jarStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function sizeJar(j) {
  const w = j.canvas.clientWidth;
  if (!w) return false;
  const px = Math.round(w * Math.min(2, window.devicePixelRatio || 1));
  if (j.canvas.width !== px) {
    j.canvas.width = px;
    j.canvas.height = Math.round((px * JAR_H) / JAR_W);
    j.scale = px / JAR_W;
    j.due = true;
  }
  return true;
}
function freshJar() {
  if (!jar || !jar.canvas.isConnected) return;
  if (!jar.year) jar.state = jarState();
  jar.due = true;
  if (jar.words) jarWords(jar);
  if (!jar.frame) runJar(performance.now());
}
function runJar(now) {
  const j = jar;
  if (!j) return;
  j.frame = 0;
  if (!j.canvas.isConnected) return void (jar = null);
  const still = jarStill() && !j.year;
  // 25 frames a second on its own page, and 8 for the little one
  if (!still) j.frame = requestAnimationFrame(runJar);
  if (!still && now - (j.last || -1e9) < (j.small ? 120 : 38)) return;
  // Nothing moves behind the black night screen
  if (typeof cover !== 'undefined' && cover && j.last) return;
  j.last = now;
  if (!sizeJar(j)) return;
  if (j.year) stepJarYear(j, now);
  if (j.due) buildJar(j);
  j.due = false;
  drawJarFrame(j, still ? 12000 : now);
}
function startJar(canvas, small) {
  if (jar && jar.frame) cancelAnimationFrame(jar.frame);
  jar = { canvas, small, c: canvas.getContext('2d'), state: jarState(), layers: {}, trees: [], due: true };
  jar.frame = requestAnimationFrame(runJar);
  jar.watch = new ResizeObserver(() => jar && jar.canvas === canvas && !jar.frame && runJar(performance.now()));
  jar.watch.observe(canvas);
  if (!jarReading() || Date.now() - jarReading().at > 20 * 60000) loadJar();
}

/* ----- A year in half a minute ----- */
// Made-up but normal weather, from today to this day next year, always at midday
const JAR_YEAR_MS = 32000;
function stepJarYear(j, now) {
  const y = j.year;
  y.from = y.from || now;
  const day = Math.min(365, Math.floor(((now - y.from) / JAR_YEAR_MS) * 365));
  if (now - y.from > JAR_YEAR_MS + 2500) return endJarYear();
  if (day === y.day) return;
  while (y.day < day) {
    y.day++;
    y.grown += jarGrowth(normalJarDay((y.season + y.day) % 365), 40);
  }
  const date = new Date(y.date);
  date.setDate(date.getDate() + y.day);
  const season = (y.season + y.day) % 365,
    [low, high] = normalJarDay(season),
    spell = jarDice(Math.floor(y.day / 11) + 3)(),
    winter = season > 345 || season < 60,
    temp = (low + high) / 2 + (winter && spell > 0.72 ? -8 : (spell - 0.4) * 5),
    // Snow only in a cold spell, rain in about a third of the others
    code = winter && spell > 0.72 ? 73 : spell < 0.34 ? 63 : spell < 0.55 ? 3 : 1;
  j.state = finishJarState({
    date,
    season,
    real: true,
    temp,
    code,
    wind: 8 + spell * 14,
    cloud: { 73: 90, 63: 90, 3: 75, 1: 15 }[code],
    low: temp - 3,
    tonight: temp - 3,
    sun: 24 + 30 * ((high - 8) / 10),
    moon: 0.3,
    rain14: 45,
    early: 0,
    cover: code === 73 ? 0.75 : 0,
    grown: y.grown
  });
  j.due = true;
  j.words.head.textContent = `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  j.words.under.textContent = `${jarNews(j.state)[0]}.`;
  j.words.age.textContent = `${plural(jarTreesUp(j.state), 'tree')} by then, in a normal year`;
}
function startJarYear() {
  if (!jar || jar.small) return;
  if (jar.year) return endJarYear();
  const s = jarState();
  jar.year = { date: new Date(new Date().setHours(12, 0, 0, 0)), season: Math.floor(s.season), grown: s.grown, day: 0 };
  jar.words.year.textContent = 'Back to today';
  if (!jar.frame) jar.frame = requestAnimationFrame(runJar);
}
function endJarYear() {
  jar.year = null;
  freshJar();
}

/* ----- What it says ----- */
function jarHeadline(s) {
  if (!s.real) return 'No weather yet, so it’s going by the time of year';
  const t = Math.round(s.temp) + '°';
  if (s.realSnow) return 'It’s snowing outside, and in there too';
  if (s.snow) return `${t} outside, so it’s snowing in there`;
  if (s.storm) return 'There’s a storm outside, and in there too';
  if (s.rain) return s.rain < 0.4 ? 'It’s drizzling outside, and in there too' : 'It’s raining outside, and in there too';
  if (s.fog) return 'It’s foggy outside, and in there too';
  if (s.light < 0.3) return `${t} outside, and ${s.grey > 0.6 ? 'a cloudy' : 'a clear'} night in there`;
  if (s.sun < 6 && s.grey < 0.6) return `${t} outside, and the sun is low in there`;
  if (s.wind >= 35) return `${t} and windy, so the trees are swaying`;
  return `${t} outside, and it’s ${s.grey > 0.6 ? 'cloudy' : s.grey > 0.3 ? 'bright' : 'sunny'} in there`;
}
// What's happening in there, the most interesting first
function jarNews(s) {
  const d = s.season,
    fox = jarFoxDoing(s),
    birch = jarLeaves('birch', s),
    oak = jarLeaves('oak', s),
    e = s.early,
    out = [];
  if (s.ice) out.push('The pond has frozen over');
  else if (s.real && s.tonight <= 0) out.push('The pond may freeze tonight');
  if (d > 296 && d < 340) out.push('The leaves are coming down');
  else if (birch.gold > 0.3 && birch.much > 0.1) out.push('The birches have turned gold');
  else if (birch.much > 0.05 && oak.much < 0.9 && d < 180) out.push(oak.much > 0.05 ? 'The oak is opening its leaves' : 'The birches are opening their leaves');
  for (const [from, to, line] of [
    [26, 60, 'The snowdrops are up'],
    [70, 98, 'The daffodils are out'],
    [114, 142, 'The bluebells are out'],
    [160, 205, 'The foxgloves are out'],
    [272, 296, 'Mushrooms are coming up']
  ])
    if (d >= from - (from < 150 ? e : 0) && d <= to) out.push(line);
  if (!s.ice && s.rain14 > 80) out.push('The pond is high after a wet fortnight');
  else if (s.rain14 < 10) out.push('It’s been dry, so the pond is low');
  if (jarHedgehog(s)) out.push('The hedgehog is out');
  if (jarButterflies(s)) out.push('There are butterflies about');
  if (jarRobin(s)) out.push('A robin is looking for worms');
  if (d > 340 || d < 26) out.push('The holly has its berries');
  out.push(
    fox === 'asleep' ? (s.temp <= 3 ? 'The fox has curled up from the cold' : s.temp > 21 ? 'The fox is sleeping off the heat' : 'The fox is asleep, out of the rain') : fox === 'out' ? 'The fox is out for a walk' : 'The fox is sitting in the grass'
  );
  return out;
}
function jarWords(j) {
  const s = j.state,
    w = j.words,
    news = jarNews(s),
    fox = news.pop();
  w.head.textContent = jarHeadline(s);
  w.under.textContent = [fox, ...news.slice(0, 1)].join('. ') + '.';
  const next = JAR_TREES[jarTreesUp(s)],
    age = Math.max(0, jarDaysFrom(JAR_PLANTED, dayKey())) + 1;
  w.age.textContent = `Day ${age.toLocaleString('en-IE')}. ${plural(jarTreesUp(s), 'tree')}${next ? ', and more to come up' : ''}`;
  w.year.textContent = 'Watch a year go by';
}
const jarSays = () => {
  const s = jarState(),
    news = jarNews(s),
    fox = news.pop();
  return `${jarHeadline(s)}. ${[fox, ...news.slice(0, 1)].join('. ')}.`;
};

/* ----- The page, and the little one on the home screen ----- */
function drawJar(view) {
  const words = {
      head: h('h1'),
      under: h('p', { className: 'soft' }),
      age: h('span', { className: 'soft' }),
      year: h('button', { className: 'quiet', onclick: startJarYear }, 'Watch a year go by')
    },
    canvas = h('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A small forest in a glass jar');
  view.append(
    h(
      'div',
      { className: 'jar' },
      h('div', { className: 'jar-top' }, h('button', { className: 'quiet', onclick: () => go('home') }, '‹ Home'), words.head, words.under),
      h('div', { className: 'jar-glass' }, canvas),
      h(
        'div',
        { className: 'jar-foot' },
        h('b', null, 'The jar'),
        h('span', { className: 'soft' }, `It lives by the real weather in ${db.settings.town}`),
        words.age,
        words.year
      )
    )
  );
  startJar(canvas, false);
  jar.words = words;
  jarWords(jar);
}
function smallJar() {
  const canvas = h('canvas'),
    b = h('button', { className: 'corner jar-small', onclick: () => go('jar') }, canvas);
  b.setAttribute('aria-label', 'Open the jar');
  setTimeout(() => canvas.isConnected && startJar(canvas, true));
  return b;
}
function jarCommand(l) {
  const name = '(?:the |my )?(?:jar|terrarium|(?:weather |tiny |little )?forest(?: in (?:the|a) jar| jar)?|weather jar)';
  if (new RegExp(`^(?:(?:open|show|go to|look at|see)(?: me)? )?${name}$`).test(l)) {
    go('jar');
    return jarSays();
  }
  if (new RegExp(`^(?:how(?:'s| is| are)|what(?:'s| is) (?:happening|going on|it like) in) ${name}(?: (?:doing|getting on|today|now))*$`).test(l)) return jarSays();
  return null;
}

setInterval(() => jar && !jar.year && freshJar(), 60000);
setInterval(() => jar && loadJar(), 30 * 60000);
document.addEventListener('visibilitychange', () => !document.hidden && jar && loadJar());
