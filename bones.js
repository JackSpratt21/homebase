// The skeletons for the dig, drawn bone by bone. Spoilers: every animal that can turn up is in here.
// Each one is drawn on a sheet 1000 wide and 560 high. "spots" is the order the soil comes off,
// from bones that could be anything to the ones that give it away.
'use strict';

const BONE = '#eadfc3',
  BONE_EDGE = '#6f5a3c',
  BONE_FAR = '#bba985',
  BONE_HOLE = '#2c1f16';

/* ----- Drawing one bone at a time ----- */
// A smooth line through some points. at(0) is one end and at(1) is the other.
function bend(points) {
  const all = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] || points[i], points[i], points[i + 1], points[i + 2] || points[i + 1]];
    for (let s = 0; s < 24; s++) {
      const t = s / 24,
        mix = k =>
          0.5 *
          (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      all.push([mix(0), mix(1)]);
    }
  }
  all.push(points[points.length - 1]);
  const far = [0];
  for (let i = 1; i < all.length; i++) far.push(far[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
  const long = far[far.length - 1];
  return {
    long,
    at(u) {
      const d = Math.max(0, Math.min(1, u)) * long;
      let i = far.findIndex(f => f >= d);
      i = Math.max(1, i);
      const k = (d - far[i - 1]) / (far[i] - far[i - 1] || 1),
        [ax, ay] = all[i - 1],
        [bx, by] = all[i];
      return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, turn: Math.atan2(by - ay, bx - ax) };
    }
  };
}
// A number that changes smoothly along a list, like [4, 12, 8]
const along = (list, u) => {
  const p = Math.max(0, Math.min(1, u)) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(p));
  return list.length === 1 ? list[0] : list[i] + (list[i + 1] - list[i]) * (p - i);
};

class Bones {
  constructor(pen) {
    this.pen = pen;
    this.colour = BONE;
    pen.lineJoin = pen.lineCap = 'round';
  }
  // The legs on the far side are darker
  far(draw) {
    this.colour = BONE_FAR;
    draw();
    this.colour = BONE;
  }
  fill(path) {
    const { pen } = this;
    pen.strokeStyle = BONE_EDGE;
    pen.lineWidth = 2.4;
    pen.stroke(path);
    pen.fillStyle = this.colour;
    pen.fill(path);
  }
  // A long bone, with a knuckle at each end
  bone(ax, ay, bx, by, w) {
    const { pen } = this,
      long = Math.hypot(bx - ax, by - ay),
      k = w * 0.62,
      p = new Path2D();
    pen.save();
    pen.translate(ax, ay);
    pen.rotate(Math.atan2(by - ay, bx - ax));
    p.moveTo(k, -w * 0.36);
    p.quadraticCurveTo(long / 2, -w * 0.2, long - k, -w * 0.36);
    p.arc(long - k * 0.5, -w * 0.3, k * 0.72, -2.2, 0.7);
    p.arc(long - k * 0.5, w * 0.3, k * 0.72, -0.7, 2.2);
    p.quadraticCurveTo(long / 2, w * 0.2, k, w * 0.36);
    p.arc(k * 0.5, w * 0.3, k * 0.72, 0.9, 3.8);
    p.arc(k * 0.5, -w * 0.3, k * 0.72, 2.5, 5.4);
    p.closePath();
    this.fill(p);
    pen.restore();
  }
  // Bones joined end to end: [[x, y], ...] and how thick each one is
  limb(points, widths) {
    for (let i = points.length - 2; i >= 0; i--) this.bone(...points[i], ...points[i + 1], along(widths, i / Math.max(1, points.length - 2)));
  }
  // Something that narrows to a point: a rib, a claw, a horn or a tusk
  spike(points, w, tip = 0.25) {
    const line = bend(points),
      p = new Path2D(),
      n = 14,
      side = s =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = line.at(i / n),
            half = (w / 2) * (1 - (1 - tip) * (i / n) ** 1.4);
          return [a.x + Math.sin(a.turn) * half * s, a.y - Math.cos(a.turn) * half * s];
        });
    const edge = [...side(1), ...side(-1).reverse()];
    edge.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    this.fill(p);
  }
  // A backbone. up and under are how far the bones stick out above and below.
  spine(points, { n, w, up = [0], under = [0], lean = 0.35, thick = 0.34 }) {
    const line = bend(points),
      { pen } = this;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        a = line.at(u),
        size = along(w, u),
        gap = (line.long / n) * 0.86,
        high = along(up, u),
        low = along(under, u);
      pen.save();
      pen.translate(a.x, a.y);
      pen.rotate(a.turn);
      if (high) this.spike([[0, 0], [-high * lean * 0.5, -size / 2 - high * 0.5], [-high * lean, -size / 2 - high]], gap * thick * 2, 0.7);
      if (low) this.spike([[0, 0], [-low * 0.3, size / 2 + low * 0.5], [-low * 0.6, size / 2 + low]], gap * 0.5, 0.5);
      const p = new Path2D();
      p.moveTo(-gap / 2, -size / 2);
      p.quadraticCurveTo(0, -size * 0.34, gap / 2, -size / 2);
      p.quadraticCurveTo(gap * 0.62, 0, gap / 2, size / 2);
      p.quadraticCurveTo(0, size * 0.3, -gap / 2, size / 2);
      p.quadraticCurveTo(-gap * 0.4, 0, -gap / 2, -size / 2);
      this.fill(p);
      pen.restore();
    }
    return line;
  }
  // Ribs hang from a backbone between two places on it. back is how far they sweep towards the tail.
  ribs(line, from, to, n, long, { w = 8, back = 0.3, side = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        a = line.at(from + (to - from) * t),
        l = along(long, t) * side,
        b = Math.abs(l) * back;
      this.spike([[a.x, a.y], [a.x - b * 0.75, a.y + l * 0.42], [a.x - b * 0.8, a.y + l * 0.8], [a.x - b * 0.35, a.y + l]], w, 0.5);
    }
  }
  // A foot or a hand: toes spread out from one point. turn is which way they point.
  toes(x, y, { n = 3, long = 40, w = 8, turn = 0, spread = 0.9, claw = 12 }) {
    for (let i = 0; i < n; i++) {
      const a = turn + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0),
        mid = [x + Math.cos(a) * long * 0.55, y + Math.sin(a) * long * 0.55],
        end = [x + Math.cos(a) * long, y + Math.sin(a) * long];
      this.bone(x, y, ...mid, w);
      this.bone(...mid, ...end, w * 0.85);
      if (claw)
        this.spike([end, [end[0] + Math.cos(a) * claw * 0.6, end[1] + Math.sin(a) * claw * 0.6], [end[0] + Math.cos(a + 0.35) * claw * 1.3, end[1] + Math.sin(a + 0.35) * claw * 1.3]], w * 0.8, 0.1);
    }
  }
  // A flat shape, given as an SVG path, moved, sized and turned into place
  plate(d, x = 0, y = 0, size = 1, turn = 0) {
    const p = new Path2D();
    p.addPath(new Path2D(d), new DOMMatrix().translate(x, y).rotate((turn * 180) / Math.PI).scale(size));
    this.fill(p);
  }
  // A skull and jaw, with holes for the eyes and nose, and rows of teeth: [x1, y1, x2, y2, how many, how long]
  skull({ top, jaw, holes = [], teeth = [], cracks = [] }, x, y, size = 1, turn = 0) {
    const { pen } = this;
    pen.save();
    pen.translate(x, y);
    pen.rotate(turn);
    pen.scale(size, size);
    for (const [ax, ay, bx, by, n, long] of teeth)
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n,
          tx = ax + (bx - ax) * k,
          ty = ay + (by - ay) * k,
          l = long * (0.75 + 0.35 * Math.sin(k * 9));
        this.spike([[tx, ty], [tx - 1, ty + l * 0.5], [tx - 3, ty + l]], Math.min(9, (Math.abs(bx - ax) / n) * 0.9), 0.1);
      }
    if (jaw) this.fill(new Path2D(jaw));
    if (top) this.fill(new Path2D(top));
    pen.fillStyle = BONE_HOLE;
    for (const [hx, hy, rx, ry, a = 0] of holes) {
      pen.beginPath();
      pen.ellipse(hx, hy, rx, ry, a, 0, 7);
      pen.fill();
    }
    pen.strokeStyle = BONE_EDGE;
    pen.lineWidth = 1.4;
    for (const c of cracks) pen.stroke(new Path2D(c));
    pen.restore();
  }
  // A flipper made of rows of small round bones
  paddle(x, y, turn, long, wide, rows = 9) {
    const { pen } = this;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1),
        half = wide * (0.55 + 0.45 * Math.sin(Math.PI * (0.25 + t * 0.6))) * (1 - t * 0.55),
        across = t > 0.85 ? 2 : t > 0.6 ? 3 : 4,
        d = long * (0.12 + 0.88 * t),
        cell = Math.min(long / rows, (half * 2) / across);
      for (let i = 0; i < across; i++) {
        const o = (i / (across - 1) - 0.5) * (half * 2 - cell) + t * t * wide * 0.5,
          p = new Path2D();
        p.ellipse(x + Math.cos(turn) * d - Math.sin(turn) * o, y + Math.sin(turn) * d + Math.cos(turn) * o, (long / rows) * 0.46, (half / across) * 0.86, turn, 0, 7);
        this.fill(p);
      }
    }
  }
}

/* ----- The animals ----- */
// right: what counts as getting it. The page never shows any of this until the soil is gone.
const ANIMALS = {
  trex: {
    name: 'Tyrannosaurus rex',
    a: 'a Tyrannosaurus rex',
    when: '68 to 66 million years ago, in North America',
    fact: 'It was about 12 metres long and weighed as much as a big elephant. The arms look like a mistake, but they were real.',
    right: /\bt\W?\s?rex\b|\btyran+[ao]s\w*|\btee rex\b|^rex$/i,
    spots: [[300, 250], [470, 440], [560, 300], [120, 260], [690, 290], [850, 130]],
    draw(b) {
      b.far(() => {
        b.limb([[455, 262], [545, 335], [500, 425], [560, 490]], [30, 20, 15]);
        b.toes(560, 492, { n: 3, long: 48, w: 11, turn: 0.15, spread: 0.6 });
      });
      const back = b.spine([[40, 285], [180, 232], [330, 225], [470, 232], [590, 218], [690, 192], [735, 150], [785, 128]], {
        n: 46,
        w: [5, 12, 20, 25, 25, 23, 19],
        up: [2, 12, 24, 28, 26, 22, 14],
        under: [6, 22, 26, 0, 0, 0, 0, 0]
      });
      b.ribs(back, 0.585, 0.82, 12, [62, 118, 142, 140, 118, 74], { w: 9, back: 0.34 });
      b.plate('M-62 -20C-30 -40 40 -42 66 -22C60 0 20 10 14 24L46 84L30 92L-6 34L-44 104L-60 98L-24 20C-50 14 -66 0 -62 -20Z', 462, 236, 1);
      b.limb([[458, 262], [505, 362], [425, 432], [462, 508]], [36, 24, 17]);
      b.toes(462, 510, { n: 3, long: 54, w: 13, turn: 0.1, spread: 0.6 });
      b.plate('M-6 -34C6 -36 12 -24 8 -8L-2 40L-16 38C-16 14 -14 -16 -6 -34Z', 672, 262, 1);
      b.limb([[668, 296], [690, 326], [716, 318]], [11, 8]);
      b.toes(716, 318, { n: 2, long: 16, w: 5, turn: 0.2, spread: 0.8, claw: 9 });
      b.skull(
        {
          top: 'M-14 -34C0 -66 34 -84 74 -78C112 -80 156 -66 178 -42C190 -28 190 -12 184 -4C150 -10 120 2 92 -2C66 -6 44 -4 34 8L12 22C-2 8 -20 -10 -14 -34Z',
          jaw: 'M16 20C34 34 56 26 78 32C120 42 160 34 182 16C186 28 180 44 164 52C120 66 60 64 30 46C18 38 12 30 16 20Z',
          holes: [[60, -50, 10, 14, 0.2], [106, -36, 21, 15, 0.1], [140, -34, 5, 6], [168, -36, 9, 6, 0.6], [22, -34, 10, 17, 0.3], [58, 42, 9, 5]],
          teeth: [[84, -4, 184, -8, 11, 20], [96, 38, 180, 22, 10, -15]]
        },
        786, 126, 1.02, 0.08
      );
    }
  },
  triceratops: {
    name: 'Triceratops',
    a: 'a Triceratops',
    when: '68 to 66 million years ago, in North America',
    fact: 'It was about 9 metres long. One was found with a horn that a T. rex had bitten off, and it had healed.',
    right: /\btri?\W?sar?r?[ae]to\w*|\btri\W?c[eo]r\w*|\btrike\b/i,
    spots: [[420, 220], [380, 440], [150, 330], [600, 430], [560, 230], [800, 260]],
    draw(b) {
      b.far(() => {
        b.limb([[340, 300], [400, 385], [370, 470], [390, 500]], [30, 22, 16]);
        b.toes(390, 502, { n: 3, long: 26, w: 11, turn: 0.4, spread: 0.8, claw: 6 });
        b.limb([[600, 330], [650, 400], [640, 480]], [27, 19]);
        b.toes(640, 484, { n: 3, long: 24, w: 10, turn: 0.5, spread: 0.9, claw: 5 });
      });
      const back = b.spine([[70, 400], [150, 330], [250, 262], [370, 222], [500, 212], [600, 232], [680, 262]], {
        n: 36,
        w: [5, 13, 20, 24, 24, 22, 20],
        up: [3, 16, 30, 38, 36, 30, 16],
        under: [4, 16, 18, 0, 0, 0, 0]
      });
      b.ribs(back, 0.5, 0.9, 14, [90, 158, 184, 184, 160, 110], { w: 9, back: 0.26 });
      b.plate('M-88 -14C-50 -38 40 -40 92 -24C80 -4 40 0 24 12L10 40L-10 40L-20 16C-44 14 -84 8 -88 -14Z', 326, 238, 1);
      b.spike([[300, 270], [262, 310], [212, 344]], 15, 0.4);
      b.limb([[326, 276], [358, 382], [318, 468], [336, 504]], [38, 27, 19]);
      b.toes(336, 506, { n: 4, long: 30, w: 12, turn: 0.35, spread: 0.9, claw: 7 });
      b.plate('M-16 -56C6 -58 20 -40 18 -16L10 46L-14 44C-24 10 -28 -30 -16 -56Z', 598, 300, 1.05);
      b.limb([[600, 340], [566, 412], [588, 488]], [33, 23]);
      b.toes(588, 492, { n: 4, long: 26, w: 11, turn: 0.45, spread: 1, claw: 6 });
      b.skull(
        {
          jaw: 'M30 60C60 92 110 98 150 92L198 104C196 116 178 122 156 118C110 124 56 112 26 78Z',
          top: 'M10 40C-26 34 -70 6 -88 -36C-104 -76 -96 -124 -66 -140C-28 -146 16 -112 44 -70C70 -56 104 -40 132 -16C160 -2 196 24 208 60C212 78 206 92 196 100C184 84 168 72 146 74C116 84 74 78 52 62C38 58 26 50 10 40Z',
          holes: [[66, 4, 14, 13], [158, 46, 13, 10, 0.4], [28, 22, 7, 11, 0.7]],
          teeth: [[70, 76, 136, 80, 12, 9]],
          cracks: ['M-60 -120C-30 -80 0 -40 30 -20', 'M-86 -70C-50 -46 -10 -14 20 2', 'M-80 -30C-50 -8 -20 14 6 24']
        },
        716, 250, 1.08, 0.02
      );
      for (const [x, y] of [[619, 206], [607, 172], [610, 136], [628, 106], [658, 97], [692, 110], [722, 134]]) b.plate('M-10 0L0 -12L10 0L0 8Z', x, y, 1, Math.atan2(y - 230, x - 720) + Math.PI / 2);
      b.spike([[778, 222], [840, 168], [914, 140]], 27, 0.08);
      b.spike([[762, 214], [806, 138], [874, 92]], 27, 0.08);
      b.spike([[886, 268], [902, 246], [908, 222]], 22, 0.1);
    }
  },
  stegosaurus: {
    name: 'Stegosaurus',
    a: 'a Stegosaurus',
    when: '155 to 145 million years ago, in North America and Portugal',
    fact: 'It was up to 9 metres long. Nobody is sure what the plates were for, but showing off is the best guess.',
    right: /\bst[eai]g+[oa]\w*|\bstego\b/i,
    spots: [[420, 420], [640, 420], [470, 290], [860, 400], [230, 330], [80, 330], [420, 110], [620, 150]],
    draw(b) {
      b.far(() => {
        b.limb([[390, 260], [450, 360], [425, 465]], [27, 20]);
        b.toes(425, 470, { n: 3, long: 24, w: 10, turn: 0.4, spread: 0.8, claw: 5 });
        b.limb([[660, 330], [705, 400], [690, 480]], [22, 16]);
        b.toes(690, 482, { n: 3, long: 20, w: 9, turn: 0.4, spread: 0.8, claw: 5 });
      });
      const line = [[60, 330], [160, 318], [270, 268], [380, 206], [480, 184], [580, 214], [670, 280], [760, 342], [840, 372]],
        spot = bend(line);
      // Two rows of plates, the far row in the gaps of the near one
      const plate = 'M-16 0C-30 -26 -40 -54 -28 -74C-20 -92 -4 -106 4 -116C18 -100 34 -82 36 -60C34 -34 22 -14 16 0Z',
        sizes = [0.3, 0.44, 0.62, 0.86, 1.08, 1.16, 1.04, 0.84, 0.62, 0.44, 0.32, 0.22];
      const row = shift =>
        sizes.forEach((s, i) => {
          const a = spot.at(0.12 + ((i + shift) / sizes.length) * 0.84);
          b.plate(plate, a.x + Math.sin(a.turn) * 26, a.y - Math.cos(a.turn) * 26, s, a.turn);
        });
      b.far(() => row(0.5));
      const back = b.spine(line, { n: 44, w: [6, 13, 20, 24, 24, 22, 19, 15, 11], up: [3, 12, 24, 28, 26, 20, 12, 8, 4], under: [4, 14, 20, 0, 0, 0, 0, 0] });
      row(0);
      b.ribs(back, 0.43, 0.72, 12, [90, 140, 164, 158, 130, 88], { w: 9, back: 0.2 });
      b.plate('M-70 -12C-40 -34 40 -34 74 -14C60 4 30 6 20 24L4 32L-14 14C-44 14 -72 4 -70 -12Z', 382, 222, 1);
      b.spike([[366, 246], [330, 290], [286, 318]], 13, 0.4);
      b.limb([[380, 250], [404, 368], [372, 474]], [33, 25]);
      b.toes(372, 480, { n: 3, long: 28, w: 12, turn: 0.35, spread: 0.8, claw: 6 });
      b.plate('M-12 -46C8 -48 18 -30 14 -8L6 36L-12 36C-20 6 -22 -24 -12 -46Z', 648, 308, 1);
      b.limb([[650, 340], [624, 410], [644, 484]], [27, 19]);
      b.toes(644, 488, { n: 4, long: 22, w: 10, turn: 0.4, spread: 1, claw: 5 });
      b.spike([[92, 326], [62, 290], [26, 236]], 15, 0.08);
      b.spike([[128, 322], [106, 280], [80, 224]], 15, 0.08);
      b.far(() => b.spike([[84, 334], [48, 340], [4, 312]], 13, 0.08));
      b.skull(
        {
          top: 'M0 -14C16 -30 46 -30 74 -16C94 -10 108 0 110 12C96 14 80 10 62 14C40 14 16 16 4 8Z',
          jaw: 'M8 12C30 22 70 18 106 18C100 30 70 34 44 32C24 30 10 24 8 12Z',
          holes: [[38, -10, 8, 7], [88, 0, 6, 4, 0.3], [16, -4, 5, 7]],
          teeth: [[40, 13, 78, 12, 8, 5]]
        },
        838, 372, 1, 0.3
      );
    }
  },
  diplodocus: {
    name: 'Diplodocus',
    a: 'a Diplodocus',
    when: 'About 150 million years ago, in North America',
    fact: 'It was around 25 metres long, and a lot of that was a tail like a whip.',
    right: /\bdipl[oa]\w*|\bdippy\b|\b(?:bronto|brachio|apato|bracchio|brako)\w*|\blong\W?neck\w*|\bsauropod\w*/i,
    close: 'it is one of the long-necked ones',
    exact: /\bdipl[oa]\w*|\bdippy\b/i,
    spots: [[430, 420], [470, 300], [580, 420], [300, 250], [660, 240], [120, 330], [790, 160], [920, 100]],
    draw(b) {
      b.far(() => {
        b.limb([[420, 290], [468, 385], [444, 478]], [27, 20]);
        b.toes(444, 482, { n: 3, long: 20, w: 11, turn: 0.4, spread: 0.7, claw: 6 });
        b.limb([[575, 330], [612, 400], [600, 480]], [24, 17]);
        b.toes(600, 484, { n: 3, long: 18, w: 10, turn: 0.4, spread: 0.7, claw: 6 });
      });
      const back = b.spine(
        [[20, 452], [90, 400], [180, 320], [290, 262], [400, 236], [500, 234], [590, 250], [680, 226], [770, 172], [850, 118], [915, 92]],
        { n: 62, w: [3, 5, 9, 15, 22, 25, 25, 22, 17, 13, 10], up: [1, 3, 9, 20, 32, 32, 28, 18, 11, 7, 4], under: [1, 4, 12, 18, 0, 0, 0, 0, 0, 0, 0] }
      );
      b.ribs(back, 0.475, 0.62, 10, [96, 150, 166, 158, 118], { w: 9, back: 0.22 });
      for (let i = 0; i < 13; i++) {
        const a = back.at(0.665 + i * 0.023);
        b.spike([[a.x, a.y + 6], [a.x - 14, a.y + 22], [a.x - 34, a.y + 32]], 5, 0.3);
      }
      b.plate('M-56 -12C-30 -38 40 -38 60 -12C50 6 24 8 18 30L36 62L22 68L2 38L-34 72L-46 62L-16 20C-40 14 -58 4 -56 -12Z', 408, 248, 1);
      b.limb([[408, 282], [420, 392], [392, 486]], [33, 24]);
      b.toes(392, 492, { n: 3, long: 24, w: 13, turn: 0.35, spread: 0.7, claw: 8 });
      b.plate('M-12 -50C8 -52 18 -30 14 -6L4 44L-14 42C-22 10 -24 -24 -12 -50Z', 574, 304, 1);
      b.limb([[572, 344], [548, 414], [562, 488]], [28, 20]);
      b.toes(562, 494, { n: 3, long: 20, w: 11, turn: 0.4, spread: 0.7, claw: 7 });
      b.skull(
        {
          top: 'M-4 -10C8 -28 28 -28 42 -18C58 -12 74 0 80 12C72 18 60 14 48 14C30 16 10 16 0 8Z',
          jaw: 'M4 12C26 20 56 18 78 16C74 28 54 30 34 28C18 28 6 22 4 12Z',
          holes: [[24, -8, 8, 8], [42, -8, 4, 3], [54, 3, 6, 4, 0.5]],
          teeth: [[56, 13, 80, 13, 7, 8]]
        },
        914, 92, 0.96, 0.5
      );
    }
  },
  pteranodon: {
    name: 'Pteranodon',
    a: 'a Pteranodon',
    when: 'In the late Cretaceous, over a sea that covered Kansas',
    fact: "Big males were over 6 metres from wing to wing. It had no teeth, and it wasn't a dinosaur.",
    right: /\bp?ter+[aeo]\w*(?:don|dactyl|saur)\w*|\bterr?[aeo]n[ao]don\w*|\bpt?erodactyl\w*|\bpterosaur\w*|\bflying (?:dinosaur|reptile)\b/i,
    exact: /\bp?t?er+an[ao]don\w*/i,
    close: 'it is one of the flying reptiles',
    spots: [[500, 330], [460, 450], [620, 330], [330, 260], [180, 330], [800, 290], [930, 380], [580, 120], [760, 90]],
    draw(b) {
      const back = b.spine([[440, 440], [462, 380], [490, 310], [520, 250], [540, 200], [575, 158]], { n: 20, w: [5, 12, 18, 20, 18, 15], up: [2, 5, 8, 8, 5, 3], lean: 0.1 });
      const rib = side => {
        for (let i = 0; i < 7; i++) {
          const a = back.at(0.26 + i * 0.05),
            l = 34 + 26 * Math.sin((i / 6) * Math.PI * 0.8 + 0.4);
          b.spike([[a.x, a.y], [a.x + side * l * 0.7, a.y + l * 0.1 + side * 12], [a.x + side * l, a.y + l * 0.62 + side * 14]], 7, 0.5);
        }
      };
      rib(1);
      rib(-1);
      b.plate('M0 -24C16 -22 22 -6 16 12C8 24 -8 24 -16 12C-22 -6 -16 -22 0 -24Z', 452, 396, 1, 0.3);
      b.limb([[440, 404], [398, 450], [410, 516]], [11, 8]);
      b.toes(410, 518, { n: 4, long: 24, w: 5, turn: 1.7, spread: 0.5, claw: 6 });
      b.limb([[466, 410], [506, 462], [486, 526]], [11, 8]);
      b.toes(486, 526, { n: 4, long: 24, w: 5, turn: 1.6, spread: 0.5, claw: 6 });
      b.plate('M-30 -8C-10 -24 14 -24 34 -8C38 14 20 32 2 40C-16 32 -36 14 -30 -8Z', 512, 288, 0.95, 0.3);
      // The wings: arm, long palm bone, and one very long finger in four pieces
      b.limb([[492, 262], [408, 212], [300, 282], [212, 226]], [21, 17, 14]);
      b.limb([[212, 226], [150, 290], [100, 368], [66, 446], [44, 508]], [13, 11, 9, 6]);
      b.toes(212, 226, { n: 3, long: 24, w: 5, turn: -2, spread: 1, claw: 10 });
      b.limb([[546, 262], [634, 238], [716, 326], [812, 288]], [21, 17, 14]);
      b.limb([[812, 288], [868, 352], [912, 420], [944, 484], [966, 532]], [13, 11, 9, 6]);
      b.toes(812, 288, { n: 3, long: 24, w: 5, turn: -0.9, spread: 1, claw: 10 });
      b.skull(
        {
          jaw: 'M8 16C60 26 150 26 262 12C200 34 90 46 30 38C16 34 8 26 8 16Z',
          top: 'M10 14C-14 -2 -60 -36 -132 -74C-80 -66 -20 -56 24 -42C60 -34 160 -12 276 6C200 14 90 18 40 18C28 18 18 18 10 14Z',
          holes: [[26, -16, 9, 9], [74, -10, 26, 8, 0.18]]
        },
        580, 144, 1.08, -0.12
      );
    }
  },
  ichthyosaur: {
    name: 'Ichthyosaurus',
    a: 'an Ichthyosaurus',
    when: 'In the early Jurassic, in the sea over Europe',
    fact: 'It was 2 to 3 metres long. It looked like a fish but it was a reptile, and it gave birth to live young.',
    right: /\b[ie](?:c|k|ch|g)?\W?th?[iy]?[ao]\w*saur\w*|\bichth\w*|\bick?th\w*|\bsea dragon\b/i,
    exact: /./,
    spots: [[430, 250], [540, 330], [300, 260], [640, 390], [200, 330], [90, 420], [110, 150], [740, 260], [900, 290]],
    draw(b) {
      const back = b.spine([[70, 452], [120, 372], [190, 304], [290, 262], [410, 236], [540, 232], [650, 250], [710, 264]], {
        n: 58,
        w: [4, 9, 14, 19, 23, 24, 22, 19],
        up: [1, 5, 15, 26, 34, 34, 26, 12],
        lean: 0.5
      });
      b.ribs(back, 0.4, 0.95, 24, [44, 96, 132, 142, 124, 78], { w: 6.5, back: 0.42 });
      b.paddle(628, 356, 1.95, 142, 38, 10);
      b.bone(646, 316, 624, 364, 26);
      b.paddle(326, 330, 2.15, 78, 20, 7);
      b.bone(338, 306, 324, 334, 14);
      b.skull(
        {
          jaw: 'M6 34C60 46 160 44 262 34C200 54 100 66 40 58C22 54 8 46 6 34Z',
          top: 'M-10 6C0 -30 34 -46 68 -34C96 -22 110 0 140 8C190 18 230 24 266 28C200 36 100 36 30 34C6 32 -10 22 -10 6Z',
          holes: [[44, 0, 25, 24], [96, 6, 8, 4, 0.5]],
          teeth: [[106, 32, 258, 28, 30, 9], [106, 44, 250, 36, 28, -7]]
        },
        712, 262, 1.02, 0.05
      );
      // The ring of thin bones that held its huge eye
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2,
          p = 'M-5 -7L5 -7L4 6L-4 6Z';
        b.plate(p, 757 + Math.cos(a) * 17, 264 + Math.sin(a) * 17, 0.86, a + Math.PI / 2);
      }
    }
  },
  plesiosaur: {
    name: 'Plesiosaurus',
    a: 'a Plesiosaurus',
    when: 'In the early Jurassic, in the sea over England',
    fact: 'It was about 3 metres long. Mary Anning dug up the first complete one in 1823.',
    right: /\bpl(?:es|ez|eas|is)i\w*|\belasmo\w*|\bnessie\b|\bloch ness\b/i,
    exact: /\bpl(?:es|ez|eas|is)i\w*/i,
    close: 'that is the same family',
    spots: [[360, 290], [280, 440], [150, 290], [480, 280], [500, 440], [270, 120], [500, 110], [680, 230], [900, 130]],
    draw(b) {
      const line = [[60, 340], [150, 312], [250, 290], [360, 276], [460, 266], [560, 262], [660, 246], [740, 200], [810, 152], [886, 132]];
      const back = bend(line);
      // Seen from above, so there are ribs on both sides
      b.ribs(back, 0.25, 0.53, 14, [54, 88, 104, 104, 88, 56], { w: 8, back: 0.36 });
      b.ribs(back, 0.25, 0.53, 14, [54, 88, 104, 104, 88, 56], { w: 8, back: 0.36, side: -1 });
      b.plate('M-44 -30C-20 -44 26 -44 44 -26C52 0 36 24 8 30C-26 34 -50 8 -44 -30Z', 480, 330, 0.8, 0.1);
      b.plate('M-44 30C-20 44 26 44 44 26C52 0 36 -24 8 -30C-26 -34 -50 -8 -44 30Z', 478, 202, 0.8, -0.1);
      b.spine(line, { n: 56, w: [5, 12, 19, 24, 25, 23, 18, 15, 13, 11], up: [2, 7, 11, 12, 12, 9, 7, 6, 5, 4], under: [2, 7, 11, 12, 12, 9, 7, 6, 5, 4], lean: 0.6 });
      b.bone(498, 336, 520, 396, 30);
      b.paddle(518, 390, 1.45, 138, 34, 11);
      b.bone(496, 196, 510, 140, 30);
      b.paddle(508, 146, -1.75, 132, 34, 11);
      b.bone(266, 326, 244, 384, 27);
      b.paddle(246, 380, 2.0, 130, 31, 11);
      b.bone(262, 252, 228, 198, 27);
      b.paddle(231, 204, -2.25, 130, 31, 11);
      b.skull(
        {
          top: 'M-6 -14C10 -28 40 -30 66 -20C86 -14 100 -4 104 4C80 8 40 10 6 10C-6 6 -12 -4 -6 -14Z',
          jaw: 'M2 14C36 20 74 16 102 10C96 24 60 30 30 28C12 28 2 22 2 14Z',
          holes: [[48, -10, 8, 7], [18, -8, 10, 7], [72, -8, 4, 3]],
          teeth: [[38, 8, 102, 4, 12, 13], [40, 20, 98, 12, 11, -11]]
        },
        886, 130, 0.98, 0.06
      );
    }
  },
  parasaurolophus: {
    name: 'Parasaurolophus',
    a: 'a Parasaurolophus',
    when: 'About 76 to 73 million years ago, in North America',
    fact: 'It was about 9 metres long. The crest was a hollow tube, and it may have been used to make sound.',
    right: /\bpar+[ao]\W?s\w*l\w*|\bpar+as\w*|\bduck\W?bill\w*|\bhadros\w*/i,
    exact: /\bpar+[ao]\W?s\w*/i,
    close: 'it is one of the duck-bills',
    spots: [[300, 240], [470, 430], [560, 300], [120, 260], [670, 380], [710, 220], [860, 190], [690, 70]],
    draw(b) {
      b.far(() => {
        b.limb([[462, 268], [540, 350], [500, 440], [530, 494]], [28, 20, 15]);
        b.toes(530, 496, { n: 3, long: 34, w: 11, turn: 0.2, spread: 0.6, claw: 6 });
        b.limb([[668, 312], [712, 362], [740, 432]], [15, 12]);
        b.toes(740, 434, { n: 3, long: 24, w: 7, turn: 1, spread: 0.6, claw: 5 });
      });
      const back = b.spine([[40, 262], [180, 244], [330, 232], [470, 226], [580, 222], [680, 244], [742, 238], [786, 192], [808, 152]], {
        n: 50,
        w: [6, 13, 19, 24, 24, 21, 17, 15, 13],
        up: [8, 22, 34, 44, 40, 26, 12, 7, 4],
        under: [10, 24, 28, 0, 0, 0, 0, 0, 0]
      });
      b.ribs(back, 0.55, 0.76, 12, [80, 126, 142, 136, 112, 74], { w: 8.5, back: 0.28 });
      b.plate('M-72 -14C-40 -34 40 -36 80 -20C66 0 30 2 20 20L0 28L-14 14C-44 12 -76 4 -72 -14Z', 462, 238, 1);
      b.spike([[452, 262], [410, 306], [352, 330]], 13, 0.5);
      b.limb([[462, 266], [492, 372], [430, 446], [452, 506]], [33, 24, 17]);
      b.toes(452, 508, { n: 3, long: 40, w: 13, turn: 0.15, spread: 0.6, claw: 7 });
      b.plate('M-8 -44C8 -46 14 -28 12 -8L2 42L-14 40C-18 10 -18 -22 -8 -44Z', 662, 276, 1);
      b.limb([[660, 312], [668, 376], [700, 446]], [18, 13]);
      b.toes(700, 448, { n: 4, long: 26, w: 8, turn: 1, spread: 0.7, claw: 5 });
      b.skull(
        {
          jaw: 'M10 34C40 50 84 48 120 50C138 54 156 58 164 56C158 70 130 72 104 68C64 68 24 60 10 34Z',
          top: 'M-2 8C-30 -14 -80 -54 -148 -92C-158 -102 -148 -112 -134 -106C-74 -88 0 -58 40 -30C76 -14 118 2 146 26C158 36 170 46 168 54C150 52 132 40 106 40C70 42 34 38 14 32C2 26 -2 18 -2 8Z',
          holes: [[40, 4, 12, 11], [128, 28, 13, 5, 0.6], [10, 10, 6, 9, 0.4]],
          teeth: [[46, 42, 100, 42, 14, 7]],
          cracks: ['M-138 -98C-70 -66 -10 -28 26 -12']
        },
        808, 148, 0.98, 0.1
      );
    }
  },
  spinosaurus: {
    name: 'Spinosaurus',
    a: 'a Spinosaurus',
    when: '100 to 94 million years ago, in North Africa',
    fact: 'It could reach about 14 metres. The spines on its back were over a metre and a half tall.',
    right: /\bspin[aoe]\w*|\bspine lizard\b/i,
    spots: [[470, 430], [300, 270], [540, 320], [130, 290], [670, 350], [800, 240], [920, 250], [440, 110], [580, 90]],
    draw(b) {
      b.far(() => {
        b.limb([[420, 292], [490, 352], [452, 428], [490, 480]], [23, 17, 13]);
        b.toes(490, 482, { n: 4, long: 38, w: 9, turn: 0.2, spread: 0.7 });
        b.limb([[668, 312], [708, 366], [760, 392]], [17, 13]);
        b.toes(760, 392, { n: 3, long: 32, w: 7, turn: 0.6, spread: 0.7, claw: 17 });
      });
      const back = b.spine([[30, 300], [160, 268], [290, 262], [420, 262], [540, 250], [650, 246], [730, 238], [780, 196], [822, 178]], {
        n: 54,
        w: [6, 13, 19, 23, 24, 22, 19, 17, 15],
        up: [30, 46, 44, 60, 178, 172, 44, 14, 8],
        under: [14, 32, 30, 0, 0, 0, 0, 0, 0],
        lean: 0.06,
        thick: 0.36
      });
      b.ribs(back, 0.52, 0.8, 13, [64, 112, 128, 124, 104, 66], { w: 8.5, back: 0.32 });
      b.plate('M-56 -14C-28 -32 36 -32 58 -14C50 0 20 6 14 18L38 62L24 68L-4 28L-32 72L-46 66L-20 16C-44 12 -58 0 -56 -14Z', 418, 270, 0.95);
      b.limb([[414, 292], [452, 370], [394, 432], [424, 494]], [28, 20, 14]);
      b.toes(424, 496, { n: 4, long: 44, w: 10, turn: 0.15, spread: 0.7 });
      b.plate('M-8 -40C8 -42 14 -26 10 -6L0 42L-14 40C-18 12 -18 -20 -8 -40Z', 656, 288, 1);
      b.limb([[652, 326], [676, 392], [728, 422]], [22, 16]);
      b.toes(728, 422, { n: 3, long: 38, w: 9, turn: 0.7, spread: 0.7, claw: 22 });
      b.skull(
        {
          jaw: 'M8 22C30 36 70 30 110 32C140 36 166 34 178 28C182 40 172 50 156 50C110 52 60 54 28 44C14 38 6 32 8 22Z',
          top: 'M-10 -8C0 -34 30 -46 58 -38C84 -30 120 -16 156 -10C176 -8 188 2 184 14C176 24 160 18 146 12C120 6 92 14 66 14C42 14 28 18 12 24C-2 18 -14 6 -10 -8Z',
          holes: [[40, -20, 9, 9], [72, -12, 15, 8, 0.2], [104, -6, 5, 3], [10, -8, 7, 11, 0.2]],
          teeth: [[60, 14, 142, 11, 12, 13], [148, 14, 182, 17, 5, 15], [64, 34, 176, 32, 14, -11]]
        },
        824, 176, 1, 0.22
      );
    }
  },
  mammoth: {
    name: 'woolly mammoth',
    a: 'a woolly mammoth',
    when: 'In the last ice age, across Europe, Asia and North America',
    fact: 'It was about the size of an African elephant. People hunted it, and built huts from its bones.',
    right: /\bmam+[oau]th?s?\b|\bwool+y\b|\belephant\w*|\bmast[oa]don\w*/i,
    exact: /\bmam+[oau]th?s?\b|\bwool+y\b/i,
    close: 'it is in the elephant family',
    spots: [[420, 220], [300, 420], [560, 430], [200, 300], [500, 300], [640, 260], [730, 200], [860, 400]],
    draw(b) {
      b.far(() => {
        b.limb([[300, 280], [352, 382], [334, 476]], [30, 21]);
        b.toes(334, 482, { n: 4, long: 22, w: 11, turn: 0.6, spread: 0.9, claw: 0 });
        b.limb([[570, 300], [618, 390], [606, 480]], [30, 21]);
        b.toes(606, 484, { n: 4, long: 22, w: 11, turn: 0.6, spread: 0.9, claw: 0 });
      });
      b.spine([[176, 330], [196, 280], [236, 240]], { n: 14, w: [4, 8, 14] });
      const back = b.spine([[236, 240], [320, 192], [420, 158], [520, 140], [600, 146], [660, 158]], { n: 26, w: [16, 23, 26, 26, 24, 20], up: [10, 20, 30, 56, 66, 26], lean: 0.5 });
      b.ribs(back, 0.24, 0.86, 16, [120, 178, 210, 216, 200, 160], { w: 10, back: 0.2 });
      b.plate('M-54 -34C-30 -58 20 -56 46 -32C56 -8 40 14 22 24L30 54L10 60L-8 30C-36 24 -62 -4 -54 -34Z', 274, 256, 1.1, -0.35);
      b.limb([[280, 290], [306, 398], [276, 486]], [39, 27]);
      b.toes(276, 492, { n: 4, long: 26, w: 13, turn: 0.6, spread: 0.9, claw: 0 });
      b.plate('M-20 -76C10 -84 40 -50 38 -10L12 56L-12 54C-36 10 -44 -40 -20 -76Z', 556, 236, 1.1, -0.1);
      b.limb([[552, 300], [526, 396], [548, 488]], [38, 27]);
      b.toes(548, 494, { n: 4, long: 26, w: 13, turn: 0.6, spread: 0.9, claw: 0 });
      b.skull(
        {
          jaw: 'M8 84C30 110 64 120 96 116C112 124 124 134 128 128C126 108 108 96 88 92C62 90 34 78 20 66Z',
          top: 'M-14 30C-32 -10 -22 -66 14 -92C40 -104 66 -90 74 -58C82 -26 104 6 122 40C132 66 138 92 130 100C116 104 100 88 88 74C66 74 40 82 16 72C0 62 -8 48 -14 30Z',
          holes: [[76, 6, 12, 13, 0.3], [66, -36, 9, 13, 0.3], [18, 30, 10, 14, 0.5]],
          teeth: [[36, 78, 84, 82, 6, 12]]
        },
        686, 160, 1.12, 0
      );
      b.far(() => b.spike([[806, 262], [838, 362], [900, 420], [964, 398], [974, 330]], 24, 0.12));
      b.spike([[790, 262], [806, 384], [868, 466], [950, 456], [978, 382], [952, 332]], 28, 0.1);
    }
  },
  deer: {
    name: 'giant Irish deer',
    a: 'a giant Irish deer',
    when: 'Until about 12,000 years ago in most places',
    fact: 'The antlers were up to 3.5 metres across. Most of the good skeletons come from Irish bogs, though it lived all over Europe.',
    right: /\birish (?:elk|deer)\b|\bgiant (?:\w+ )?(?:deer|elk)\b|\bmegalo[cs]\w*|\bdeer\b|\belk\b|\bmoose\b|\bstag\b|\breindeer\b|\bcaribou\b/i,
    exact: /\birish (?:elk|deer)\b|\bgiant\b|\bmegalo[cs]\w*|\bdeer\b|\belk\b|\bstag\b/i,
    close: 'it is a deer',
    spots: [[420, 270], [350, 440], [560, 440], [270, 280], [560, 260], [650, 220], [760, 260], [820, 80], [560, 80]],
    draw(b) {
      const antler = flip => {
        const p = (x, y) => [706 + (x - 706) * flip, y];
        b.spike([p(716, 196), p(752, 160), p(800, 128)], 21, 0.8);
        for (const [x1, y1, x2, y2, x3, y3] of [
          [800, 130, 842, 130, 876, 102],
          [842, 120, 896, 104, 936, 68],
          [862, 96, 912, 70, 944, 26],
          [850, 76, 886, 44, 900, 4],
          [822, 72, 838, 38, 838, 2],
          [792, 84, 792, 50, 778, 20]
        ])
          b.spike([p(x1, y1), p(x2, y2), p(x3, y3)], 19, 0.1);
        const q = new Path2D();
        [[782, 140], [776, 100], [796, 70], [836, 60], [872, 72], [884, 98], [866, 124], [826, 144]].map(([x, y]) => p(x, y)).forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y)));
        q.closePath();
        b.fill(q);
        b.spike([p(734, 176), p(764, 180), p(788, 168)], 12, 0.1);
      };
      b.far(() => antler(-1));
      b.far(() => {
        b.limb([[316, 280], [366, 344], [338, 422], [356, 500]], [22, 16, 11]);
        b.limb([[356, 502], [374, 522]], [10]);
        b.limb([[580, 322], [606, 384], [592, 444], [598, 506]], [19, 14, 10]);
        b.limb([[598, 506], [616, 524]], [10]);
      });
      b.spine([[238, 268], [252, 246], [280, 232]], { n: 6, w: [5, 11] });
      const back = b.spine([[280, 232], [380, 218], [480, 216], [570, 212], [622, 222], [668, 206], [700, 204]], { n: 28, w: [15, 20, 21, 21, 19, 18, 16], up: [9, 15, 24, 58, 40, 10, 5], lean: 0.45 });
      b.ribs(back, 0.32, 0.72, 13, [78, 122, 144, 148, 136, 104], { w: 8, back: 0.24 });
      b.plate('M-46 -22C-20 -34 14 -24 34 -6C40 12 24 22 10 24L-2 38L-18 32C-40 20 -54 0 -46 -22Z', 292, 252, 1);
      b.limb([[298, 278], [336, 350], [288, 424], [300, 506]], [27, 19, 13]);
      b.limb([[300, 506], [322, 528]], [12]);
      b.plate('M-10 -56C12 -56 24 -30 18 -6L4 48L-12 46C-24 10 -26 -30 -10 -56Z', 572, 272, 1, -0.1);
      b.limb([[570, 322], [548, 386], [566, 448], [560, 510]], [24, 17, 12]);
      b.limb([[560, 510], [580, 530]], [12]);
      b.skull(
        {
          jaw: 'M6 26C20 52 50 56 90 60C118 66 142 74 152 72C150 60 120 52 92 46C60 40 32 34 22 20Z',
          top: 'M-8 -4C0 -26 28 -34 52 -20C80 -6 120 22 154 52C162 62 158 70 148 68C120 54 96 46 70 38C44 32 18 32 4 22C-6 16 -12 6 -8 -4Z',
          holes: [[44, 0, 11, 11], [126, 44, 14, 5, 0.65], [12, 6, 5, 8]],
          teeth: [[48, 34, 96, 48, 9, 8]]
        },
        702, 206, 1, 0.12
      );
      antler(1);
    }
  },
  sabretooth: {
    name: 'sabre-toothed cat',
    a: 'a sabre-toothed cat',
    when: 'From 2.5 million to about 10,000 years ago, in the Americas',
    fact: "This one is Smilodon. It was heavier built than a lion, and it isn't closely related to tigers.",
    right: /\bsab(?:re|er)\w*|\bsmil[oa]\w*|\bcat\b|\btiger\b|\blion\b|\bpanther\b|\bjaguar\b|\bleopard\b/i,
    exact: /\bsab(?:re|er)\w*|\bsmil[oa]\w*/i,
    close: 'it is a cat',
    spots: [[420, 260], [320, 420], [240, 260], [560, 420], [560, 260], [650, 220], [780, 160], [830, 280]],
    draw(b) {
      b.far(() => {
        b.limb([[310, 290], [386, 358], [346, 440], [370, 494]], [26, 19, 14]);
        b.toes(370, 496, { n: 4, long: 34, w: 9, turn: 0.15, spread: 0.5, claw: 9 });
        b.limb([[610, 320], [648, 396], [668, 474]], [27, 20]);
        b.toes(668, 480, { n: 4, long: 34, w: 10, turn: 0.15, spread: 0.5, claw: 10 });
      });
      b.spine([[176, 322], [206, 278], [262, 246]], { n: 10, w: [6, 14] });
      const back = b.spine([[262, 246], [360, 214], [470, 206], [570, 196], [640, 198], [700, 182], [742, 164]], { n: 28, w: [18, 24, 25, 24, 23, 22, 20], up: [9, 16, 18, 30, 26, 12, 6], lean: 0.4 });
      b.ribs(back, 0.32, 0.76, 13, [76, 124, 150, 154, 142, 108], { w: 8.5, back: 0.3 });
      b.plate('M-62 6C-60 -18 -30 -30 0 -28C30 -24 48 -8 42 6C30 16 14 14 4 26L-10 34L-26 22C-44 26 -62 22 -62 6Z', 302, 260, 1.05, -0.15);
      b.limb([[306, 284], [370, 372], [304, 444], [324, 502]], [33, 24, 17]);
      b.toes(324, 504, { n: 4, long: 40, w: 11, turn: 0.12, spread: 0.5, claw: 11 });
      b.plate('M-16 -62C10 -66 32 -36 26 -8L8 50L-14 48C-32 10 -34 -36 -16 -62Z', 600, 256, 1.05, -0.12);
      b.limb([[598, 316], [566, 402], [592, 484]], [36, 26]);
      b.toes(592, 490, { n: 4, long: 42, w: 13, turn: 0.12, spread: 0.55, claw: 13 });
      b.skull(
        {
          jaw: 'M16 48C24 82 50 96 86 98C116 102 138 106 148 96C146 80 126 78 104 74C76 72 50 66 36 40Z',
          top: 'M-18 10C-14 -30 26 -52 66 -46C104 -42 140 -22 152 4C158 22 150 34 138 38C116 40 96 38 78 44C58 58 38 60 22 48C0 44 -16 28 -18 10Z',
          holes: [[92, -6, 14, 15, 0.2], [140, 2, 7, 10, -0.3], [46, 10, 20, 11, 0.3]],
          teeth: [[70, 42, 106, 38, 4, 13], [112, 82, 146, 92, 5, -10]]
        },
        742, 160, 1.06, 0.08
      );
      b.far(() => b.spike([[892, 202], [896, 252], [876, 306]], 17, 0.08));
      b.spike([[874, 200], [876, 262], [846, 328]], 20, 0.08);
    }
  }
};
