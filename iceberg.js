// The iceberg. When a year ends its city freezes into the ice, the newest on top and the older ones further down.
// It turns slowly, and a finger can turn it. Nothing is saved for it: a finished city is worked out again from its year.
'use strict';

const ICE_TURN = 4 * 60; // seconds to go round once
const ICE_FLAT = 0.45; // the islands sit closer to level in the ice than in the sky
const iceYears = () => {
  const out = [];
  for (let y = new Date().getFullYear() - 1; y >= CITY_FROM; y--) out.push(y);
  return out;
};

// One frozen city: its islands, and a small picture of everything on them. day is how far it had got.
class FrozenCity {
  constructor(year, day) {
    const plan = cityPlan(year),
      life = creaturesOn(cityLife(plan), day),
      blocks = plan.order.filter(b => b.from <= day);
    Object.assign(this, { year, day, spots: [] });
    const mid = k => (Math.min(...blocks.map(b => b[k])) + Math.max(...blocks.map(b => b[k]))) * 2.5 + 2;
    this.cx = mid('bx');
    this.cy = mid('by');
    this.wide = 0;
    this.blocks = blocks.map(b => {
      const x = b.bx * 5 + 2 - this.cx,
        y = b.by * 5 + 2 - this.cy;
      this.wide = Math.max(this.wide, Math.sqrt(x * x + y * y) + 2.8);
      return { x, y, z: b.z * ICE_FLAT, things: b.items.filter(i => i.day <= day && !forgotten(plan, i, day)).map(i => (i.big ? i : cityItem(plan, i.day))) };
    });
    this.wide = Math.max(this.wide, 9);

    // Every picture goes on one sheet, because that's quicker to draw from
    const seen = new Map(),
      cell = (key, w, ht, draw) => {
        if (!seen.has(key)) seen.set(key, { w, ht, draw });
        return seen.get(key);
      };
    this.blocks.forEach((b, n) => {
      b.things = b.things.map(i => {
        const art = CITY_ART[i.thing],
          stage = i.big ? buildStage(i, day) : 6;
        return {
          item: i,
          x: i.x + i.s / 2 - this.cx - b.x,
          y: i.y + i.s / 2 - this.cy - b.y,
          pic: cell(`${i.thing}/${i.paint}/${i.s}/${stage}`, i.s * TILE * 2.3, art.tall * i.s * LIFT + i.s * TILE + (stage < 6 ? 44 : 24), pen => {
            pen.at(-i.s / 2, -i.s / 2, 0, i.s, i.thing + i.paint);
            if (stage === 6) art.draw(pen, i.paint);
            else drawSite(pen, art, i.paint, stage);
          })
        };
      });
      // A few of the creatures, stopped where they stood
      life.here
        .filter(c => plan.order[c.block] === blocks[n])
        .slice(0, 3)
        .forEach((c, i) => {
          const kind = cityLife(plan).kinds[c.kind];
          b.things.push({ creature: { c, kind }, x: [-2, 0, 2][i], y: [2, -1, 0][i], pic: cell('c' + c.id, 40, 44, pen => drawCreature(pen.g, 0, 0, 20 * c.size, c, kind)) });
        });
    });
    const all = [...seen.values()].sort((a, b) => b.ht - a.ht),
      width = 1536;
    let x = 0,
      y = 0,
      row = 0;
    for (const p of all) {
      if (x + p.w > width) {
        x = 0;
        y += row;
        row = 0;
      }
      Object.assign(p, { sx: Math.ceil(x), sy: Math.ceil(y) });
      x += Math.ceil(p.w) + 2;
      row = Math.max(row, Math.ceil(p.ht) + 2);
    }
    this.sheet = h('canvas', { width, height: Math.ceil(y + row) });
    const g = this.sheet.getContext('2d'),
      pen = new CityPen(g, 0, true);
    pen.glow = () => {}; // a glow would be cut off at the edge of its picture
    for (const p of all) {
      p.foot = p.ht - (p.w / 2.3) * 0.5 - 8; // where the middle of the plot is in the picture
      g.save();
      g.beginPath();
      g.rect(p.sx, p.sy, p.w, p.ht);
      g.clip();
      g.translate(p.sx + p.w / 2, p.sy + p.foot);
      p.draw(pen);
      g.restore();
      delete p.draw;
    }
    // Blue all through, with some of the windows still lit
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(74,158,196,.32)';
    g.fillRect(0, 0, width, this.sheet.height);
  }
  // turn is in radians. ox and oy are the middle on the screen and k the scale.
  draw(g, ox, oy, k, turn) {
    const cos = Math.cos(turn),
      sin = Math.sin(turn),
      R = TILE * Math.SQRT2,
      at = (x, y, z) => [ox + (x * cos - y * sin) * R * k, oy + ((x * sin + y * cos) * R * 0.5 - z * LIFT) * k],
      deep = o => o.x * sin + o.y * cos,
      face = (points, colour) => {
        g.beginPath();
        points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.fillStyle = colour;
        g.fill();
      };
    this.spots = [];
    for (const b of this.blocks.slice().sort((a, c) => deep(a) - deep(c))) {
      const corners = [[-2.1, -2.1], [2.1, -2.1], [2.1, 2.1], [-2.1, 2.1]].map(([x, y]) => [b.x + x, b.y + y]),
        tip = at(b.x, b.y, b.z - 3.4);
      corners.forEach((c, i) => {
        const d = corners[(i + 1) % 4],
          out = { x: (c[0] + d[0]) / 2 - b.x, y: (c[1] + d[1]) / 2 - b.y },
          front = deep(out);
        if (front <= 0) return;
        const side = (out.x * cos - out.y * sin) / 2.1; // -1 is facing left, 1 is facing right
        face([at(...c, b.z - 0.3), at(...d, b.z - 0.3), tip], cityMix('#3a6f8d', '#1c4560', (side + 1) / 2));
        face([at(...c, b.z), at(...d, b.z), at(...d, b.z - 0.3), at(...c, b.z - 0.3)], cityMix('#6fa9c0', '#3d7390', (side + 1) / 2));
      });
      face(corners.map(c => at(...c, b.z)), '#a5d3e2');
      for (const t of b.things.slice().sort((a, c) => deep(a) - deep(c))) {
        const [x, y] = at(b.x + t.x, b.y + t.y, b.z),
          p = t.pic,
          box = [x - (p.w / 2) * k, y - p.foot * k, p.w * k, p.ht * k];
        g.drawImage(this.sheet, p.sx, p.sy, p.w, p.ht, ...box);
        this.spots.push({ t, box, x, y });
      }
    }
  }
  free() {
    this.sheet.width = this.sheet.height = 0;
  }
}

/* ----- The ice round them ----- */
// Rings of points from the top to the bottom. levels is how many cities are inside.
function iceShape(levels) {
  const rand = cityDice('ice' + levels),
    round = 8,
    rings = [[1.25, 0.34], [0.92, 0.82], [0.3, 1.12], [-0.45, 1.14]];
  for (let i = 1; i < levels; i++) rings.push([-i * 1.5 + 0.3, 1.02], [-i * 1.5 - 0.45, 1.1]);
  const low = -(levels - 1) * 1.5;
  rings.push([low - 0.95, 0.68]);
  const points = rings.map(([z, r]) => Array.from({ length: round }, (_, i) => ({ a: ((i + rand() * 0.55) / round) * Math.PI * 2, r: r * (0.8 + rand() * 0.34), z: z + (rand() - 0.5) * 0.34 }))),
    faces = [];
  const top = { a: 0, r: 0.05, z: 1.55 },
    bottom = { a: 1, r: 0.12, z: low - 1.35 };
  for (let i = 0; i < round; i++) {
    const j = (i + 1) % round;
    faces.push([top, points[0][i], points[0][j]], [bottom, points.at(-1)[i], points.at(-1)[j]]);
    for (let n = 1; n < points.length; n++) {
      faces.push([points[n - 1][i], points[n - 1][j], points[n][i]], [points[n - 1][j], points[n][j], points[n][i]]);
    }
  }
  return faces;
}
function drawIce(g, faces, ox, oy, size, turn, front) {
  for (const f of faces) {
    const p = f.map(q => [ox + Math.cos(q.a + turn) * q.r * size, oy + (Math.sin(q.a + turn) * q.r * 0.32 - q.z * 0.62) * size]),
      deep = f.reduce((n, q) => n + Math.sin(q.a + turn) * q.r, 0),
      side = f.reduce((n, q) => n + Math.cos(q.a + turn) * q.r, 0) / 3;
    if (deep > 0 !== front) continue;
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    const up = f.reduce((n, q) => n + q.z, 0) / 3,
      // Each face catches the light a bit differently, like cut glass
      grain = ((Math.sin(f[0].a * 91 + f[1].a * 47 + f[2].z * 63) + 1) / 2) * 0.6,
      bright = inside(0.2 - side * 0.4 + up * 0.16 + grain, 0, 1);
    g.fillStyle = front ? `rgba(${150 + bright * 90},${214 + bright * 34},${236 + bright * 16},${0.03 + bright * bright * 0.34})` : `rgba(70,150,185,${0.12 + bright * 0.2})`;
    g.fill();
    g.strokeStyle = front ? 'rgba(226,247,255,.13)' : 'rgba(170,220,238,.05)';
    g.lineWidth = 1;
    g.stroke();
  }
}

/* ----- The page ----- */
function drawIceberg(view) {
  const canvas = h('canvas'),
    line = h('p'),
    card = h('div', { className: 'city-card', hidden: true }),
    picks = h('div', { className: 'city-years' }),
    done = iceYears(),
    now = cityToday(),
    box = h('div', { className: 'ice' }, canvas, h('button', { className: 'quiet city-home', onclick: () => go('city') }, '‹ The city'), h('div', { className: 'city-name' }, h('h1', null, 'The iceberg'), line, picks), card);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'An iceberg with old cities frozen inside it');
  view.append(box);
  let level = 0, // which city we're looking at, from the newest
    drift = 0, // where the camera has got to on the way there
    turn = 0.5,
    held = null,
    preview = null,
    faces = iceShape(Math.max(1, done.length));
  const cities = new Map(),
    cityAt = n => {
      if (preview) return n === 0 ? preview : null;
      if (!(n in done)) return null;
      if (!cities.has(n)) cities.set(n, new FrozenCity(done[n], cityLast(done[n])));
      return cities.get(n);
    };
  const specks = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, v: 0.0002 + Math.random() * 0.0005 }));
  const words = () => {
    card.hidden = true;
    picks.replaceChildren();
    if (done.length) {
      const y = done[level];
      line.textContent = `The city of ${y}, just as it was on New Year’s Eve`;
      if (done.length > 1) done.forEach((y, i) => picks.append(h('button', { className: i === level ? 'on' : '', onclick: () => ((level = i), words()) }, String(y))));
      return;
    }
    const left = cityLast(now.year) - now.day + 1;
    line.textContent = preview
      ? 'This is only a look ahead. The real one keeps growing until New Year’s Eve.'
      : `It’s empty. The city of ${now.year} freezes in here on New Year’s Day, ${left === 1 ? 'tomorrow' : `in ${left} days`}.`;
    picks.append(
      h(
        'button',
        {
          onclick: () => {
            if (preview) {
              preview.free();
              preview = null;
            } else preview = new FrozenCity(now.year, now.day);
            words();
            frame();
          }
        },
        preview ? 'Back to empty' : 'See how it will look'
      )
    );
  };
  const frame = () => {
    const w = box.clientWidth,
      ht = box.clientHeight,
      dpr = Math.min(1.5, devicePixelRatio || 1);
    if (!w || !ht) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(ht * dpr)) Object.assign(canvas, { width: Math.round(w * dpr), height: Math.round(ht * dpr) });
    const g = canvas.getContext('2d'),
      size = Math.min(w * 0.44, ht * 0.5),
      ox = w / 2,
      step = 1.5 * 0.62 * size,
      oy = ht * 0.5 + 0.06 * size - drift * step;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sea = g.createLinearGradient(0, 0, 0, ht);
    sea.addColorStop(0, '#12506c');
    sea.addColorStop(0.55, '#08324c');
    sea.addColorStop(1, '#031525');
    g.fillStyle = sea;
    g.fillRect(0, 0, w, ht);
    for (let i = 0; i < 6; i++) {
      const x = w * (0.1 + i * 0.16);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + w * 0.07, 0);
      g.lineTo(x + w * (0.05 + (i - 2) * 0.05), ht);
      g.lineTo(x + w * (-0.08 + (i - 2) * 0.05), ht);
      g.fillStyle = `rgba(150,220,240,${0.03 + (i % 3) * 0.012})`;
      g.fill();
    }
    drawIce(g, faces, ox, oy, size, turn, false);
    for (let n = Math.max(0, Math.ceil(drift) + 1); n >= Math.floor(drift) - 1; n--) {
      const c = cityAt(n),
        far = Math.abs(n - drift);
      if (!c || far > 1.4) continue;
      const k = size / (c.wide * TILE * Math.SQRT2);
      g.globalAlpha = 1 - Math.min(0.72, far * 0.72);
      c.draw(g, ox, oy + n * step, k * (1 - Math.min(1, far) * 0.18), turn + n);
      g.globalAlpha = 1;
    }
    drawIce(g, faces, ox, oy, size, turn, true);
    g.fillStyle = '#cdeefa';
    for (const s of specks) {
      s.y = (s.y + 1 - s.v) % 1;
      g.globalAlpha = 0.2 + s.r * 0.2;
      g.beginPath();
      g.arc(s.x * w, s.y * ht, s.r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = Date.now();
  const timer = setInterval(() => {
    if (!box.isConnected) {
      clearInterval(timer);
      cities.forEach(c => c.free());
      if (preview) preview.free();
      canvas.width = canvas.height = 0;
      return;
    }
    const gone = Math.min(1, (Date.now() - last) / 1000);
    last = Date.now();
    if (document.hidden) return;
    if (!held && !still) turn += (gone / ICE_TURN) * Math.PI * 2;
    drift = still || Math.abs(level - drift) < 0.01 ? level : drift + (level - drift) * 0.16;
    frame();
  }, 80);
  canvas.onpointerdown = e => {
    held = { x: e.clientX, y: e.clientY, turn, moved: false };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!held) return;
    if (Math.abs(e.clientX - held.x) > 6) held.moved = true;
    if (held.moved) turn = held.turn - (e.clientX - held.x) / 220;
  };
  canvas.onpointercancel = () => (held = null);
  canvas.onpointerup = e => {
    const was = held;
    held = null;
    if (!was || was.moved) return;
    const c = cityAt(level),
      r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      // A creature is small, so it only has to be close
      hit = c && c.spots.filter(({ t, box: [l, top, w, ht] }) => x > l + w * 0.14 && x < l + w * 0.86 && y > top && y < top + ht).pop();
    card.hidden = !hit;
    if (!hit) return;
    const { item, creature } = hit.t,
      when = d => cityWhen(dayKey(cityDate(c.year, d)));
    if (creature) return card.replaceChildren(...cityLines([`A ${creature.kind.name}`, 'Stopped mid-step.']));
    const unfinished = item.big && buildStage(item, c.day) < 6;
    card.replaceChildren(...cityLines(unfinished ? ['The big build', 'It isn’t finished yet, so it’s still a secret.'] : [firstUpper(item.name), item.big ? `Finished on ${when(item.end)} ${c.year}.` : `Built on ${when(item.day)} ${c.year}.`]));
  };
  words();
  frame();
}
if (route().page === 'iceberg') draw();
