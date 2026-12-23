// How everything in the impossible city is drawn. city.js decides what goes where and when.
// It's all plain shapes on a canvas: x goes down to the right, y goes down to the left, z goes up.
'use strict';

const TILE = 32, // half the width of one plot
  LIFT = 28; // how tall one storey is
// Top, left side, right side
const PAINT = {
  navy: ['#4a6596', '#293f66', '#1c2b4a'],
  purple: ['#8a5f9f', '#5a3a6a', '#3c2547'],
  teal: ['#4f8f9b', '#2f6270', '#1c414c'],
  brick: ['#b07268', '#7a4a48', '#54302e'],
  sand: ['#ead9b5', '#b89f7a', '#86705a'],
  coral: ['#f0805f', '#e0654c', '#b54a3a'],
  mint: ['#7fd8c9', '#5fc3b5', '#3c8f86'],
  stone: ['#8d97ab', '#636d83', '#454d61'],
  wood: ['#a97f58', '#7d5a3c', '#563d29'],
  steel: ['#d9a441', '#b98530', '#8a6122'],
  leaf: ['#74b36f', '#4f8f57', '#35683f'],
  snow: ['#eef4fb', '#c3d2e4', '#94a7c0'],
  glass: ['#bfe6f5cc', '#7fc0dc99', '#4f8fb099'],
  dark: ['#3a3450', '#262138', '#171424'],
  gold: ['#ffe08a', '#e3b04b', '#a87828'],
  pink: ['#ffb3c6', '#e8829c', '#b05a78'],
  bone: ['#f6efdc', '#d9cfb4', '#a89f88']
};
const WALLS = ['navy', 'purple', 'teal', 'brick'];

const cityMix = (a, b, k) => {
  const n = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)),
    x = n(a),
    y = n(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('') + a.slice(7);
};
// The same numbers every time for the same seed, so every device draws the same city
function cityDice(seed) {
  let a = Math.floor(lookNumber(String(seed)) * 4294967296);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class CityPen {
  // light: 0 at night, 1 in the day
  constructor(g, light, snowy) {
    Object.assign(this, { g, light, snowy, x: 0, y: 0, z: 0, s: 1, lit: true, rand: Math.random, tones: {} });
  }
  // Everything after this is drawn inside a plot s wide, with 0 to 1 across it
  at(x, y, z, s, seed) {
    Object.assign(this, { x, y, z, s, rand: cityDice(seed) });
  }
  tone(c) {
    return (this.tones[c] = this.tones[c] || cityMix(c, '#dcecff', this.light * 0.2));
  }
  p(x, y, z = 0) {
    const X = this.x + x * this.s,
      Y = this.y + y * this.s;
    return [(X - Y) * TILE, (X + Y) * (TILE / 2) - (this.z + z * this.s) * LIFT];
  }
  fill(points, colour) {
    const g = this.g;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = this.tone(colour);
    g.fill();
  }
  line(points, colour, width) {
    const g = this.g;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = this.tone(colour);
    g.lineWidth = width;
    g.lineCap = g.lineJoin = 'round';
    g.stroke();
  }
  flat(x, y, z, w, d, colour) {
    this.fill([this.p(x, y, z), this.p(x + w, y, z), this.p(x + w, y + d, z), this.p(x, y + d, z)], colour);
  }
  box(x, y, z, w, d, ht, paint, windows = 0) {
    const [top, left, right] = PAINT[paint],
      X = x + w,
      Y = y + d,
      Z = z + ht;
    this.fill([this.p(x, Y, z), this.p(X, Y, z), this.p(X, Y, Z), this.p(x, Y, Z)], left);
    this.fill([this.p(X, y, z), this.p(X, Y, z), this.p(X, Y, Z), this.p(X, y, Z)], right);
    this.flat(x, y, Z, w, d, top);
    if (windows) {
      this.windows((u, v) => this.p(x + u * w, Y, z + v * ht), w, ht, windows);
      this.windows((u, v) => this.p(X, y + u * d, z + v * ht), d, ht, windows);
    }
  }
  windows(on, wide, tall, chance) {
    const cols = Math.max(1, Math.floor((wide * this.s) / 0.24)),
      rows = Math.max(1, Math.floor((tall * this.s) / 0.36)),
      { g } = this;
    for (const lit of [false, true]) {
      g.beginPath();
      const again = cityDice(this.rand() + 'w');
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const here = again() < chance * (this.lit ? 1 - this.light * 0.45 : 0);
          if (here !== lit) continue;
          const u = (c + 0.27) / cols,
            U = (c + 0.73) / cols,
            v = (r + 0.3) / rows,
            V = (r + 0.78) / rows;
          [on(u, v), on(U, v), on(U, V), on(u, V)].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.closePath();
        }
      g.fillStyle = lit ? '#ffd77a' : 'rgba(8,12,28,.28)';
      g.fill();
    }
  }
  pyramid(x, y, z, w, d, ht, paint) {
    const tip = this.p(x + w / 2, y + d / 2, z + ht),
      [top, left, right] = PAINT[paint];
    this.fill([this.p(x, y, z), this.p(x + w, y, z), tip], top);
    this.fill([this.p(x, y, z), this.p(x, y + d, z), tip], top);
    this.fill([this.p(x, y + d, z), this.p(x + w, y + d, z), tip], left);
    this.fill([this.p(x + w, y, z), this.p(x + w, y + d, z), tip], right);
  }
  // A roof with a ridge
  gable(x, y, z, w, d, ht, paint, wall) {
    const a = this.p(x, y + d / 2, z + ht),
      b = this.p(x + w, y + d / 2, z + ht);
    this.fill([this.p(x, y, z), this.p(x + w, y, z), b, a], PAINT[paint][2]);
    this.fill([this.p(x + w, y, z), this.p(x + w, y + d, z), b], PAINT[wall][2]);
    this.fill([this.p(x, y + d, z), this.p(x + w, y + d, z), b, a], PAINT[this.snowy ? 'snow' : paint][this.snowy ? 0 : 1]);
  }
  ring(x, y, z, r, a = 0, b = Math.PI * 2, back = false) {
    const [cx, cy] = this.p(x, y, z),
      R = r * this.s * TILE * Math.SQRT2;
    this.g.ellipse(cx, cy, R, R / 2, 0, a, b, back);
  }
  disc(x, y, z, r, colour) {
    this.g.beginPath();
    this.ring(x, y, z, r);
    this.g.fillStyle = this.tone(colour);
    this.g.fill();
  }
  tube(x, y, z, r, ht, paint, r2 = r) {
    const { g } = this,
      [cx] = this.p(x, y, z),
      R = Math.max(r, r2) * this.s * TILE * Math.SQRT2,
      shade = g.createLinearGradient(cx - R, 0, cx + R, 0);
    shade.addColorStop(0, this.tone(PAINT[paint][1]));
    shade.addColorStop(0.35, this.tone(PAINT[paint][0]));
    shade.addColorStop(1, this.tone(PAINT[paint][2]));
    g.beginPath();
    this.ring(x, y, z, r, 0, Math.PI);
    this.ring(x, y, z + ht, r2, Math.PI, 0, true);
    g.closePath();
    g.fillStyle = shade;
    g.fill();
    if (r2 > 0.02) this.disc(x, y, z + ht, r2, PAINT[paint][0]);
  }
  cone(x, y, z, r, ht, paint) {
    this.tube(x, y, z, r, ht, paint, 0);
  }
  ball(x, y, z, r, paint, half) {
    const { g } = this,
      [cx, cy] = this.p(x, y, z),
      R = r * this.s * TILE * Math.SQRT2,
      shade = g.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R * 1.1);
    shade.addColorStop(0, this.tone(PAINT[paint][0]));
    shade.addColorStop(0.6, this.tone(PAINT[paint][1]));
    shade.addColorStop(1, this.tone(PAINT[paint][2]));
    g.beginPath();
    if (half) {
      g.arc(cx, cy, R, Math.PI, 0);
      this.ring(x, y, z, r, 0, Math.PI);
    } else g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fillStyle = shade;
    g.fill();
  }
  glow(x, y, z, r, colour = '#ffd77a') {
    if (!this.lit) return;
    const { g } = this,
      [cx, cy] = this.p(x, y, z),
      R = r * this.s * TILE,
      shade = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    shade.addColorStop(0, colour + (this.light > 0.5 ? '66' : 'cc'));
    shade.addColorStop(1, colour + '00');
    g.fillStyle = shade;
    g.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  tree(x, y, z, size, paint = this.snowy ? 'snow' : 'leaf') {
    this.tube(x, y, z, size * 0.1, size * 0.5, 'wood');
    this.cone(x, y, z + size * 0.4, size * 0.42, size * 0.9, paint);
    this.cone(x, y, z + size * 0.9, size * 0.32, size * 0.8, paint);
  }
  // The next three are flat on to you, measured from a point: 1 is half the plot's width on the screen
  spot(x, y, z) {
    const [cx, cy] = this.p(x, y, z),
      k = this.s * TILE;
    return (u, v) => [cx + u * k, cy - v * k];
  }
  shape(at, points, colour) {
    this.fill(points.map(([u, v]) => at(u, v)), colour);
  }
  // A smooth line through some points
  curve(at, points, colour, width, fill) {
    const { g } = this,
      q = points.map(([u, v]) => at(u, v));
    g.beginPath();
    g.moveTo(...q[0]);
    for (let i = 1; i < q.length - 1; i++) {
      const last = i === q.length - 2;
      g.quadraticCurveTo(...q[i], last ? q[i + 1][0] : (q[i][0] + q[i + 1][0]) / 2, last ? q[i + 1][1] : (q[i][1] + q[i + 1][1]) / 2);
    }
    if (fill) {
      g.closePath();
      g.fillStyle = this.tone(fill);
      g.fill();
    }
    if (width) {
      g.strokeStyle = this.tone(colour);
      g.lineWidth = width * this.s * TILE;
      g.lineCap = g.lineJoin = 'round';
      g.stroke();
    }
  }
  blob(at, u, v, ru, rv, paint, turn = 0) {
    const { g } = this,
      [cx, cy] = at(u, v),
      a = ru * this.s * TILE,
      b = rv * this.s * TILE;
    g.save();
    g.translate(cx, cy);
    g.rotate(turn);
    g.scale(a, b);
    const c = PAINT[paint] || [paint, paint, paint],
      shade = g.createRadialGradient(-0.35, -0.45, 0.1, 0, 0, 1.1);
    shade.addColorStop(0, this.tone(c[0]));
    shade.addColorStop(0.6, this.tone(c[1]));
    shade.addColorStop(1, this.tone(c[2]));
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.fillStyle = shade;
    g.fill();
    g.restore();
  }
  steps(x, y, z, w, d, ht, n, paint) {
    for (let i = 0; i < n; i++) this.box(x + (w * i) / n, y, z, w / n, d, ht * (1 - i / n), paint);
  }
  // Round things that stand up, like a big wheel, seen face on
  hoop(x, y, z, r, colour, width, fill) {
    const { g } = this,
      [cx, cy] = this.p(x, y, z),
      R = r * this.s * TILE;
    g.beginPath();
    g.ellipse(cx, cy, R * 0.86, R, 0, 0, Math.PI * 2);
    if (fill) {
      g.fillStyle = this.tone(fill);
      g.fill();
    }
    g.strokeStyle = this.tone(colour);
    g.lineWidth = width * this.s;
    g.stroke();
    return [cx, cy, R * 0.86, R];
  }
}

const otherWall = (paint, n = 1) => WALLS[(WALLS.indexOf(paint) + n + 4) % 4];
function cityRoof(p, kind, x, y, z, w) {
  if (kind === 0) p.pyramid(x + w * 0.1, y + w * 0.1, z, w * 0.8, w * 0.8, w * 1.2, 'coral');
  if (kind === 1) p.ball(x + w / 2, y + w / 2, z, w * 0.36, 'mint', true);
  if (kind === 2) {
    p.flat(x + w * 0.08, y + w * 0.08, z, w * 0.84, w * 0.84, PAINT.leaf[0]);
    p.tree(x + w * 0.35, y + w * 0.4, z, w * 0.4);
    p.tree(x + w * 0.7, y + w * 0.6, z, w * 0.32);
  }
  if (kind === 3) {
    p.box(x + w * 0.25, y + w * 0.25, z, w * 0.4, w * 0.4, w * 0.3, 'stone');
    p.line([p.p(x + w * 0.45, y + w * 0.45, z + w * 0.3), p.p(x + w * 0.45, y + w * 0.45, z + w * 1.3)], '#d8e2f0', 1.5);
  }
}
function cityClock(p, x, y, z, r) {
  const [cx, cy, a, b] = p.hoop(x, y, z, r, '#e9dcc0', 1.4, '#fff3d0');
  p.line([[cx, cy - b * 0.7], [cx, cy], [cx + a * 0.5, cy + b * 0.2]], '#2a2538', 1.2 * p.s);
}

// Each one is drawn on a plot from 0 to 1. tall is how high it gets, in plots.
const CITY_ART = {
  /* Small things: one a day */
  camp: {
    tall: 0.8,
    draw(p) {
      for (const [x, y] of [[0.05, 0.1], [0.6, 0.05], [0.08, 0.62]]) {
        p.box(x, y, 0, 0.32, 0.32, 0.26, 'wood', 0.9);
        p.pyramid(x - 0.04, y - 0.04, 0.26, 0.4, 0.4, 0.36, 'sand');
      }
      p.glow(0.68, 0.68, 0.08, 0.6, '#ff9c4a');
      p.cone(0.68, 0.68, 0, 0.07, 0.24, 'coral');
    }
  },
  house: {
    tall: 1.2,
    draw(p, c) {
      const ht = 0.5 + p.rand() * 0.35;
      p.box(0.14, 0.14, 0, 0.72, 0.72, ht, c, 0.6);
      p.gable(0.08, 0.08, ht, 0.84, 0.84, 0.45, 'coral', c);
    }
  },
  tall: {
    tall: 3,
    draw(p, c) {
      const ht = 1.3 + p.rand() * 1.5,
        w = 0.62 + p.rand() * 0.16,
        e = (1 - w) / 2;
      p.box(e, e, 0, w, w, ht, c, 0.5);
      cityRoof(p, Math.floor(p.rand() * 5), e, e, ht, w);
    }
  },
  upside: {
    tall: 1.7,
    draw(p, c) {
      const { g } = p,
        tip = p.p(0.5, 0.5, 0);
      p.fill([tip, p.p(0.1, 0.9, 0.5), p.p(0.9, 0.9, 0.5)], PAINT.coral[1]);
      p.fill([tip, p.p(0.9, 0.1, 0.5), p.p(0.9, 0.9, 0.5)], PAINT.coral[2]);
      p.box(0.14, 0.14, 0.5, 0.72, 0.72, 0.8, c, 0.6);
      p.flat(0.2, 0.2, 1.3, 0.6, 0.6, PAINT.leaf[0]);
      g.lineWidth = 1;
    }
  },
  leaning: {
    tall: 2.4,
    draw(p, c) {
      for (let i = 0; i < 5; i++) p.box(0.08 + i * 0.06, 0.26 - i * 0.03, i * 0.42, 0.56, 0.56, 0.42, i % 2 ? otherWall(c) : c, 0.5);
      p.pyramid(0.34, 0.08, 2.1, 0.54, 0.54, 0.4, 'coral');
    }
  },
  stilts: {
    tall: 2.1,
    draw(p, c) {
      for (const [x, y] of [[0.22, 0.22], [0.78, 0.22], [0.22, 0.78], [0.78, 0.78]]) p.line([p.p(x, y, 0), p.p(x, y, 1)], PAINT.wood[0], 2);
      p.box(0.14, 0.14, 1, 0.72, 0.72, 0.5, c, 0.8);
      p.gable(0.08, 0.08, 1.5, 0.84, 0.84, 0.42, 'sand', c);
      p.line([p.p(0.5, 0.95, 0), p.p(0.5, 0.86, 1)], PAINT.sand[0], 1.5);
    }
  },
  stairs: {
    tall: 1.6,
    draw(p) {
      p.steps(0.08, 0.3, 0, 0.84, 0.4, 1.5, 7, 'glass');
    }
  },
  door: {
    tall: 1.1,
    draw(p, c) {
      p.box(0.2, 0.44, 0, 0.6, 0.14, 1, 'sand');
      p.fill([p.p(0.29, 0.58, 0), p.p(0.71, 0.58, 0), p.p(0.71, 0.58, 0.86), p.p(0.29, 0.58, 0.86)], PAINT[c][0]);
      p.glow(0.5, 0.6, 0.45, 0.6);
    }
  },
  park: {
    tall: 0.8,
    draw(p) {
      p.flat(0.02, 0.02, 0.01, 0.96, 0.96, PAINT[p.snowy ? 'snow' : 'leaf'][p.snowy ? 1 : 0]);
      p.line([p.p(0, 0.5, 0.02), p.p(0.45, 0.45, 0.02), p.p(1, 0.62, 0.02)], PAINT.sand[0], 3);
      for (const [x, y, s] of [[0.2, 0.2, 0.5], [0.7, 0.18, 0.42], [0.25, 0.78, 0.4], [0.78, 0.85, 0.46]]) p.tree(x, y, 0, s);
    }
  },
  pond: {
    tall: 0.5,
    draw(p) {
      p.disc(0.5, 0.5, 0.01, 0.42, PAINT.stone[0]);
      p.disc(0.5, 0.5, 0.02, 0.36, p.snowy ? '#d6ecf8' : '#4d9fd0');
      p.tree(0.15, 0.2, 0, 0.4);
    }
  },
  fountain: {
    tall: 1,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.36, 0.14, 'stone');
      p.disc(0.5, 0.5, 0.14, 0.3, '#6fc3ea');
      p.tube(0.5, 0.5, 0.14, 0.06, 0.4, 'stone');
      const [x, y] = p.p(0.5, 0.5, 0.62),
        s = p.s;
      for (const k of [-1, 1]) {
        p.g.beginPath();
        p.g.moveTo(x, y);
        p.g.quadraticCurveTo(x + k * 9 * s, y - 14 * s, x + k * 13 * s, y + 12 * s);
        p.g.strokeStyle = '#aee3fb';
        p.g.lineWidth = 1.6 * s;
        p.g.stroke();
      }
    }
  },
  lamps: {
    tall: 1,
    draw(p) {
      for (const [x, y] of [[0.2, 0.2], [0.8, 0.25], [0.3, 0.75], [0.8, 0.8]]) {
        p.line([p.p(x, y, 0), p.p(x, y, 0.8)], '#2a3348', 2);
        p.glow(x, y, 0.86, 0.45);
        p.ball(x, y, 0.86, 0.05, 'sand');
      }
    }
  },
  market: {
    tall: 0.6,
    draw(p) {
      ['coral', 'mint', 'sand', 'purple'].forEach((c, i) => {
        const x = 0.08 + (i % 2) * 0.48,
          y = 0.08 + (i >> 1) * 0.48;
        p.box(x, y, 0, 0.34, 0.34, 0.28, 'wood');
        p.pyramid(x - 0.05, y - 0.05, 0.28, 0.44, 0.44, 0.24, c);
      });
    }
  },
  greenhouse: {
    tall: 0.9,
    draw(p) {
      p.flat(0.1, 0.1, 0, 0.8, 0.8, PAINT.wood[1]);
      p.tree(0.35, 0.4, 0, 0.4, 'leaf');
      p.tree(0.65, 0.6, 0, 0.4, 'leaf');
      p.box(0.1, 0.1, 0, 0.8, 0.8, 0.5, 'glass');
      p.pyramid(0.1, 0.1, 0.5, 0.8, 0.8, 0.36, 'glass');
    }
  },
  balloon: {
    tall: 2.6,
    draw(p, c) {
      p.line([p.p(0.5, 0.5, 0), p.p(0.5, 0.5, 1.1)], '#cfd8e6', 1);
      p.box(0.4, 0.4, 1.1, 0.2, 0.2, 0.16, 'wood');
      p.line([p.p(0.4, 0.6, 1.26), p.p(0.32, 0.68, 1.8)], '#cfd8e6', 1);
      p.line([p.p(0.6, 0.4, 1.26), p.p(0.68, 0.32, 1.8)], '#cfd8e6', 1);
      p.ball(0.5, 0.5, 2, 0.32, c === 'navy' ? 'coral' : c);
      const [x, y] = p.p(0.5, 0.5, 2),
        r = 0.32 * p.s * TILE * Math.SQRT2;
      p.g.beginPath();
      p.g.ellipse(x, y, r * 0.4, r, 0, 0, Math.PI * 2);
      p.g.strokeStyle = '#ffffff55';
      p.g.lineWidth = 1.5;
      p.g.stroke();
    }
  },
  statue: {
    tall: 1.5,
    draw(p) {
      p.box(0.26, 0.26, 0, 0.48, 0.48, 0.4, 'stone');
      p.tube(0.5, 0.5, 0.4, 0.12, 0.5, 'sand', 0.09);
      p.ball(0.5, 0.5, 1.02, 0.08, 'sand');
      p.line([p.p(0.5, 0.5, 0.82), p.p(0.75, 0.3, 1.3)], PAINT.sand[0], 3 * p.s);
    }
  },
  bell: {
    tall: 2.4,
    draw(p, c) {
      p.box(0.24, 0.24, 0, 0.52, 0.52, 1.3, c, 0.3);
      for (const [x, y] of [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]]) p.line([p.p(x, y, 1.3), p.p(x, y, 1.75)], PAINT.sand[0], 2);
      p.cone(0.5, 0.5, 1.38, 0.13, 0.3, 'steel');
      p.pyramid(0.2, 0.2, 1.75, 0.6, 0.6, 0.55, 'coral');
    }
  },
  pub: {
    tall: 1.2,
    draw(p) {
      p.box(0.06, 0.16, 0, 0.88, 0.68, 0.6, 'brick', 1);
      p.gable(0.02, 0.1, 0.6, 0.96, 0.8, 0.4, 'dark', 'brick');
      p.fill([p.p(0.1, 0.85, 0.42), p.p(0.86, 0.85, 0.42), p.p(0.86, 0.85, 0.56), p.p(0.1, 0.85, 0.56)], '#2f8f5b');
      p.box(0.68, 0.2, 0.75, 0.12, 0.12, 0.4, 'stone');
    }
  },
  stables: {
    tall: 1,
    draw(p) {
      p.box(0.04, 0.08, 0, 0.92, 0.42, 0.42, 'wood');
      for (let i = 0; i < 3; i++) p.fill([p.p(0.12 + i * 0.29, 0.5, 0), p.p(0.32 + i * 0.29, 0.5, 0), p.p(0.32 + i * 0.29, 0.5, 0.32), p.p(0.12 + i * 0.29, 0.5, 0.32)], PAINT.dark[1]);
      p.gable(0, 0.04, 0.42, 1, 0.5, 0.3, 'coral', 'wood');
      // A horse
      p.box(0.4, 0.74, 0.16, 0.26, 0.08, 0.14, 'sand');
      for (const x of [0.42, 0.62]) p.line([p.p(x, 0.78, 0), p.p(x, 0.78, 0.18)], PAINT.sand[1], 1.5 * p.s);
      p.line([p.p(0.64, 0.78, 0.28), p.p(0.72, 0.78, 0.44), p.p(0.78, 0.78, 0.4)], PAINT.sand[0], 3 * p.s);
    }
  },
  gym: {
    tall: 1.3,
    draw(p) {
      p.box(0.1, 0.1, 0, 0.8, 0.8, 0.7, 'stone', 1);
      const a = p.p(0.2, 0.8, 1),
        b = p.p(0.8, 0.2, 1);
      p.line([a, b], '#d8e2f0', 3 * p.s);
      for (const k of [0.1, 0.22, 0.78, 0.9]) {
        const x = a[0] + (b[0] - a[0]) * k;
        p.line([[x, a[1] - 9 * p.s], [x, a[1] + 9 * p.s]], PAINT.coral[1], 5 * p.s);
      }
    }
  },
  xmas: {
    tall: 2.5,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.07, 0.4, 'wood');
      [0.44, 0.36, 0.27].forEach((r, i) => p.cone(0.5, 0.5, 0.3 + i * 0.55, r, 0.95, 'leaf'));
      const colours = ['#ff7a6b', '#ffd77a', '#7cc4ff'];
      for (let i = 0; i < 16; i++) {
        const t = i / 16,
          [x, y] = p.p(0.5, 0.5, 0.45 + t * 1.6);
        p.g.beginPath();
        p.g.arc(x + Math.sin(i * 2.4) * (1 - t) * 15 * p.s, y, 1.7 * p.s, 0, 7);
        p.g.fillStyle = colours[i % 3];
        p.g.fill();
      }
      p.glow(0.5, 0.5, 2.4, 0.7);
      p.ball(0.5, 0.5, 2.38, 0.06, 'steel');
    }
  },

  /* Big things: one a week, on four plots */
  teapot: {
    tall: 1.7,
    draw(p, c) {
      const at = p.spot(0.5, 0.5, 0.75);
      p.curve(at, [[-0.55, 0.3], [-1, 0.42], [-1, -0.3], [-0.5, -0.25]], PAINT[c][0], 0.11);
      p.curve(at, [[0.5, -0.25], [0.85, -0.1], [0.75, 0.4], [1, 0.5]], PAINT[c][1], 0.17);
      p.blob(at, 0, 0, 0.66, 0.58, c);
      p.blob(at, 0, 0.5, 0.34, 0.12, 'sand');
      p.blob(at, 0, 0.66, 0.09, 0.09, 'gold');
      for (let i = -2; i < 3; i++) p.blob(at, i * 0.24, -0.02 - Math.abs(i) * 0.02, 0.07, 0.09, 'gold');
    }
  },
  coaster: {
    tall: 2.2,
    draw(p) {
      const track = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60,
          a = t * Math.PI * 2;
        track.push([0.5 + Math.cos(a) * 0.44, 0.5 + Math.sin(a) * 0.44, 1.05 + Math.sin(a * 3 + 0.6) * 0.8]);
      }
      track.forEach(([x, y, z], i) => i % 3 || p.line([p.p(x, y, 0), p.p(x, y, z)], PAINT.stone[i % 2], 1));
      p.line(track.map(q => p.p(...q)), PAINT.coral[1], 4);
      p.line(track.map(q => p.p(...q)), '#ffe9c8', 1.2);
      for (let i = 9; i < 15; i += 2) p.blob(p.spot(...track[i]), 0, 0.05, 0.07, 0.06, 'mint');
      p.glow(0.5, 0.5, 0.8, 1, '#ff9c4a');
    }
  },
  whale: {
    tall: 1.3,
    draw(p) {
      const at = p.spot(0.5, 0.5, 0.3);
      p.curve(at, [[-0.95, 0.3], [-0.5, 0.45], [0.1, 0.55], [0.7, 0.2], [0.95, 0.45]], PAINT.bone[0], 0.09);
      for (let i = 0; i < 8; i++) {
        const u = -0.42 + i * 0.13,
          b = Math.sin(((i + 1) / 9) * Math.PI) * 0.62;
        p.curve(at, [[u, 0.45], [u - 0.16, 0.45 - b * 0.5], [u + 0.02, 0.45 - b]], PAINT.bone[i % 2], 0.045);
      }
      p.shape(at, [[-0.45, 0.6], [-1, 0.28], [-0.98, 0.16], [-0.42, 0.24]], PAINT.bone[0]);
      p.curve(at, [[-0.42, 0.16], [-0.7, -0.06], [-1, 0.06]], PAINT.bone[1], 0.06);
      p.blob(at, -0.55, 0.38, 0.07, 0.07, 'dark');
      p.shape(at, [[0.9, 0.42], [0.84, 0.72], [1, 0.52], [1.14, 0.6], [1, 0.38]], PAINT.bone[1]);
    }
  },
  ufo: {
    tall: 1.5,
    draw(p) {
      p.flat(0.05, 0.05, 0.01, 0.9, 0.9, '#4a3526');
      const at = p.spot(0.5, 0.5, 0.5);
      p.glow(0.6, 0.4, 0.3, 1.2, '#8fff9c');
      p.blob(at, 0.02, 0.32, 0.38, 0.4, 'glass', 0.35);
      p.blob(at, 0, 0.06, 0.88, 0.27, 'stone', 0.35);
      p.blob(at, 0.02, 0.13, 0.55, 0.13, 'steel', 0.35);
      for (let i = -3; i < 4; i++) p.blob(at, i * 0.22, -0.02 - i * 0.082, 0.05, 0.05, p.lit ? '#8fff9c' : '#3c5a45');
      p.cone(0.86, 0.7, 0, 0.16, 0.2, 'wood');
      p.cone(0.55, 0.95, 0, 0.12, 0.16, 'wood');
      for (const [u, v, r] of [[0.74, 0.35, 0.1], [0.84, 0.62, 0.15], [0.72, 0.95, 0.2]]) p.blob(at, u, v, r, r, '#8d97ab');
    }
  },
  duck: {
    tall: 1.8,
    draw(p) {
      p.disc(0.5, 0.5, 0.01, 0.48, '#4d9fd0');
      const at = p.spot(0.5, 0.5, 0.55);
      p.shape(at, [[-0.5, 0.05], [-0.92, 0.38], [-0.4, 0.32]], PAINT.gold[1]);
      p.blob(at, -0.05, -0.05, 0.68, 0.42, 'gold');
      p.shape(at, [[0.52, 0.56], [0.95, 0.5], [0.55, 0.4]], PAINT.coral[1]);
      p.blob(at, 0.32, 0.52, 0.34, 0.34, 'gold');
      p.blob(at, 0.43, 0.6, 0.055, 0.07, 'dark');
      p.curve(at, [[-0.4, 0.05], [-0.15, -0.28], [0.2, 0.02]], PAINT.gold[2], 0.05);
    }
  },
  pawn: {
    tall: 2.2,
    draw(p, c) {
      p.tube(0.5, 0.5, 0, 0.42, 0.2, c, 0.38);
      p.tube(0.5, 0.5, 0.2, 0.32, 0.16, c, 0.26);
      p.tube(0.5, 0.5, 0.36, 0.24, 1, c, 0.11);
      p.tube(0.5, 0.5, 1.32, 0.24, 0.09, c);
      p.ball(0.5, 0.5, 1.7, 0.25, c);
    }
  },
  piano: {
    tall: 1.5,
    draw(p) {
      for (const [x, y] of [[0.15, 0.15], [0.85, 0.2], [0.2, 0.85]]) p.line([p.p(x, y, 0), p.p(x, y, 0.42)], PAINT.dark[1], 4 * p.s);
      p.box(0.06, 0.06, 0.42, 0.88, 0.76, 0.26, 'dark');
      p.box(0.06, 0.8, 0.36, 0.88, 0.16, 0.18, 'dark');
      for (let i = 0; i < 14; i++) p.flat(0.08 + i * 0.06, 0.81, 0.545, 0.053, 0.14, '#f6efdc');
      for (const i of [0, 1, 3, 4, 5, 7, 8, 10, 11, 12]) p.flat(0.12 + i * 0.06, 0.81, 0.56, 0.03, 0.085, '#14111d');
      p.fill([p.p(0.06, 0.06, 0.7), p.p(0.94, 0.06, 0.7), p.p(0.94, 0.02, 1.4), p.p(0.06, 0.02, 1.4)], '#3a3450');
      p.line([p.p(0.7, 0.6, 0.68), p.p(0.7, 0.06, 1.2)], PAINT.gold[1], 1.5);
      p.glow(0.5, 0.86, 0.6, 0.6);
    }
  },
  books: {
    tall: 1.9,
    draw(p, c) {
      [c, 'coral', 'mint', otherWall(c), 'gold', otherWall(c, 2)].forEach((paint, i) => {
        const x = 0.06 + p.rand() * 0.14,
          y = 0.06 + p.rand() * 0.14,
          z = i * 0.28;
        p.box(x, y, z, 0.76, 0.68, 0.27, paint);
        p.fill([p.p(x + 0.76, y + 0.03, z + 0.05), p.p(x + 0.76, y + 0.65, z + 0.05), p.p(x + 0.76, y + 0.65, z + 0.22), p.p(x + 0.76, y + 0.03, z + 0.22)], PAINT.bone[1]);
      });
      p.fill([p.p(0.4, 0.5, 1.7), p.p(0.1, 0.5, 1.95), p.p(0.1, 0.9, 1.95), p.p(0.4, 0.9, 1.7)], PAINT.bone[0]);
      p.fill([p.p(0.4, 0.5, 1.7), p.p(0.75, 0.5, 1.9), p.p(0.75, 0.9, 1.9), p.p(0.4, 0.9, 1.7)], PAINT.bone[1]);
    }
  },
  cactus: {
    tall: 2.3,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.34, 0.5, 'coral', 0.42);
      const at = p.spot(0.5, 0.5, 0.5);
      p.curve(at, [[-0.1, 0.5], [-0.62, 0.42], [-0.6, 0.95]], PAINT.leaf[1], 0.2);
      p.curve(at, [[0.1, 0.65], [0.6, 0.62], [0.58, 1.12]], PAINT.leaf[2], 0.2);
      p.curve(at, [[0, 0], [0, 0.6], [0, 1.3]], PAINT.leaf[0], 0.36);
      for (let i = 0; i < 12; i++) p.shape(at, [[(i % 3) * 0.11 - 0.12, 0.2 + i * 0.09], [(i % 3) * 0.11 - 0.09, 0.27 + i * 0.09], [(i % 3) * 0.11 - 0.1, 0.2 + i * 0.09]], '#e3f5d8');
      p.blob(at, 0, 1.5, 0.14, 0.1, 'pink');
    }
  },
  octopus: {
    tall: 1.9,
    draw(p) {
      p.disc(0.5, 0.5, 0.01, 0.48, '#35658f');
      const at = p.spot(0.5, 0.5, 0.35);
      for (const [a, b, d] of [[-0.95, 0.35, 0.05], [-0.7, -0.3, 0.2], [-0.25, -0.5, 0.3], [0.3, -0.5, 0.3], [0.72, -0.3, 0.2], [0.98, 0.42, 0.05]])
        p.curve(at, [[a * 0.3, 0.2], [a * 0.55, -0.28], [a * 0.95, -0.2 + d * 0.2], [a, b]], PAINT.pink[1], 0.15);
      p.blob(at, 0, 0.62, 0.45, 0.58, 'pink');
      for (const u of [-0.16, 0.2]) {
        p.blob(at, u, 0.42, 0.11, 0.13, 'snow');
        p.blob(at, u + 0.03, 0.41, 0.05, 0.07, 'dark');
      }
    }
  },
  snail: {
    tall: 1.5,
    draw(p, c) {
      const at = p.spot(0.5, 0.5, 0.15);
      p.curve(at, [[-0.9, 0.02], [-0.3, 0.1], [0.45, 0], [0.78, 0.2], [0.72, 0.62]], PAINT.sand[0], 0.25);
      p.curve(at, [[0.7, 0.62], [0.68, 0.8], [0.6, 0.95]], PAINT.sand[1], 0.05);
      p.curve(at, [[0.76, 0.62], [0.84, 0.8], [0.92, 0.92]], PAINT.sand[1], 0.05);
      p.blob(at, -0.1, 0.55, 0.55, 0.55, c);
      const curl = [];
      for (let i = 0; i < 34; i++) curl.push([-0.1 + Math.cos(i * 0.42) * (0.44 - i * 0.0125), 0.55 + Math.sin(i * 0.42) * (0.44 - i * 0.0125)]);
      p.curve(at, curl, PAINT.gold[1], 0.06);
      p.blob(at, 0.6, 0.97, 0.05, 0.05, 'dark');
      p.blob(at, 0.92, 0.94, 0.05, 0.05, 'dark');
    }
  },
  mushroom: {
    tall: 1.9,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.24, 1, 'bone', 0.18);
      p.windows((u, k) => p.p(0.42 + u * 0.24, 0.72, 0.1 + k * 0.6), 0.24, 0.6, 1);
      p.disc(0.5, 0.5, 0.95, 0.42, PAINT.bone[2]);
      p.ball(0.5, 0.5, 0.95, 0.48, 'coral', true);
      const at = p.spot(0.5, 0.5, 0.95);
      for (const [u, v, r] of [[-0.35, 0.22, 0.1], [0.05, 0.42, 0.12], [0.38, 0.14, 0.09], [-0.05, 0.05, 0.08], [-0.52, -0.02, 0.05]]) p.blob(at, u, v, r, r * 0.8, 'snow');
    }
  },
  icecream: {
    tall: 2.2,
    draw(p) {
      const at = p.spot(0.5, 0.5, 0);
      p.shape(at, [[0, -0.05], [-0.42, 1], [0.42, 1]], PAINT.wood[0]);
      for (let i = 0; i < 4; i++) {
        p.curve(at, [[-0.36 + i * 0.1, 0.9 - i * 0.24], [0, 0.7 - i * 0.2], [0.4 - i * 0.03, 0.98]], PAINT.wood[1], 0.025);
        p.curve(at, [[0.36 - i * 0.1, 0.9 - i * 0.24], [0, 0.7 - i * 0.2], [-0.4 + i * 0.03, 0.98]], PAINT.wood[1], 0.025);
      }
      p.blob(at, -0.22, 1.12, 0.3, 0.28, 'pink');
      p.blob(at, 0.24, 1.12, 0.3, 0.28, 'mint');
      p.blob(at, 0, 1.4, 0.32, 0.3, 'bone');
      p.curve(at, [[0.12, 1.5], [0.25, 1.75], [0.32, 1.9]], PAINT.wood[1], 0.09);
      p.blob(at, -0.05, 1.72, 0.08, 0.08, 'coral');
    }
  },
  cake: {
    tall: 1.8,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.48, 0.06, 'snow');
      [[0.42, 'pink'], [0.31, 'bone'], [0.2, 'mint']].forEach(([r, c], i) => {
        p.tube(0.5, 0.5, 0.06 + i * 0.38, r, 0.38, c);
        for (let k = 0; k < 7; k++) {
          const a = (k / 6) * Math.PI - Math.PI / 4;
          p.ball(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.4 + i * 0.38, 0.035, 'snow');
        }
      });
      for (const [x, y] of [[0.4, 0.4], [0.6, 0.42], [0.42, 0.6], [0.6, 0.6]]) {
        p.line([p.p(x, y, 1.2), p.p(x, y, 1.45)], '#7cc4ff', 2 * p.s);
        p.glow(x, y, 1.52, 0.22, '#ffb454');
        if (p.lit) p.ball(x, y, 1.52, 0.025, 'gold');
      }
    }
  },
  umbrella: {
    tall: 2,
    draw(p, c) {
      const at = p.spot(0.5, 0.5, 0);
      p.curve(at, [[0, 1.5], [0, 0.6], [0, 0.1], [0.14, 0], [0.24, 0.14]], PAINT.wood[0], 0.07);
      const top = [0, 1.62];
      [c, 'coral', c, 'coral'].forEach((paint, i) => {
        const a = -0.95 + i * 0.475,
          b = a + 0.475,
          v = u => 0.95 - u * u * 0.1;
        p.curve(at, [top, [a * 0.86, 1.6], [a, v(a)], [(a + b) / 2, v((a + b) / 2) + 0.14], [b, v(b)], [b * 0.86, 1.6], top], '', 0, PAINT[paint][i < 2 ? 0 : 1]);
      });
      p.blob(at, 0, 1.66, 0.05, 0.08, 'gold');
      p.box(0.16, 0.58, 0, 0.3, 0.14, 0.12, 'wood');
      p.box(0.6, 0.2, 0, 0.14, 0.3, 0.12, 'wood');
    }
  },
  gramophone: {
    tall: 1.9,
    draw(p, c) {
      p.box(0.14, 0.14, 0, 0.72, 0.72, 0.4, 'wood');
      p.disc(0.5, 0.5, 0.42, 0.3, PAINT.dark[1]);
      p.disc(0.5, 0.5, 0.43, 0.1, PAINT[c][0]);
      const at = p.spot(0.5, 0.5, 0.45);
      p.curve(at, [[0.05, 0.05], [0.5, 0.1], [0.42, 0.55], [0.1, 0.72]], PAINT.gold[2], 0.1);
      p.shape(at, [[0.3, 0.6], [-0.32, 1.42], [-0.66, 0.6], [0.14, 0.5]], PAINT.gold[1]);
      p.blob(at, -0.47, 1, 0.26, 0.47, 'gold', 0.38);
      p.blob(at, -0.49, 1, 0.17, 0.35, 'dark', 0.38);
    }
  },
  phonebox: {
    tall: 2.3,
    draw(p) {
      p.box(0.24, 0.24, 0, 0.52, 0.52, 1.8, 'coral');
      p.glow(0.6, 0.6, 1, 0.8);
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 3; c++) {
          const a = 0.29 + c * 0.15,
            z = 0.25 + r * 0.27,
            col = p.lit ? '#ffe9b8' : '#46536b';
          p.fill([p.p(a, 0.76, z), p.p(a + 0.11, 0.76, z), p.p(a + 0.11, 0.76, z + 0.22), p.p(a, 0.76, z + 0.22)], col);
          p.fill([p.p(0.76, a, z), p.p(0.76, a + 0.11, z), p.p(0.76, a + 0.11, z + 0.22), p.p(0.76, a, z + 0.22)], col);
        }
      p.box(0.2, 0.2, 1.8, 0.6, 0.6, 0.16, 'coral');
      p.ball(0.5, 0.5, 1.96, 0.24, 'coral', true);
    }
  },
  anchor: {
    tall: 2.1,
    draw(p) {
      const at = p.spot(0.5, 0.5, 0.15);
      p.curve(at, [[-0.75, 0.55], [-0.6, 0], [0, -0.05], [0.6, 0], [0.75, 0.55]], PAINT.stone[1], 0.16);
      p.shape(at, [[-0.95, 0.42], [-0.78, 0.82], [-0.55, 0.48]], PAINT.stone[0]);
      p.shape(at, [[0.95, 0.42], [0.78, 0.82], [0.55, 0.48]], PAINT.stone[1]);
      p.curve(at, [[0, 0], [0, 0.8], [0, 1.35]], PAINT.stone[0], 0.16);
      p.curve(at, [[-0.42, 1.12], [0, 1.12], [0.42, 1.12]], PAINT.stone[1], 0.12);
      p.hoop(0.5, 0.5, 1.88, 0.17, PAINT.stone[0], 5);
      p.curve(at, [[0.14, 1.5], [0.6, 1.3], [0.4, 0.7], [0.9, 0.2]], PAINT.wood[0], 0.05);
    }
  },
  crown: {
    tall: 1.4,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.46, 0.22, 'purple');
      p.tube(0.5, 0.5, 0.22, 0.4, 0.4, 'gold', 0.42);
      p.disc(0.5, 0.5, 0.62, 0.38, PAINT.purple[1]);
      const at = p.spot(0.5, 0.5, 0.5);
      p.shape(at, [[-0.6, 0], [-0.68, 0.62], [-0.36, 0.2], [0, 0.74], [0.36, 0.2], [0.68, 0.62], [0.6, 0], [0.3, -0.16], [0, -0.2], [-0.3, -0.16]], PAINT.gold[1]);
      for (const [u, v] of [[-0.68, 0.66], [0, 0.78], [0.68, 0.66]]) p.blob(at, u, v, 0.07, 0.07, 'coral');
      p.blob(at, 0, 0.12, 0.1, 0.12, 'mint');
      p.blob(at, -0.34, 0.02, 0.07, 0.08, 'coral');
      p.blob(at, 0.34, 0.02, 0.07, 0.08, 'coral');
    }
  },
  dice: {
    tall: 1.9,
    draw(p) {
      const die = (x, y, z, w, a, b, c) => {
        p.box(x, y, z, w, w, w * 1.14, 'bone');
        const spots = { 1: [[0.5, 0.5]], 2: [[0.25, 0.25], [0.75, 0.75]], 3: [[0.22, 0.22], [0.5, 0.5], [0.78, 0.78]], 5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]], 6: [[0.25, 0.2], [0.25, 0.5], [0.25, 0.8], [0.75, 0.2], [0.75, 0.5], [0.75, 0.8]] },
          e = 0.075;
        const dot = f => p.fill(Array.from({ length: 10 }, (_, i) => f(Math.cos(i * 0.628) * e, Math.sin(i * 0.628) * e)), '#c0392b');
        spots[a].forEach(([u, v]) => dot((i, j) => p.p(x + (u + i) * w, y + (v + j) * w, z + w * 1.14)));
        spots[b].forEach(([u, v]) => dot((i, j) => p.p(x + (u + i) * w, y + w, z + (v + j) * w * 1.14)));
        spots[c].forEach(([u, v]) => dot((i, j) => p.p(x + w, y + (u + i) * w, z + (v + j) * w * 1.14)));
      };
      die(0.06, 0.06, 0, 0.8, 1, 2, 3);
      die(0.26, 0.2, 0.92, 0.5, 6, 5, 3);
    }
  },
  cube: {
    tall: 1.5,
    draw(p) {
      p.box(0.08, 0.08, 0.1, 0.84, 0.84, 1.1, 'dark');
      const col = ['#e0654c', '#ffd77a', '#4d9fd0', '#5fc27a', '#f3f3f3', '#ff9c4a'];
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const u = 0.1 + a * 0.275,
            v = 0.1 + b * 0.275,
            z = 0.13 + b * 0.36,
            pick = () => col[Math.floor(p.rand() * 6)];
          p.flat(u, v, 1.205, 0.25, 0.25, pick());
          p.fill([p.p(u, 0.92, z), p.p(u + 0.25, 0.92, z), p.p(u + 0.25, 0.92, z + 0.32), p.p(u, 0.92, z + 0.32)], cityMix(pick(), '#101828', 0.18));
          p.fill([p.p(0.92, u, z), p.p(0.92, u + 0.25, z), p.p(0.92, u + 0.25, z + 0.32), p.p(0.92, u, z + 0.32)], cityMix(pick(), '#101828', 0.38));
        }
    }
  },
  trophy: {
    tall: 2,
    draw(p) {
      p.box(0.2, 0.2, 0, 0.6, 0.6, 0.35, 'dark');
      const at = p.spot(0.5, 0.5, 0.35);
      p.curve(at, [[-0.4, 1.2], [-0.95, 1.2], [-0.8, 0.6], [-0.2, 0.62]], PAINT.gold[2], 0.08);
      p.curve(at, [[0.4, 1.2], [0.95, 1.2], [0.8, 0.6], [0.2, 0.62]], PAINT.gold[2], 0.08);
      p.tube(0.5, 0.5, 0.35, 0.24, 0.1, 'gold');
      p.tube(0.5, 0.5, 0.45, 0.06, 0.4, 'gold');
      p.tube(0.5, 0.5, 0.82, 0.1, 0.35, 'gold', 0.32);
      p.tube(0.5, 0.5, 1.17, 0.32, 0.55, 'gold', 0.36);
      p.disc(0.5, 0.5, 1.72, 0.31, PAINT.gold[2]);
      p.glow(0.5, 0.5, 1.5, 0.8);
    }
  },
  boot: {
    tall: 1.9,
    draw(p) {
      const at = p.spot(0.5, 0.5, 0.1);
      p.curve(at, [[-0.5, 1.5], [-0.42, 0.6], [-0.6, 0], [0.1, -0.02], [0.95, -0.02], [0.92, 0.42], [0.3, 0.5], [0.2, 0.9], [0.24, 1.5]], '', 0, PAINT.wood[1]);
      p.curve(at, [[-0.58, 0], [0.2, -0.05], [0.95, 0]], PAINT.dark[1], 0.12);
      p.blob(at, -0.13, 1.45, 0.37, 0.12, 'bone');
      for (let i = 0; i < 4; i++) p.curve(at, [[-0.02, 0.6 + i * 0.19], [0.1, 0.66 + i * 0.19], [0.2, 0.62 + i * 0.19]], PAINT.gold[0], 0.045);
      for (const [u, v] of [[-0.3, 0.3], [-0.28, 0.75], [0.45, 0.2]]) p.shape(at, [[u - 0.07, v], [u + 0.07, v], [u + 0.07, v + 0.17], [u - 0.07, v + 0.17]], p.lit ? '#ffd77a' : '#33261c');
    }
  },
  hat: {
    tall: 1.6,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.48, 0.07, 'dark');
      p.tube(0.5, 0.5, 0.07, 0.29, 0.2, 'coral', 0.295);
      p.tube(0.5, 0.5, 0.27, 0.295, 0.8, 'dark', 0.33);
      p.disc(0.5, 0.5, 1.07, 0.29, '#0d0b14');
      const at = p.spot(0.5, 0.5, 1.07);
      for (const u of [-0.13, 0.1]) {
        p.blob(at, u, 0.36, 0.075, 0.24, 'snow', u);
        p.blob(at, u, 0.36, 0.035, 0.17, 'pink', u);
      }
      p.blob(at, 0, 0.06, 0.2, 0.17, 'snow');
      for (const u of [-0.07, 0.08]) p.blob(at, u, 0.1, 0.03, 0.035, 'dark');
    }
  },
  volcano: {
    tall: 2,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.49, 1.2, 'brick', 0.15);
      p.disc(0.5, 0.5, 1.2, 0.13, p.lit ? '#ff9c4a' : '#3a2418');
      const at = p.spot(0.5, 0.5, 1.2),
        lava = p.lit ? '#ff7a3a' : '#4a2f26';
      p.curve(at, [[-0.08, 0], [-0.18, -0.4], [-0.1, -0.7], [-0.3, -1]], lava, 0.09);
      p.curve(at, [[0.1, 0], [0.12, -0.35], [0.3, -0.75]], lava, 0.07);
      p.glow(0.5, 0.5, 1.3, 0.9, '#ff7a3a');
      for (const [u, v, r] of [[0.05, 0.28, 0.14], [-0.1, 0.5, 0.19], [0.12, 0.72, 0.24]]) p.blob(at, u, v, r, r * 0.8, 'stone');
    }
  },
  egg: {
    tall: 1.8,
    draw(p, c) {
      p.tube(0.5, 0.5, 0, 0.44, 0.22, 'wood', 0.48);
      const at = p.spot(0.5, 0.5, 0.8);
      p.blob(at, 0, 0.05, 0.52, 0.7, 'bone');
      for (let i = 0; i < 9; i++) p.blob(at, Math.sin(i * 2.4) * 0.36, Math.cos(i * 1.7) * 0.42, 0.05, 0.06, c);
      p.curve(at, [[-0.36, 0.3], [-0.2, 0.16], [-0.1, 0.34], [0.05, 0.14], [0.2, 0.36], [0.4, 0.24]], '#3a2418', 0.05);
      if (p.lit) p.glow(0.5, 0.5, 1.05, 0.5, '#8fff9c');
    }
  },
  robot: {
    tall: 2.4,
    draw(p, c) {
      p.box(0.14, 0.4, 0, 0.22, 0.3, 0.5, 'stone');
      p.box(0.62, 0.4, 0, 0.22, 0.3, 0.5, 'stone');
      p.box(-0.02, 0.42, 0.7, 0.14, 0.2, 0.62, 'stone');
      p.box(0.12, 0.3, 0.5, 0.74, 0.44, 0.85, c);
      p.box(0.87, 0.42, 0.7, 0.14, 0.2, 0.62, 'stone');
      p.box(0.27, 0.34, 1.4, 0.46, 0.38, 0.5, 'stone');
      const face = (u, z, w, ht, col) => p.fill([p.p(u, 0.725, z), p.p(u + w, 0.725, z), p.p(u + w, 0.725, z + ht), p.p(u, 0.725, z + ht)], col);
      face(0.33, 1.63, 0.12, 0.14, p.lit ? '#7cf0ff' : '#2a3348');
      face(0.55, 1.63, 0.12, 0.14, p.lit ? '#7cf0ff' : '#2a3348');
      face(0.36, 1.49, 0.28, 0.05, '#2a3348');
      p.fill([p.p(0.3, 0.745, 0.72), p.p(0.7, 0.745, 0.72), p.p(0.7, 0.745, 1.15), p.p(0.3, 0.745, 1.15)], '#2a3348');
      ['#ff7a6b', '#ffd77a', '#8fe0b0'].forEach((col, i) => p.fill([p.p(0.35 + i * 0.12, 0.747, 0.9), p.p(0.42 + i * 0.12, 0.747, 0.9), p.p(0.42 + i * 0.12, 0.747, 1), p.p(0.35 + i * 0.12, 0.747, 1)], col));
      p.line([p.p(0.5, 0.5, 1.9), p.p(0.5, 0.5, 2.2)], '#d8e2f0', 1.6 * p.s);
      p.ball(0.5, 0.5, 2.24, 0.05, 'coral');
    }
  },
  maze: {
    tall: 0.6,
    draw(p) {
      p.flat(0.02, 0.02, 0.01, 0.96, 0.96, PAINT.sand[1]);
      const walls = [];
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++) {
          if (i === 0 || j === 0 || i === 5 || j === 5 ? !(i === 5 && j === 3) && !(i === 0 && j === 2) : p.rand() < 0.45) walls.push([i, j]);
        }
      walls.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([i, j]) => p.box(0.03 + i * 0.157, 0.03 + j * 0.157, 0, 0.157, 0.157, 0.3, p.snowy ? 'snow' : 'leaf'));
      p.glow(0.5, 0.5, 0.4, 0.5);
    }
  },
  submarine: {
    tall: 1.5,
    draw(p) {
      p.disc(0.5, 0.5, 0.01, 0.48, '#35658f');
      const at = p.spot(0.5, 0.5, 0.5);
      p.curve(at, [[0.05, 0.6], [0.05, 1], [0.05, 1.05], [0.25, 1.05]], PAINT.gold[2], 0.07);
      p.shape(at, [[-0.2, 0.3], [-0.14, 0.64], [0.24, 0.64], [0.3, 0.3]], PAINT.gold[2]);
      p.shape(at, [[-0.7, 0], [-1, 0.32], [-0.94, 0], [-1, -0.32]], PAINT.coral[1]);
      p.blob(at, 0, 0, 0.85, 0.38, 'gold');
      for (const u of [-0.4, 0, 0.4]) {
        p.blob(at, u, 0.03, 0.13, 0.13, 'stone');
        p.blob(at, u, 0.03, 0.09, 0.09, p.lit ? '#bff0ff' : '#2a3348');
      }
    }
  },
  hand: {
    tall: 1.9,
    draw(p) {
      p.cone(0.5, 0.5, 0, 0.46, 0.35, 'wood');
      const at = p.spot(0.5, 0.5, 0.2);
      for (const [u, v, w] of [[-0.42, 1.18, 0.16], [-0.16, 1.42, 0.17], [0.12, 1.46, 0.17], [0.38, 1.28, 0.15]]) p.curve(at, [[u * 0.7, 0.6], [u * 0.85, 0.9], [u, v]], PAINT.stone[0], w);
      p.curve(at, [[0.2, 0.35], [0.62, 0.45], [0.78, 0.86]], PAINT.stone[1], 0.18);
      p.curve(at, [[-0.42, 0.75], [-0.4, 0.2], [-0.24, 0], [0.24, 0], [0.42, 0.3], [0.38, 0.8]], '', 0, PAINT.stone[0]);
      p.curve(at, [[-0.25, 0.55], [0, 0.35], [0.24, 0.5]], PAINT.stone[2], 0.035);
      p.glow(0.5, 0.5, 1.7, 0.7);
    }
  },
  bulb: {
    tall: 2.1,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.2, 0.12, 'dark');
      for (let i = 0; i < 3; i++) p.tube(0.5, 0.5, 0.12 + i * 0.13, 0.2, 0.1, 'stone', 0.22);
      p.glow(0.5, 0.5, 1.2, 1.7);
      const at = p.spot(0.5, 0.5, 1.2);
      p.shape(at, [[-0.24, -0.62], [0.24, -0.62], [0.5, 0], [-0.5, 0]], p.lit ? '#fff0b8' : '#8a97ad');
      p.blob(at, 0, 0.12, 0.55, 0.55, p.lit ? '#fff0b8' : 'glass');
      p.curve(at, [[-0.14, -0.55], [-0.18, 0.1], [-0.06, -0.06], [0, 0.16], [0.06, -0.06], [0.18, 0.1], [0.14, -0.55]], PAINT.coral[1], 0.04);
    }
  },
  hourglass: {
    tall: 2.2,
    draw(p) {
      p.box(0.14, 0.14, 0, 0.72, 0.72, 0.14, 'wood');
      p.line([p.p(0.2, 0.2, 0.14), p.p(0.2, 0.2, 1.8)], PAINT.wood[1], 3 * p.s);
      p.cone(0.5, 0.5, 0.14, 0.27, 0.45, 'gold');
      p.tube(0.5, 0.5, 0.14, 0.32, 0.84, 'glass', 0.04);
      p.tube(0.5, 0.5, 0.98, 0.04, 0.4, 'gold', 0.17);
      p.tube(0.5, 0.5, 0.98, 0.04, 0.82, 'glass', 0.32);
      p.line([p.p(0.5, 0.5, 0.5), p.p(0.5, 0.5, 1)], PAINT.gold[0], 1.5);
      for (const [x, y] of [[0.2, 0.8], [0.8, 0.2], [0.8, 0.8]]) p.line([p.p(x, y, 0.14), p.p(x, y, 1.8)], PAINT.wood[0], 3 * p.s);
      p.box(0.14, 0.14, 1.8, 0.72, 0.72, 0.14, 'wood');
    }
  },
  kettlebell: {
    tall: 1.7,
    draw(p, c) {
      const at = p.spot(0.5, 0.5, 0.65);
      p.curve(at, [[-0.34, 0.3], [-0.5, 0.95], [0, 1.02], [0.5, 0.95], [0.34, 0.3]], PAINT.stone[1], 0.17);
      p.blob(at, 0, 0, 0.62, 0.58, 'dark');
      p.blob(at, 0, 0, 0.34, 0.32, c);
      p.curve(at, [[-0.15, 0.12], [0, 0.12], [0.12, 0.12], [-0.05, -0.16]], '#f6efdc', 0.06);
    }
  },
  burger: {
    tall: 1.4,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.42, 0.22, 'wood', 0.45);
      p.tube(0.5, 0.5, 0.22, 0.46, 0.08, 'leaf', 0.48);
      p.tube(0.5, 0.5, 0.3, 0.45, 0.18, 'brick');
      p.box(0.2, 0.2, 0.48, 0.62, 0.62, 0.05, 'gold');
      p.tube(0.5, 0.5, 0.53, 0.43, 0.08, 'coral');
      p.ball(0.5, 0.5, 0.62, 0.45, 'wood', true);
      const at = p.spot(0.5, 0.5, 0.62);
      for (let i = 0; i < 14; i++) p.blob(at, Math.sin(i * 2.4) * 0.42 * Math.sqrt(i / 14), 0.27 + Math.cos(i * 2.4) * 0.22, 0.035, 0.022, 'bone');
    }
  },
  doughnut: {
    tall: 1.8,
    draw(p) {
      p.box(0.3, 0.3, 0, 0.4, 0.4, 0.16, 'stone');
      p.hoop(0.5, 0.5, 0.95, 0.5, PAINT.wood[0], 26);
      p.hoop(0.5, 0.5, 0.97, 0.5, PAINT.pink[0], 18);
      const at = p.spot(0.5, 0.5, 0.96),
        col = ['#7cc4ff', '#ffd77a', '#8fe0b0', '#fff'];
      for (let i = 0; i < 26; i++) {
        const a = i * 0.9,
          r = 0.43 + (i % 4) * 0.05;
        p.curve(at, [[Math.cos(a) * r * 0.86, Math.sin(a) * r], [Math.cos(a) * r * 0.86 + 0.02, Math.sin(a) * r], [Math.cos(a + 1) * 0.05 + Math.cos(a) * r * 0.86, Math.sin(a + 1) * 0.05 + Math.sin(a) * r]], col[i % 4], 0.03);
      }
    }
  },
  pencil: {
    tall: 2.6,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.17, 0.25, 'pink');
      p.tube(0.5, 0.5, 0.25, 0.18, 0.16, 'stone');
      p.tube(0.5, 0.5, 0.41, 0.17, 1.4, 'gold');
      p.cone(0.5, 0.5, 1.81, 0.17, 0.66, 'bone');
      p.cone(0.5, 0.5, 2.25, 0.058, 0.23, 'dark');
      p.curve(p.spot(0.5, 0.5, 0), [[-0.9, -0.1], [-0.6, 0.15], [-0.4, -0.25], [-0.1, -0.05], [0.2, -0.35], [0.5, -0.1], [0.8, -0.15]], PAINT.dark[2], 0.04);
    }
  },
  chair: {
    tall: 2.1,
    draw(p, c) {
      for (const [x, y] of [[0.16, 0.16], [0.82, 0.16], [0.16, 0.82]]) p.box(x - 0.04, y - 0.04, 0, 0.08, 0.08, 0.8, 'wood');
      p.box(0.12, 0.12, 0.92, 0.08, 0.74, 0.95, 'wood');
      p.box(0.12, 0.12, 0.8, 0.76, 0.76, 0.12, c);
      p.box(0.78, 0.78, 0, 0.08, 0.08, 0.8, 'wood');
      p.box(0.34, 0.4, 0.92, 0.24, 0.24, 0.2, 'brick', 1);
      p.pyramid(0.31, 0.37, 1.12, 0.3, 0.3, 0.2, 'coral');
    }
  },
  bath: {
    tall: 1.3,
    draw(p) {
      const at = p.spot(0.5, 0.5, 0.25);
      for (const u of [-0.5, 0.5]) p.blob(at, u, -0.06, 0.1, 0.12, 'gold');
      p.curve(at, [[-0.92, 0.6], [-0.85, 0], [-0.3, -0.12], [0.3, -0.12], [0.85, 0], [0.92, 0.6]], '', 0, PAINT.snow[1]);
      p.blob(at, 0, 0.55, 0.92, 0.24, 'snow');
      p.blob(at, 0, 0.54, 0.8, 0.17, '#6fc3ea');
      for (let i = 0; i < 9; i++) p.blob(at, -0.6 + i * 0.12, 0.58 + (i % 3) * 0.07, 0.13, 0.11, 'snow');
      p.curve(at, [[0.8, 0.5], [0.85, 1], [0.62, 1.02], [0.6, 0.85]], PAINT.gold[1], 0.07);
    }
  },
  horse: {
    tall: 2,
    draw(p) {
      p.box(0.1, 0.2, 0, 0.8, 0.6, 0.3, 'stone');
      const at = p.spot(0.5, 0.5, 0.3),
        c = PAINT.wood;
      for (const [a, b] of [[-0.45, -0.52], [-0.32, -0.28], [0.3, 0.36]]) p.curve(at, [[a, 0.6], [a - 0.04, 0.3], [b, 0]], c[1], 0.11);
      p.curve(at, [[0.36, 0.62], [0.62, 0.52], [0.6, 0.24]], c[0], 0.11);
      p.curve(at, [[-0.5, 0.78], [-0.82, 0.8], [-0.78, 0.3]], PAINT.dark[1], 0.1);
      p.blob(at, -0.06, 0.72, 0.52, 0.25, 'wood');
      p.curve(at, [[0.28, 0.78], [0.45, 1.05], [0.52, 1.35]], c[0], 0.27);
      p.curve(at, [[0.12, 0.98], [0.28, 1.2], [0.42, 1.5]], PAINT.dark[1], 0.1);
      p.curve(at, [[0.48, 1.4], [0.65, 1.32], [0.85, 1.16]], c[0], 0.19);
      p.shape(at, [[0.42, 1.45], [0.46, 1.66], [0.54, 1.48]], c[1]);
      p.blob(at, 0.6, 1.4, 0.03, 0.035, 'dark');
    }
  },
  snowman: {
    tall: 2.1,
    draw(p) {
      const at = p.spot(0.5, 0.5, 0.4);
      p.curve(at, [[-0.3, 0.75], [-0.6, 0.85], [-0.92, 1.12]], PAINT.wood[1], 0.05);
      p.curve(at, [[0.3, 0.75], [0.6, 0.8], [0.9, 1.1]], PAINT.wood[1], 0.05);
      p.blob(at, 0, 0.1, 0.56, 0.5, 'snow');
      p.blob(at, 0, 0.68, 0.4, 0.37, 'snow');
      p.blob(at, 0, 1.16, 0.28, 0.27, 'snow');
      p.curve(at, [[-0.28, 0.95], [0, 0.86], [0.28, 0.95]], PAINT.coral[1], 0.12);
      p.shape(at, [[0, 1.2], [0.36, 1.1], [0, 1.1]], '#ff9c4a');
      for (const u of [-0.1, 0.1]) p.blob(at, u, 1.24, 0.035, 0.04, 'dark');
      for (const v of [0.55, 0.72]) p.blob(at, 0.02, v, 0.035, 0.035, 'dark');
      p.shape(at, [[-0.34, 1.36], [0.34, 1.36], [0.34, 1.42], [0.2, 1.42], [0.2, 1.72], [-0.2, 1.72], [-0.2, 1.42], [-0.34, 1.42]], PAINT.dark[1]);
    }
  },
  stack: {
    tall: 3.6,
    draw(p, c) {
      p.box(0.04, 0.04, 0, 0.92, 0.92, 0.9, c, 0.6);
      p.box(0.16, 0.16, 0.9, 0.68, 0.68, 0.9, c, 0.6);
      p.box(0.27, 0.27, 1.8, 0.46, 0.46, 0.9, c, 0.6);
      p.pyramid(0.3, 0.3, 2.7, 0.4, 0.4, 0.9, 'coral');
    }
  },
  twist: {
    tall: 3.7,
    draw(p, c) {
      for (let i = 0; i < 11; i++) {
        const a = i * 0.55;
        p.box(0.2 + Math.cos(a) * 0.13, 0.2 + Math.sin(a) * 0.13, i * 0.3, 0.6, 0.6, 0.3, i % 2 ? otherWall(c) : c, 0.6);
      }
      p.ball(0.5 + Math.cos(5.5) * 0.13, 0.5 + Math.sin(5.5) * 0.13, 3.3, 0.24, 'mint', true);
    }
  },
  needle: {
    tall: 4.4,
    draw(p, c) {
      p.box(0.15, 0.15, 0, 0.7, 0.7, 0.35, c, 0.9);
      p.tube(0.5, 0.5, 0.35, 0.2, 3, 'snow', 0.07);
      for (const [z, r] of [[1.5, 0.3], [2.3, 0.36], [3, 0.24]]) {
        p.tube(0.5, 0.5, z, r * 0.7, 0.1, c, r);
        p.tube(0.5, 0.5, z + 0.1, r, 0.12, 'glass');
        p.glow(0.5, 0.5, z + 0.1, r * 1.6);
      }
      p.cone(0.5, 0.5, 3.35, 0.06, 1, 'coral');
    }
  },
  clock: {
    tall: 3.7,
    draw(p, c) {
      p.box(0.06, 0.06, 0, 0.88, 0.88, 0.5, 'sand', 0.6);
      p.box(0.24, 0.24, 0.5, 0.52, 0.52, 2.2, c, 0.35);
      p.box(0.18, 0.18, 2.1, 0.64, 0.64, 0.75, 'sand');
      p.glow(0.5, 0.5, 2.1, 1);
      cityClock(p, 0.5, 0.82, 2.48, 0.25);
      cityClock(p, 0.82, 0.5, 2.48, 0.25);
      p.pyramid(0.18, 0.18, 2.85, 0.64, 0.64, 0.85, 'coral');
    }
  },
  lighthouse: {
    tall: 3.2,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.44, 0.22, 'stone', 0.38);
      for (let i = 0; i < 6; i++) p.tube(0.5, 0.5, 0.22 + i * 0.36, 0.25 - i * 0.016, 0.36, i % 2 ? 'snow' : 'coral', 0.234 - i * 0.016);
      p.tube(0.5, 0.5, 2.38, 0.23, 0.07, 'dark');
      p.tube(0.5, 0.5, 2.45, 0.13, 0.3, 'steel');
      if (p.lit && p.light < 0.6) {
        const [x, y] = p.p(0.5, 0.5, 2.6),
          far = 90 * p.s;
        for (const k of [-1, 1]) {
          const beam = p.g.createLinearGradient(x, y, x + k * far, y);
          beam.addColorStop(0, '#ffe9a8aa');
          beam.addColorStop(1, '#ffe9a800');
          p.g.beginPath();
          p.g.moveTo(x, y);
          p.g.lineTo(x + k * far, y - far * 0.26);
          p.g.lineTo(x + k * far, y + far * 0.08);
          p.g.fillStyle = beam;
          p.g.fill();
        }
      }
      p.glow(0.5, 0.5, 2.6, 0.9);
      p.cone(0.5, 0.5, 2.75, 0.18, 0.36, 'coral');
    }
  },
  castle: {
    tall: 2.5,
    draw(p, c) {
      const turret = (x, y, ht) => {
        p.tube(x, y, 0, 0.13, ht, 'stone');
        p.cone(x, y, ht, 0.17, 0.5, 'coral');
      };
      turret(0.14, 0.14, 1.4);
      p.box(0.14, 0.14, 0, 0.72, 0.72, 0.7, 'stone');
      p.box(0.32, 0.32, 0.7, 0.36, 0.36, 1, c, 0.6);
      p.pyramid(0.28, 0.28, 1.7, 0.44, 0.44, 0.7, 'purple');
      turret(0.86, 0.14, 1.1);
      turret(0.14, 0.86, 1.1);
      for (let i = 0; i < 4; i++) {
        p.box(0.25 + i * 0.14, 0.8, 0.7, 0.07, 0.06, 0.1, 'stone');
        p.box(0.8, 0.25 + i * 0.14, 0.7, 0.06, 0.07, 0.1, 'stone');
      }
      p.fill([p.p(0.4, 0.86, 0), p.p(0.6, 0.86, 0), p.p(0.6, 0.86, 0.34), p.p(0.5, 0.86, 0.46), p.p(0.4, 0.86, 0.34)], '#3a2418');
      turret(0.86, 0.86, 1.2);
    }
  },
  pyramid: {
    tall: 1.9,
    draw(p) {
      p.glow(0.5, 0.5, 0.5, 1.3);
      p.pyramid(0.02, 0.02, 0, 0.96, 0.96, 1.8, 'sand');
      const tip = p.p(0.5, 0.5, 1.8);
      for (let i = 1; i < 7; i++) {
        const k = i / 7,
          e = 0.02 + 0.48 * k,
          E = 0.98 - 0.48 * k;
        p.line([p.p(e, E, 1.8 * k), p.p(E, E, 1.8 * k), p.p(E, e, 1.8 * k)], '#7a6448', 0.8);
      }
      p.g.beginPath();
      p.g.arc(tip[0], tip[1] + 26 * p.s, 3.4 * p.s, 0, 7);
      p.g.fillStyle = p.lit ? '#7cf0ff' : '#5a4a38';
      p.g.fill();
    }
  },
  wheel: {
    tall: 3,
    draw(p) {
      p.box(0.1, 0.3, 0, 0.8, 0.4, 0.14, 'stone');
      const hub = p.p(0.5, 0.5, 1.65);
      p.line([p.p(0.2, 0.65, 0.14), hub, p.p(0.8, 0.35, 0.14)], PAINT.stone[0], 3 * p.s);
      const [cx, cy, a, b] = p.hoop(0.5, 0.5, 1.65, 1, '#d8e2f0', 2);
      p.hoop(0.5, 0.5, 1.65, 0.8, '#8ba0b6', 1);
      const colours = ['#f0805f', '#7fd8c9', '#ffd77a', '#c3a2ff'];
      for (let i = 0; i < 12; i++) {
        const t = (i / 12) * Math.PI * 2,
          x = cx + Math.cos(t) * a,
          y = cy + Math.sin(t) * b;
        p.line([[cx, cy], [x, y]], '#8ba0b6', 0.8);
        p.g.beginPath();
        p.g.arc(x, y + 2, 3.4 * p.s, 0, 7);
        p.g.fillStyle = p.lit ? colours[i % 4] : '#59647a';
        p.g.fill();
      }
      p.glow(0.5, 0.5, 1.65, 1.4, '#c3a2ff');
    }
  },
  gate: {
    tall: 3,
    draw(p, c) {
      p.box(0.06, 0.66, 0, 0.3, 0.3, 2.4, c, 0.5);
      p.glow(0.5, 0.5, 1, 1.4);
      p.box(0.66, 0.06, 0, 0.3, 0.3, 2.4, c, 0.5);
      const a = p.p(0.06, 0.96, 2.4),
        b = p.p(0.96, 0.06, 2.4),
        up = 0.5 * p.s * LIFT;
      p.fill([a, b, [b[0], b[1] - up], [a[0], a[1] - up]], PAINT.sand[1]);
      p.fill([[a[0], a[1] - up], [b[0], b[1] - up], [0, 0].map((_, i) => (a[i] + b[i]) / 2 - (i ? up * 1.7 : 0))], PAINT.coral[1]);
    }
  },
  cathedral: {
    tall: 3,
    draw(p, c) {
      p.box(0.04, 0.26, 0, 0.7, 0.48, 0.9, c, 0.7);
      p.gable(0, 0.22, 0.9, 0.76, 0.56, 0.5, 'coral', c);
      for (const y of [0.1, 0.62]) {
        p.box(0.7, y, 0, 0.27, 0.27, 1.8, 'sand', 0.4);
        p.pyramid(0.68, y - 0.02, 1.8, 0.31, 0.31, 1.1, 'navy');
      }
      p.box(0.7, 0.36, 0, 0.25, 0.27, 1.1, 'sand');
      const [x, y] = p.p(0.95, 0.5, 0.72);
      ['#ff7a6b', '#ffd77a', '#7cc4ff', '#8fe0b0', '#c3a2ff'].forEach((col, i) => {
        p.g.beginPath();
        p.g.moveTo(x, y);
        p.g.ellipse(x, y, 5 * p.s, 7 * p.s, 0, (i * Math.PI * 2) / 5, ((i + 1) * Math.PI * 2) / 5);
        p.g.fillStyle = p.lit ? col : '#59647a';
        p.g.fill();
      });
    }
  },
  observatory: {
    tall: 2.1,
    draw(p, c) {
      p.tube(0.5, 0.5, 0, 0.46, 0.4, 'stone');
      p.tube(0.5, 0.5, 0.4, 0.34, 0.7, c);
      p.ball(0.5, 0.5, 1.1, 0.36, 'mint', true);
      p.line([p.p(0.5, 0.5, 1.3), p.p(0.95, 0.2, 2)], '#e3edf7', 6 * p.s);
      p.line([p.p(0.86, 0.26, 1.86), p.p(0.95, 0.2, 2)], '#4a6596', 7 * p.s);
      p.glow(0.6, 0.5, 1.4, 0.7);
    }
  },
  rocket: {
    tall: 3.6,
    draw(p) {
      p.box(0.06, 0.06, 0, 0.88, 0.88, 0.16, 'stone');
      p.box(0.1, 0.1, 0.16, 0.14, 0.14, 2.7, 'steel');
      for (let i = 0; i < 6; i++) p.line([p.p(0.24, 0.24, 0.5 + i * 0.4), p.p(0.5, 0.5, 0.5 + i * 0.4)], PAINT.steel[0], 1.2);
      p.fill([p.p(0.2, 0.86, 0.2), p.p(0.42, 0.6, 1.2), p.p(0.42, 0.6, 0.4)], PAINT.coral[1]);
      p.fill([p.p(0.86, 0.2, 0.2), p.p(0.6, 0.42, 1.2), p.p(0.6, 0.42, 0.4)], PAINT.coral[2]);
      p.tube(0.5, 0.5, 0.3, 0.17, 2.2, 'snow');
      p.cone(0.5, 0.5, 2.5, 0.17, 0.9, 'coral');
      p.hoop(0.5, 0.62, 2.05, 0.11, '#4a6596', 1.5, '#7cc4ff');
      p.glow(0.5, 0.5, 0.2, 0.7, '#ff9c4a');
    }
  },
  twins: {
    tall: 3.7,
    draw(p, c) {
      p.box(0.06, 0.6, 0, 0.34, 0.34, 3, c, 0.55);
      p.pyramid(0.06, 0.6, 3, 0.34, 0.34, 0.6, 'coral');
      p.box(0.4, 0.44, 1.7, 0.24, 0.12, 0.2, 'glass');
      p.line([p.p(0.4, 0.62, 2.3), p.p(0.62, 0.4, 2.3)], PAINT.sand[0], 4 * p.s);
      p.box(0.6, 0.06, 0, 0.34, 0.34, 2.7, otherWall(c), 0.55);
      p.ball(0.77, 0.23, 2.7, 0.16, 'mint', true);
    }
  },
  hollow: {
    tall: 3.2,
    draw(p, c) {
      p.box(0.12, 0.12, 0, 0.76, 0.76, 1, c, 0.6);
      for (const [x, y] of [[0.12, 0.12], [0.68, 0.12], [0.12, 0.68]]) p.box(x, y, 1, 0.2, 0.2, 1, c);
      p.glow(0.5, 0.5, 1.4, 1.1);
      p.ball(0.5, 0.5, 1.45, 0.17, 'steel');
      p.box(0.68, 0.68, 1, 0.2, 0.2, 1, c);
      p.box(0.12, 0.12, 2, 0.76, 0.76, 0.8, c, 0.6);
      cityRoof(p, 2, 0.12, 0.12, 2.8, 0.76);
    }
  },
  flared: {
    tall: 3.2,
    draw(p, c) {
      for (let i = 0; i < 6; i++) {
        const w = 0.3 + i * 0.13,
          e = (1 - w) / 2;
        p.box(e, e, i * 0.46, w, w, 0.46, i % 2 ? otherWall(c, 2) : c, 0.65);
      }
      cityRoof(p, 2, 0.03, 0.03, 2.76, 0.94);
    }
  },
  penrose: {
    tall: 3.1,
    draw(p) {
      p.box(0.2, 0.2, 0, 0.6, 0.6, 0.25, 'stone');
      // The impossible triangle: three equal arms, each in front of the next
      const n = 1.6,
        size = 11.5 * p.s,
        [cx, cy] = p.p(0.5, 0.5, 1.35),
        arm = [[0, 0], [n + 1, 0], [-2, n + 3], [-1, n + 3], [n + 3, -1], [0, -1]];
      ['#7fd8c9', '#4a6596', '#e0654c'].forEach((colour, turn) => {
        p.fill(
          arm.map(([i, j]) => {
            let k = n - i - j;
            for (let t = 0; t < turn; t++) [i, j, k] = [k, i, j];
            const u = i - n / 3,
              v = j - n / 3;
            return [cx + (u + v / 2) * size, cy - v * 0.866 * size];
          }),
          colour
        );
      });
      p.glow(0.5, 0.5, 1.35, 1.2, '#7cc4ff');
    }
  },
  stadium: {
    tall: 1.3,
    draw(p, c) {
      p.tube(0.5, 0.5, 0, 0.44, 0.55, c, 0.5);
      p.disc(0.5, 0.5, 0.5, 0.4, PAINT.dark[0]);
      p.disc(0.5, 0.5, 0.42, 0.3, PAINT.leaf[0]);
      p.line([p.p(0.32, 0.32, 0.42), p.p(0.68, 0.68, 0.42)], '#e3edf7', 1);
      for (const [x, y] of [[0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]]) {
        p.line([p.p(x, y, 0), p.p(x, y, 1.15)], '#8ba0b6', 1.6);
        p.glow(x, y, 1.2, 0.35, '#e3f2ff');
        p.ball(x, y, 1.2, 0.035, 'snow');
      }
    }
  },
  windmill: {
    tall: 2.9,
    draw(p, c) {
      p.tube(0.5, 0.5, 0, 0.34, 1.6, 'sand', 0.22);
      p.cone(0.5, 0.5, 1.6, 0.25, 0.45, 'coral');
      const [x, y] = p.p(0.6, 0.72, 1.6),
        r = 36 * p.s;
      for (let i = 0; i < 4; i++) {
        const a = 0.5 + (i * Math.PI) / 2,
          u = [Math.cos(a), Math.sin(a)],
          v = [-u[1], u[0]],
          at = (d, e) => [x + u[0] * d * r + v[0] * e * r, y + u[1] * d * r + v[1] * e * r];
        p.fill([at(0.2, 0), at(1, 0), at(1, 0.24), at(0.2, 0.2)], PAINT.snow[1]);
        p.line([[x, y], at(1, 0)], PAINT.wood[1], 1.8 * p.s);
      }
      p.windows((u, k) => p.p(0.38 + u * 0.24, 0.8 - k * 0.05, 0.1 + k * 0.9), 0.24, 0.9, 0.9);
      p.ball(0.6, 0.72, 1.6, 0.03, c === 'brick' ? 'dark' : c);
    }
  },
  heap: {
    tall: 3.4,
    draw(p) {
      const spots = [[0.02, 0.05], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.12, 0.12], [0.45, 0.3], [0.2, 0.42], [0.3, 0.2], [0.34, 0.36], [0.28, 0.28]];
      spots.forEach(([x, y], i) => {
        const z = i < 4 ? 0 : i < 7 ? 0.68 : 1.36 + (i - 7) * 0.66,
          c = WALLS[Math.floor(p.rand() * 4)];
        p.box(x, y, z, 0.46, 0.46, 0.42, c, 0.8);
        p.gable(x - 0.03, y - 0.03, z + 0.42, 0.52, 0.52, 0.28, i % 3 ? 'coral' : 'sand', c);
      });
    }
  },
  endless: {
    tall: 1.9,
    draw(p, c) {
      const ring = [];
      for (let i = 0; i < 4; i++) ring.push([i, 0]);
      for (let i = 1; i < 4; i++) ring.push([3, i]);
      for (let i = 2; i >= 0; i--) ring.push([i, 3]);
      for (let i = 2; i > 0; i--) ring.push([0, i]);
      ring
        .map(([x, y], i) => ({ x, y, ht: 0.7 + i * 0.09 }))
        .sort((a, b) => a.x + a.y - b.x - b.y)
        .forEach(b => p.box(0.04 + b.x * 0.23, 0.04 + b.y * 0.23, 0, 0.23, 0.23, b.ht, b.x + b.y > 3 ? c : 'sand', 0.5));
      p.glow(0.5, 0.5, 1, 0.8);
    }
  },
  waterfall: {
    tall: 3.2,
    draw(p, c) {
      p.box(0.1, 0.1, 0, 0.5, 0.5, 2.6, c, 0.5);
      p.flat(0.02, 0.6, 0.02, 0.9, 0.38, '#4d9fd0');
      p.box(0.06, 0.06, 2.6, 0.58, 0.86, 0.14, 'stone');
      p.flat(0.1, 0.1, 2.74, 0.5, 0.78, '#6fc3ea');
      p.fill([p.p(0.18, 0.92, 0), p.p(0.54, 0.92, 0), p.p(0.5, 0.92, 2.74), p.p(0.22, 0.92, 2.74)], '#7cc4ff');
      for (let i = 0; i < 4; i++) p.line([p.p(0.24 + i * 0.08, 0.92, 0.2 + (i % 2) * 0.5), p.p(0.25 + i * 0.075, 0.92, 1.8 + (i % 3) * 0.3)], '#dff4ff', 1.2);
      p.glow(0.36, 0.95, 0.1, 0.6, '#dff4ff');
    }
  },
  ship: {
    tall: 3.1,
    draw(p, c) {
      p.box(0.2, 0.2, 0, 0.6, 0.6, 1, c, 0.6);
      const z = 1.05,
        back = p.p(0, 0.42, z + 0.5),
        front = p.p(1.1, 0.5, z + 0.62);
      p.fill([back, front, p.p(0.85, 0.62, z), p.p(0.15, 0.62, z)], PAINT.wood[1]);
      p.fill([back, front, p.p(0.8, 0.3, z + 0.5)], PAINT.wood[0]);
      for (const [x, ht] of [[0.3, 1.2], [0.65, 1.5]]) {
        p.line([p.p(x, 0.48, z + 0.4), p.p(x, 0.48, z + 0.5 + ht)], PAINT.wood[2], 2 * p.s);
        p.fill([p.p(x, 0.48, z + 0.45 + ht), p.p(x + 0.28, 0.5, z + 0.7), p.p(x, 0.48, z + 0.65)], PAINT.snow[0]);
      }
      p.glow(0.05, 0.5, z + 0.7, 0.5);
    }
  },
  tree: {
    tall: 3.4,
    draw(p, c) {
      p.tube(0.5, 0.5, 0, 0.26, 1.6, 'wood', 0.13);
      p.windows((u, k) => p.p(0.42 + u * 0.22, 0.68, 0.1 + k * 1.1), 0.22, 1.1, 0.8);
      const leaf = p.snowy ? 'snow' : 'leaf';
      for (const [x, y, z, r] of [[0.2, 0.2, 2.1, 0.3], [0.85, 0.2, 1.9, 0.27], [0.2, 0.85, 1.9, 0.27], [0.5, 0.5, 2.6, 0.38], [0.7, 0.72, 1.9, 0.3]]) p.ball(x, y, z, r, leaf);
      p.box(0.66, 0.7, 1.55, 0.2, 0.2, 0.24, c, 1);
      p.pyramid(0.63, 0.67, 1.79, 0.26, 0.26, 0.2, 'coral');
      for (let i = 0; i < 7; i++) p.glow(0.2 + p.rand() * 0.6, 0.2 + p.rand() * 0.6, 1.6 + p.rand() * 1.2, 0.16);
    }
  },
  dome: {
    tall: 1.6,
    draw(p) {
      p.tube(0.5, 0.5, 0, 0.48, 0.16, 'stone');
      p.disc(0.5, 0.5, 0.16, 0.44, PAINT.leaf[1]);
      p.tree(0.35, 0.3, 0.16, 0.5, 'leaf');
      p.tree(0.66, 0.42, 0.16, 0.42, 'leaf');
      p.tree(0.45, 0.68, 0.16, 0.36, 'leaf');
      p.glow(0.5, 0.5, 0.4, 1.1);
      p.ball(0.5, 0.5, 0.16, 0.44, 'glass', true);
      const [x, y] = p.p(0.5, 0.5, 0.16),
        r = 0.44 * p.s * TILE * Math.SQRT2;
      p.g.strokeStyle = '#d5f1ff88';
      p.g.lineWidth = 1;
      for (const k of [0.35, 0.75, 1]) {
        p.g.beginPath();
        p.g.ellipse(x, y, r * k, r, 0, Math.PI, 0);
        p.g.stroke();
      }
    }
  },
  fork: {
    tall: 3.7,
    draw(p) {
      p.box(0.24, 0.24, 0, 0.52, 0.52, 0.3, 'stone');
      p.tube(0.5, 0.5, 0.3, 0.09, 1, 'snow');
      const [x, y] = p.p(0.5, 0.5, 1.9),
        r = 13 * p.s,
        up = 1.7 * p.s * LIFT;
      p.g.beginPath();
      p.g.moveTo(x - r, y - up);
      p.g.lineTo(x - r, y);
      p.g.arc(x, y, r, Math.PI, 0, true);
      p.g.lineTo(x + r, y - up);
      p.g.strokeStyle = p.tone(PAINT.snow[1]);
      p.g.lineWidth = 7 * p.s;
      p.g.stroke();
      if (p.lit)
        for (const k of [1.6, 2.1, 2.6]) {
          p.g.beginPath();
          p.g.arc(x, y - up * 0.7, r * k, -0.6, 0.6);
          p.g.moveTo(x - r * k * 0.83, y - up * 0.7 + r * k * 0.56);
          p.g.arc(x, y - up * 0.7, r * k, Math.PI - 0.6, Math.PI + 0.6);
          p.g.strokeStyle = '#7cc4ff77';
          p.g.lineWidth = 1.5;
          p.g.stroke();
        }
    }
  },
  moon: {
    tall: 3.5,
    draw(p, c) {
      p.box(0.18, 0.18, 0, 0.64, 0.64, 1.9, c, 0.5);
      p.box(0.1, 0.1, 1.9, 0.8, 0.8, 0.16, 'sand');
      p.glow(0.5, 0.5, 2.8, 1.8, '#ffe9c8');
      p.ball(0.5, 0.5, 2.75, 0.37, p.lit ? 'sand' : 'stone');
      const [x, y] = p.p(0.5, 0.5, 2.75);
      for (const [a, b, r] of [[-9, -5, 4], [6, 4, 5], [-3, 10, 3]]) {
        p.g.beginPath();
        p.g.arc(x + a * p.s, y + b * p.s, r * p.s, 0, 7);
        p.g.fillStyle = '#86705a55';
        p.g.fill();
      }
    }
  }
};

// A big build on its way up. stage is 0 (a hole in the ground) to 5 (built, but the lights are off).
// Gives back where the tops of the cranes are, so their arms can move.
function drawSite(p, art, paint, stage) {
  const { g } = p,
    share = [0, 0.14, 0.34, 0.55, 0.78, 1][stage],
    top = art.tall * share,
    full = art.tall;
  p.lit = false;
  p.flat(0, 0, 0.005, 1, 1, '#8a6a48');
  const mast = (x, y, ht) => {
    p.line([p.p(x, y, 0), p.p(x, y, ht)], PAINT.steel[0], 2.4);
    for (let z = 0.15; z < ht; z += 0.15) p.line([p.p(x - 0.025, y + 0.025, z - 0.15), p.p(x + 0.025, y - 0.025, z)], PAINT.steel[2], 1);
    return p.p(x, y, ht);
  };
  const cranes = [mast(0.03, 0.03, full + 0.5)];
  if (stage === 0) {
    // The hole
    p.flat(0.16, 0.16, 0.01, 0.68, 0.68, '#2a1c12');
    p.fill([p.p(0.16, 0.16, 0.01), p.p(0.84, 0.16, 0.01), p.p(0.76, 0.24, -0.28), p.p(0.24, 0.24, -0.28)], '#5f452c');
    p.fill([p.p(0.16, 0.16, 0.01), p.p(0.16, 0.84, 0.01), p.p(0.24, 0.76, -0.28), p.p(0.24, 0.24, -0.28)], '#745538');
    p.cone(0.92, 0.55, 0, 0.09, 0.2, 'wood');
    p.cone(0.5, 0.93, 0, 0.1, 0.24, 'wood');
    p.box(0.78, 0.78, 0, 0.16, 0.1, 0.12, 'steel');
    p.line([p.p(0.8, 0.83, 0.12), p.p(0.66, 0.8, 0.34), p.p(0.56, 0.74, 0.1)], PAINT.steel[0], 3);
  } else {
    // Only the part that has been built so far
    g.save();
    g.beginPath();
    [p.p(-0.3, 1.3, -0.3), p.p(1.3, 1.3, -0.3), p.p(1.3, -0.3, -0.3), p.p(1, 0, top), p.p(0, 0, top), p.p(0, 1, top)].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    if (stage < 5) g.clip();
    art.draw(p, paint);
    g.restore();
    p.lit = false;
    // Steel waiting for its walls
    if (stage < 5) {
      const next = Math.min(full, top + full * 0.2);
      for (const [x, y] of [[0.12, 0.12], [0.5, 0.12], [0.88, 0.12], [0.12, 0.5], [0.12, 0.88], [0.5, 0.5], [0.88, 0.5], [0.5, 0.88], [0.88, 0.88]])
        p.line([p.p(x, y, top), p.p(x, y, next)], PAINT.coral[1], 1.6);
      for (const z of [top, (top + next) / 2]) p.line([p.p(0.12, 0.88, z), p.p(0.88, 0.88, z), p.p(0.88, 0.12, z), p.p(0.12, 0.12, z), p.p(0.12, 0.88, z)], PAINT.coral[2], 1.4);
    }
    // Scaffolding up both sides
    const rows = Math.max(1, Math.round((top * p.s) / 0.42));
    for (let i = 0; i <= rows; i++) {
      const z = (top * i) / rows;
      p.line([p.p(0, 1, z), p.p(1, 1, z), p.p(1, 0, z)], '#d9c08a', i % 2 ? 0.7 : 1.3);
    }
    for (let i = 0; i <= 4; i++) {
      p.line([p.p(i / 4, 1, 0), p.p(i / 4, 1, top)], '#d9c08a', 0.9);
      p.line([p.p(1, i / 4, 0), p.p(1, i / 4, top)], '#d9c08a', 0.9);
    }
  }
  if (stage < 5) cranes.push(mast(1, 0.62, Math.max(1.1, top + full * 0.28)));
  // Hard hats
  for (let i = 0; i < 5; i++) {
    const [x, y] = p.p(0.08 + i * 0.2, 1.04, stage && i % 2 ? top * 0.5 : 0);
    g.fillStyle = '#26334d';
    g.fillRect(x - 1, y - 4, 2.2, 4);
    g.fillStyle = '#ffd23f';
    g.fillRect(x - 1.4, y - 6, 3, 2.2);
  }
  p.lit = true;
  return cranes;
}
