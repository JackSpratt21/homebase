// The creatures that live in the impossible city. Each has a size, a colour and a speed, which its young take
// from both parents with small changes. The ones that match their neighbourhood live longer, so they spread.
// Now and then a whole new kind turns up. When a kind dies out, it becomes a fossil under the city.
// The year is worked out one day at a time from the same numbers, so every device sees the same lives,
// and they carry on while the iPad is off.
'use strict';

const FIRST_NAMES = 'Puddle|Lantern|Cobble|Chimney|Moss|Button|Gutter|Thimble|Biscuit|Velvet|Copper|Attic|Pocket|Marble|Whisper|Rooftop|Kettle|Candle|Crumb|Doorstep|Ladder|Pebble|Midnight|Teaspoon|Curtain|Drizzle|Ember|Fiddle|Gravel|Hollow'.split('|');
const LAST_NAMES = 'hopper|shuffler|blinker|wobbler|nibbler|trundler|snoozer|drifter|puffer|lurker|scuttler|dawdler|peeper|mumbler|ambler|bouncer|creeper|plodder|sniffer|waddler'.split('|');
const PAINT_HUE = { navy: 215, purple: 285, teal: 178, brick: 14 };
const hueGap = (a, b) => ((b - a + 540) % 360) - 180;
const inside = (x, a, b) => Math.max(a, Math.min(b, x));

const creatureYears = {};
// blocks: [{ from, hue, room(day) }], in the order they were built. days: how long the year is.
function creatureYear(year, blocks, days) {
  if (creatureYears[year]) return creatureYears[year];
  const rand = cityDice('creatures' + year),
    all = [],
    kinds = [],
    pick = list => list[Math.floor(rand() * list.length)];
  let alive = [];
  const newKind = (day, parent) => {
    let name;
    do name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    while (kinds.some(k => k.name === name));
    const kind = {
      id: kinds.length,
      name,
      from: day,
      parent,
      legs: pick([0, 2, 2, 4, 4, 6]),
      ears: pick(['none', 'long', 'round', 'horn', 'stalk', 'stalk']),
      tail: pick(['none', 'curl', 'fan', 'long']),
      eyes: pick([1, 2, 2, 2, 3]),
      mark: pick(['none', 'spots', 'stripes', 'belly']),
      tough: rand() * 0.34 - 0.06
    };
    kinds.push(kind);
    return kind;
  };
  const add = (day, block, kind, hue, size, speed) => {
    const c = { id: all.length, born: day, died: Infinity, block, kind: kind.id, hue: (hue + 360) % 360, size: inside(size, 0.55, 1.6), speed: inside(speed, 0.4, 1.8) };
    all.push(c);
    alive.push(c);
  };
  const settle = (day, block) => {
    const kind = newKind(day, null),
      hue = rand() * 360;
    for (let i = 0; i < 5; i++) add(day, block, kind, hue + rand() * 20, 0.8 + rand() * 0.4, 0.7 + rand() * 0.5);
  };
  // How well one suits where it lives, from 0 to about 1.2. Older kinds slowly lose their edge to newer ones.
  const suits = (c, b, day) =>
    1 - (day - kinds[c.kind].from) * 0.002 - (Math.abs(hueGap(c.hue, blocks[b].hue)) / 180) * 0.7 - Math.abs(c.size - blocks[b].size) * 0.35 + kinds[c.kind].tough;

  settle(1, 0);
  for (let day = 2; day <= days; day++) {
    const open = blocks.filter(b => b.from <= day).length,
      homes = Array.from({ length: open }, () => []);
    alive.forEach(c => homes[c.block].push(c));
    alive.forEach(c => {
      const fit = suits(c, c.block, day),
        crowd = Math.max(0, homes[c.block].length - blocks[c.block].room(day)),
        age = day - c.born;
      if (age > 16 + 26 * fit || rand() < Math.max(0, 0.75 - fit) * 0.05 + crowd * 0.03) c.died = day;
    });
    homes.forEach((home, b) => {
      const here = home.filter(c => c.died > day);
      if (here.length < 2 || here.length > blocks[b].room(day)) return;
      const mum = pick(here),
        dad = here.find(c => c !== mum && c.kind === mum.kind);
      if (!dad || rand() > 0.12 + 0.4 * suits(mum, b, day)) return;
      const near = blocks.map((_, i) => i).filter(i => i < open && blocks[i].near(blocks[b])),
        where = near.length && rand() < 0.5 ? pick(near) : b,
        mix = (x, y) => x + (y - x) * rand(),
        hue = mum.hue + hueGap(mum.hue, dad.hue) * rand() + (rand() - 0.5) * 26,
        size = mix(mum.size, dad.size) + (rand() - 0.5) * 0.16,
        speed = mix(mum.speed, dad.speed) + (rand() - 0.5) * 0.16;
      if (rand() < 0.045) {
        // Something new
        const kind = newKind(day, mum.kind);
        for (let i = 0; i < 3; i++) add(day, where, kind, hue + (rand() - 0.5) * 120, size * (0.75 + rand() * 0.5), speed);
      } else add(day, where, kinds[mum.kind], hue, size, speed);
    });
    alive = alive.filter(c => c.died > day);
    // Some just wander in from nowhere
    if (alive.length < 2 || rand() < 0.02) settle(day, Math.floor(rand() * open));
  }
  for (const k of kinds) {
    const mine = all.filter(c => c.kind === k.id);
    k.died = Math.max(...mine.map(c => c.died));
    k.last = mine.reduce((a, c) => (c.died >= a.died ? c : a)); // the last one left, for its fossil
    k.most = 0;
  }
  return (creatureYears[year] = { all, kinds });
}
// Who is about on one day: the creatures, the kinds with the commonest first, and the kinds that have died out
function creaturesOn(life, day) {
  const here = life.all.filter(c => c.born <= day && c.died > day),
    count = {};
  here.forEach(c => (count[c.kind] = (count[c.kind] || 0) + 1));
  return {
    here,
    kinds: life.kinds
      .filter(k => count[k.id])
      .map(k => ({ ...k, count: count[k.id], like: here.find(c => c.kind === k.id) }))
      .sort((a, b) => b.count - a.count || a.id - b.id),
    // One that was only here for a few days leaves nothing behind
    gone: life.kinds.filter(k => k.died <= day && k.died - k.from > 14).sort((a, b) => b.died - a.died)
  };
}

// One creature, standing at x, y and px tall. step goes up as it walks.
function drawCreature(g, x, y, px, c, kind, step = 0, left = false) {
  const col = (l, s = 68) => `hsl(${Math.round(c.hue)} ${s}% ${l}%)`,
    line = (points, width, colour) => {
      g.beginPath();
      points.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.stroke();
    },
    dot = (a, b, ra, rb, colour) => {
      g.beginPath();
      g.ellipse(a, b, ra, rb, 0, 0, 7);
      g.fillStyle = colour;
      g.fill();
    };
  g.save();
  g.translate(x, y);
  g.scale((left ? -1 : 1) * (px / 20), px / 20);
  g.lineCap = g.lineJoin = 'round';
  dot(0, 0, 7, 2, 'rgba(0,0,0,.28)');
  const bob = kind.legs ? Math.abs(Math.sin(step * 2)) * 0.8 : Math.sin(step * 2) * 0.6,
    lift = kind.legs ? 3.6 : 0.4;
  for (let i = 0; i < kind.legs; i++) {
    const at = kind.legs === 1 ? 0 : -4.6 + (9.2 * i) / (kind.legs - 1);
    line([[at, -lift - 2], [at + Math.sin(step * 2 + i * 2.2) * 1.6, 0]], 1.7, col(48));
  }
  g.translate(0, -lift - bob);
  if (kind.tail === 'curl') line([[-6, -4], [-9, -6], [-9.5, -9], [-7.5, -9.5]], 1.6, col(56));
  if (kind.tail === 'long') line([[-6, -3], [-11, -2], [-13, -4]], 1.6, col(56));
  if (kind.tail === 'fan') for (const k of [-3, 0, 3]) line([[-6, -4], [-11, -7 + k]], 1.8, col(76));
  if (kind.ears === 'long') for (const k of [1, 4]) line([[k, -8], [k - 1, -14.5]], 2.2, col(60));
  if (kind.ears === 'round') for (const k of [-0.5, 5]) dot(k, -9.4, 2, 2, col(56));
  if (kind.ears === 'horn') line([[4.4, -8], [6.6, -13.5]], 1.8, '#f6efdc');
  if (kind.ears === 'stalk')
    for (const k of [1.4, 5]) {
      line([[k, -8], [k + 0.6, -13]], 0.9, col(56));
      dot(k + 0.6, -13.4, 1.3, 1.3, '#ffd77a');
    }
  dot(0, -4.6, 7.6, 5.4, col(66));
  if (kind.mark === 'belly') dot(0.6, -2.7, 5, 3, col(84));
  if (kind.mark === 'spots') for (const [a, b] of [[-4, -6], [-1.4, -3.4], [-5, -2.8], [-1, -7.6]]) dot(a, b, 1.1, 1, col(44));
  if (kind.mark === 'stripes') for (const a of [-5, -2.6, -0.2]) line([[a, -8.2], [a - 0.5, -1.6]], 1, col(44));
  for (let i = 0; i < kind.eyes; i++) {
    const a = kind.eyes === 1 ? 4 : kind.eyes === 2 ? 2.6 + i * 3 : 1.6 + i * 2.3;
    dot(a, -6, kind.eyes === 1 ? 2.1 : 1.35, kind.eyes === 1 ? 2.3 : 1.6, '#fff');
    dot(a + 0.45, -5.9, 0.7, 0.9, '#14111d');
  }
  g.restore();
}

// What is left of a kind, in the rock
function drawFossil(g, x, y, px, kind) {
  g.save();
  g.translate(x, y);
  g.scale(px / 20, px / 20);
  g.strokeStyle = g.fillStyle = '#e9dfc6';
  g.lineCap = 'round';
  g.lineWidth = 1.3;
  g.beginPath();
  g.arc(6, -5, 2.6, 0, 7);
  g.moveTo(3.4, -5);
  g.quadraticCurveTo(-2, -8.5, -8, -3);
  for (let i = 0; i < 4; i++) {
    g.moveTo(1.6 - i * 2.2, -6);
    g.lineTo(0.8 - i * 2.2, -1.8);
  }
  for (let i = 0; i < kind.legs / 2; i++) {
    g.moveTo(1 - i * 4, -2);
    g.lineTo(2.4 - i * 4, 1.6);
  }
  if (kind.ears === 'horn' || kind.ears === 'long') {
    g.moveTo(7, -7.4);
    g.lineTo(9, -11.5);
  }
  g.stroke();
  g.restore();
}
