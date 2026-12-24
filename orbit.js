// Draws dots on rings around a centre. The home screen, each area, each module and the AI team all use it.
'use strict';

const SVG = 'http://www.w3.org/2000/svg';
const short = (t, n = 30) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const overlap = (a, b) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

class Orbit {
  constructor(box, scene) {
    this.box = box;
    this.scene = scene;
    this.dots = new Map();
    box.innerHTML =
      '<svg><g class="stars"></g><g class="rings"></g><g class="lines"></g><g class="dots"></g><g class="centre"></g></svg>';
    this.svg = box.firstChild;
    this.part = name => this.svg.querySelector('.' + name);
    this.watch = new ResizeObserver(() => this.draw());
    this.watch.observe(box);
    this.draw();
  }
  update(scene) {
    this.scene = scene;
    this.draw();
  }
  draw() {
    const w = this.box.clientWidth,
      ht = this.box.clientHeight;
    if (!w || !ht) return;
    const { rings, margin = [0, 0, 0, 0] } = this.scene,
      n = rings.length;
    const left = margin[3],
      right = w - margin[1],
      top = margin[0] + 24,
      bottom = ht - margin[2] - 26;
    const cx = (left + right) / 2,
      cy = (top + bottom) / 2 + 6,
      side = w > 620 ? 84 : 40;
    const maxX = Math.min((right - left) / 2 - side, 440),
      maxY = (bottom - top) / 2 - 8,
      scale = n === 1 ? [0.82] : n === 2 ? [0.5, 1] : [0.42, 0.71, 1];
    Object.assign(this, {
      w,
      ht,
      cx,
      cy,
      left,
      right,
      font: w > 620 ? 15 : 13,
      rx: scale.map(k => k * maxX),
      ry: scale.map(k => k * maxY * (n === 3 && k < 0.5 ? 0.92 : 1))
    });
    this.place();
    this.drawSky();
    this.drawDots();
    this.drawLines();
    this.drawCentre();
  }
  // Try different starting angles for each ring and keep the one with the fewest label clashes
  place() {
    const { cx, cy, rx, ry, font } = this,
      mid = this.scene.centre.small ? [60, 30] : [92, 40];
    const taken = [
      [cx - mid[0], cy - mid[1], cx + mid[0], cy + mid[1]],
      ...ry.map(r => [cx - 46, cy + r, cx + 46, cy + r + 24])
    ];
    this.scene.rings.forEach((ring, r) => {
      let best = null;
      const count = ring.items.length;
      for (let s = 0; s < 48 && count; s++) {
        const spots = ring.items.map((item, i) => {
          const a = (i / count + s / 48 / Math.min(count, 3)) * Math.PI * 2 + 3.5,
            x = cx + rx[r] * Math.cos(a),
            y = cy + ry[r] * Math.sin(a);
          const size = item.size || (r < 2 ? 8 : 6),
            half = short(item.title).length * font * 0.27 + 5;
          return { item, x, y, size, box: [x - half, y - size * 2.3 - font - 8, x + half, y + size * 2] };
        });
        let cost = 0;
        spots.forEach((p, i) => {
          taken.concat(spots.slice(i + 1).map(q => q.box)).forEach(t => {
            cost += overlap(p.box, t);
          });
          cost +=
            60 *
            (Math.max(0, this.left + 4 - p.box[0]) +
              Math.max(0, p.box[2] - this.right) +
              Math.max(0, 2 - p.box[1]));
          (this.scene.avoid ? this.scene.avoid(this.w, this.ht) : []).forEach(t => {
            cost += overlap(p.box, t);
          });
        });
        if (!best || cost < best.cost) best = { cost, spots };
      }
      if (best)
        best.spots.forEach(p => {
          Object.assign(p.item, { x: p.x, y: p.y, size: p.size, ring: r });
          taken.push(p.box);
        });
    });
    this.items = this.scene.rings.flatMap(r => r.items);
  }
  drawSky() {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.part('stars').innerHTML = Array.from(
      { length: 130 },
      () =>
        `<circle cx="${rand() * this.w}" cy="${rand() * this.ht}" r="${0.4 + rand() * 0.8}" opacity="${0.1 + rand() * 0.35}"/>`
    ).join('');
    this.part('rings').innerHTML = this.scene.rings
      .map(
        (ring, i) =>
          `<ellipse cx="${this.cx}" cy="${this.cy}" rx="${this.rx[i]}" ry="${this.ry[i]}" opacity="${0.95 - i * 0.2}"/><text x="${this.cx}" y="${this.cy + this.ry[i] + 18}">${escapeHtml(ring.name || '')}</text>`
      )
      .join('');
  }
  drawDots() {
    const old = new Map(this.dots);
    this.dots.clear();
    for (const item of this.items) {
      const key = item.key || item.title;
      let dot = old.get(key);
      old.delete(key);
      if (!dot) {
        dot = document.createElementNS(SVG, 'g');
        dot.setAttribute('role', 'button');
        dot.setAttribute('tabindex', 0);
        dot.dataset.key = key;
        dot.innerHTML =
          '<circle class="hit" r="26"/><circle class="glow"/><circle class="core"/><circle class="halo"/><text></text>';
        this.part('dots').append(dot);
      }
      this.dots.set(key, dot);
      const tap = () => (item.dive === false ? item.open() : this.dive(item));
      dot.onclick = tap;
      dot.onkeydown = e => {
        if (e.key === 'Enter') tap();
      };
      dot.setAttribute(
        'class',
        `dot ${item.kind || ''}${item.first ? ' top' : ''}${item.ring < 2 ? ' near' : ''}`
      );
      dot.setAttribute('aria-label', item.label || item.title);
      dot.style.transform = `translate(${item.x}px, ${item.y}px)`;
      [
        ['glow', 2.2],
        ['core', 1],
        ['halo', 2]
      ].forEach(([c, k]) => dot.querySelector('.' + c).setAttribute('r', item.size * k));
      const text = dot.querySelector('text');
      text.textContent = short(item.title);
      text.setAttribute('y', -item.size * 2.2 - 7);
      text.style.fontSize = this.font + 'px';
    }
    old.forEach(dot => {
      dot.classList.add('gone');
      setTimeout(() => dot.remove(), 900);
    });
  }
  drawLines() {
    const { cx, cy } = this;
    this.part('lines').innerHTML = (this.scene.links || [])
      .map(([a, b]) => {
        const mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2;
        if (
          Math.hypot((mx - cx) / 130, (my - cy) / 60) < 1 ||
          Math.hypot(a.x - b.x, a.y - b.y) > this.w * 0.42
        )
          return '';
        return `<path d="M${a.x} ${a.y}Q${mx + (mx - cx) * 0.14} ${my + (my - cy) * 0.14} ${b.x} ${b.y}"/>`;
      })
      .join('');
  }
  drawCentre() {
    const { title, progress, open, clock } = this.scene.centre,
      g = this.part('centre'),
      lines = [''];
    title.split(' ').forEach(word => {
      const i = lines.length - 1;
      if (lines[i] && (lines[i] + ' ' + word).length > 13) lines.push(word);
      else lines[i] = (lines[i] + ' ' + word).trim();
    });
    g.innerHTML = clock
      ? `<text id="clock" class="clock" x="${this.cx}" y="${this.cy + 19}">${$('clock') ? $('clock').textContent : ''}</text>`
      : lines
          .slice(0, 4)
          .map(
            (l, i) =>
              `<text class="name" x="${this.cx}" y="${this.cy + 8 + (i - (Math.min(lines.length, 4) - 1) / 2) * 27}">${escapeHtml(l)}</text>`
          )
          .join('') +
        (progress === undefined
          ? ''
          : `<ellipse class="done" pathLength="100" stroke-dasharray="${progress * 100} 100" cx="${this.cx}" cy="${this.cy}" rx="${this.rx[0]}" ry="${this.ry[0]}"/>`);
    g.classList.toggle('tap', !!open);
    g.classList.toggle('on', !!this.scene.centre.on);
    g.onclick = open || null;
  }
  // Fly towards the dot, then open it
  dive(item) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return item.open();
    this.svg.style.transformOrigin = `${item.x}px ${item.y}px`;
    this.svg.classList.add('zoom');
    setTimeout(item.open, 320);
  }
  stop() {
    this.watch.disconnect();
  }
}
