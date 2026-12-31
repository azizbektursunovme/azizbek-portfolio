import { MARK } from "@/lib/mark";

/*
 * What happens to the pointer before the entrance: it grows legs, weaves a web
 * over the whole screen and pulls three sites into it. When it is touched, or
 * at the end by itself, the legs fold up and it is a pointer again, clicks, and
 * the web flies past. Drawn flat, in a worker (worker.ts), so the worlds that
 * are being built meanwhile on the main thread cannot hold it up.
 * All measures are those of a picture 960 by 540, or 440 by 790 when upright; 0 0 is its middle.
 */
type Point = [number, number];
type Ink = OffscreenCanvasRenderingContext2D;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const io = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where the pointer stands before anything moves; intro.module.css puts it there first. */
export const START = { wide: [-250, 12], tall: [-104, -92] } as const;
export const upright = (w: number, h: number) => w / h < 0.8;
/** Pixels to one of its measures. */
export const unit = (w: number, h: number) => (upright(w, h) ? Math.min(w / 440, h / 790) : Math.min(w / 960, h / 540));

/** The web is spun all the way round between these; then the sites come. In seconds. */
const SPIN = [1.95, 3.35], FLY = 0.42, CARDS = [3.75, 4.35, 4.95], ALONE = 7.1;
const RAYS = 16, RINGS = 8, REACH = 330, FIRST = -1.9;
/** From the touch until nothing of it is left. */
export const GONE = 1.05;
const CARD = { w: 232, h: 145, pad: 60 };
/** The pointer's own direction, from its middle to its tip. */
const POINTS = Math.atan2(0.5 - 150, 2.4 - 105);
/** Where a foot stands around the body, and which of them step together. */
const REST = [30, 66, 108, 148].flatMap((d, i) => [-1, 1].map((s) => ({ a: ((d * Math.PI) / 180) * s, r: [115, 109, 109, 116][i], s, i, group: (i + (s > 0 ? 1 : 0)) % 2 })));

const PLACES = {
  wide: [{ x: -262, y: -112, a: -0.09, from: [-1, -0.2] }, { x: 254, y: -88, a: 0.07, from: [1, -0.45] }, { x: -16, y: 168, a: -0.04, from: [0.1, 1] }],
  tall: [{ x: -84, y: -248, a: -0.09, from: [-1, -0.6] }, { x: 84, y: 170, a: 0.07, from: [1, 0.2] }, { x: -76, y: 306, a: -0.05, from: [-0.3, 1] }],
};
type Card = { x: number; y: number; a: number; from: Point; t: number; sprite?: OffscreenCanvas; came: number };

export class Spider {
  /** Seconds on its own clock; a little before 0 the pointer only stands there. */
  private t = -0.75;
  private left = Infinity;
  private wide: boolean;
  private start: Point;
  private angles: number[] = [];
  private nodes: Point[] = [];
  private far: number[] = [];
  private dx = new Float32Array(RAYS * RINGS);
  private dy = this.dx.slice();
  private vx = this.dx.slice();
  private vy = this.dx.slice();
  private cards: Card[];
  private x: number; private y: number; private h = POINTS; private sx = 0; private sy = 0;
  private feet: { x: number; y: number; k: number; fx: number; fy: number; tx: number; ty: number }[];
  private hit = new Set<Card>();
  /** The finished web, drawn once and shown again for as long as it hangs still. */
  private layer?: OffscreenCanvas;
  private kept = false;
  private a = new Path2D(MARK.a); private f = new Path2D(MARK.t); private whole = new Path2D(MARK.whole);

  constructor(private g: Ink, private w: number, private hh: number, private dpr: number) {
    this.wide = !upright(w, hh);
    const s = unit(w, hh), hw = w / 2 / s, h2 = hh / 2 / s;
    this.start = [...START[this.wide ? "wide" : "tall"]];
    [this.x, this.y] = this.start;
    let n = 33;
    const r = () => { n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff; return n / 0x7fffffff; };
    for (let i = 0; i < RAYS; i++) {
      const a = ((i + (r() - 0.5) * 0.45) / RAYS) * Math.PI * 2;
      this.angles.push(a);
      // Every thread ends beyond the edge of the screen.
      this.far.push(Math.hypot(hw, h2) + 60 + r() * 60);
      for (let j = 0; j < RINGS; j++) { const q = REACH * (0.13 + 0.87 * Math.pow(j / (RINGS - 1), 1.12)) * (1 + (r() - 0.5) * 0.09); this.nodes.push([Math.cos(a) * q, Math.sin(a) * q]); }
    }
    this.cards = PLACES[this.wide ? "wide" : "tall"].map((c, i) => ({ ...c, from: [c.from[0] * (hw + 190), c.from[1] * (h2 + 150)], t: CARDS[i], came: 0 }));
    this.feet = REST.map((q) => ({ x: this.x + Math.cos(this.h + q.a) * q.r, y: this.y + Math.sin(this.h + q.a) * q.r, k: 1, fx: 0, fy: 0, tx: 0, ty: 0 }));
  }

  /** Hand over the picture of a site. Its shadow is worked out once: blurring it anew in every frame is too much for a phone. */
  picture(i: number, img: ImageBitmap) {
    const { w, h, pad } = CARD, s = Math.min(3, unit(this.w, this.hh) * this.dpr * 1.05), c = new OffscreenCanvas((w + pad * 2) * s, (h + pad * 2) * s), g = c.getContext("2d")!;
    g.scale(s, s);
    g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 34 * s; g.shadowOffsetY = 16 * s;
    g.fillStyle = "#111"; g.fillRect(pad, pad, w, h);
    g.shadowColor = "transparent"; g.imageSmoothingQuality = "high"; g.drawImage(img, pad, pad, w, h);
    this.cards[i].sprite = c;
    img.close();
  }
  /** Fewer pixels, for a device that does not keep up. */
  lighter(dpr: number) { this.dpr = dpr; this.kept = false; this.layer = undefined; }
  /** Enough: a pointer again, a click, and out. */
  leave() { if (this.left === Infinity) this.left = this.t; }
  /** It has begun to leave, on being asked or by itself. */
  get leaving() { return this.t >= this.left; }
  get over() { return this.t > this.left + GONE; }

  private at(i: number, j: number): Point { const k = ((i + RAYS) % RAYS) * RINGS + j, p = this.nodes[k]; return [p[0] + this.dx[k], p[1] + this.dy[k]]; }
  private spun(t: number) { return (t < SPIN[0] ? 0 : io(SPIN[0] - 0.12, SPIN[1] + 0.1, t)) * Math.PI * 2.02; }

  /** Where it wants to be. */
  private goal(t: number): Point {
    const { start } = this, end = SPIN[1];
    if (t < 1.4) { const k = io(1, 1.4, t); return [start[0] * (1 - k), start[1] * (1 - k)]; }
    if (t < 1.75) return [0, 0];
    if (t < end + 0.28) { const r = (this.wide ? 205 : 168) * ss(1.72, 1.98, t) * (1 - ss(end, end + 0.28, t)), a = FIRST + this.spun(t); return [Math.cos(a) * r, Math.sin(a) * r * (this.wide ? 0.92 : 1.12)]; }
    // A pull at the thread throws it back a little.
    let x = 0, y = 0;
    for (const c of this.cards) { const d = t > c.t ? Math.exp((c.t - t) * 9) * 26 : 0, l = Math.hypot(c.x, c.y); x -= (c.x / l) * d; y -= (c.y / l) * d; }
    const idle = ss(5.7, 6.1, t);
    return [x + Math.sin(t * 2.1) * 3 * idle, y + Math.sin(t * 3.3) * 4 * idle];
  }

  private push(px: number, py: number, fx: number, fy: number, rad: number) {
    for (let i = 0; i < RAYS; i++) for (let j = 0; j < RINGS; j++) { const p = this.at(i, j), k = Math.exp(-((p[0] - px) ** 2 + (p[1] - py) ** 2) / (rad * rad)), n = i * RINGS + j; this.vx[n] += fx * k; this.vy[n] += fy * k; }
  }

  private step(dt: number) {
    this.t += dt;
    const { t, cards, feet, dx, dy, vx, vy } = this, out = this.leaving, ox = this.x, oy = this.y;
    if (t > ALONE) this.leave();
    if (!out) [this.x, this.y] = this.goal(t);
    this.sx = lerp(this.sx, (this.x - ox) / dt, 0.2); this.sy = lerp(this.sy, (this.y - oy) / dt, 0.2);
    const speed = Math.hypot(this.sx, this.sy), card = cards.find((c) => t > c.t - 0.22 && t < c.t + FLY);
    const want = out || t < 1 || t > 5.7 ? POINTS : card ? Math.atan2(card.y, card.x) : speed > 60 ? Math.atan2(this.sy, this.sx) : this.h;
    this.h += turn(want - this.h) * (out ? 0.16 : speed > 300 ? 0.14 : 0.09);
    feet.forEach((f, i) => {
      const r = REST[i], tx = this.x + Math.cos(this.h + r.a) * r.r + this.sx * 0.075, ty = this.y + Math.sin(this.h + r.a) * r.r + this.sy * 0.075;
      if (f.k < 1) {
        f.k = Math.min(1, f.k + dt / 0.085);
        const e = f.k * f.k * (3 - 2 * f.k);
        f.tx = lerp(f.tx, tx, 0.3); f.ty = lerp(f.ty, ty, 0.3); f.x = lerp(f.fx, f.tx, e); f.y = lerp(f.fy, f.ty, e);
      } else {
        const d = Math.hypot(tx - f.x, ty - f.y), busy = feet.some((o, n) => o.k < 0.55 && REST[n].group !== r.group);
        if (d > 20 + speed * 0.03 && (!busy || d > 105)) { f.k = 0; f.fx = f.x; f.fy = f.y; f.tx = tx; f.ty = ty; }
      }
    });
    for (const c of cards) if (t > c.t + FLY && !this.hit.has(c)) { this.hit.add(c); const l = Math.hypot(c.from[0] - c.x, c.from[1] - c.y); this.push(c.x, c.y, ((c.x - c.from[0]) / l) * 620, ((c.y - c.from[1]) / l) * 620, 150); }
    if (t > 1.9 && !out && speed > 40) this.push(this.x, this.y, 0, 14 * Math.min(1, speed / 300), 70);
    if (t > 1.4 && t < 1.42) this.push(0, 0, 240, -200, 120);
    for (let i = 0; i < RAYS; i++) for (let j = 0; j < RINGS; j++) {
      const n = i * RINGS + j, a = ((i + 1) % RAYS) * RINGS + j, b = ((i + RAYS - 1) % RAYS) * RINGS + j, c = j ? n - 1 : n, d = j < RINGS - 1 ? n + 1 : n;
      vx[n] = (vx[n] + (-dx[n] * 160 + (dx[a] + dx[b] + dx[c] + dx[d] - 4 * dx[n]) * 260) * dt) * 0.968;
      vy[n] = (vy[n] + (-dy[n] * 160 + (dy[a] + dy[b] + dy[c] + dy[d] - 4 * dy[n]) * 260) * dt) * 0.968;
    }
    for (let n = 0; n < dx.length; n++) { dx[n] += vx[n] * dt; dy[n] += vy[n] * dt; }
  }

  /**
   * A thread: a wide faint line under a thin one. `hot`: just spun, nearly white. While the whole web swings it goes
   * without the wide one, which costs more than all the rest of the picture.
   */
  private thread(p: Path2D, a: number, hot = 0, wide = 1) {
    if (a <= 0) return;
    const { g } = this;
    if (wide > 0) { g.strokeStyle = `rgba(229,50,45,${0.13 * a * wide})`; g.lineWidth = 7; g.stroke(p); }
    g.strokeStyle = hot ? `rgba(255,${(120 + 110 * hot) | 0},${(110 + 110 * hot) | 0},${a})` : `rgba(236,66,58,${a})`; g.lineWidth = 1.3 + hot; g.stroke(p);
  }
  private line(...pts: Point[]) { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); return p; }

  /** Nothing in it moves any more, or too little to be seen. */
  private get hangs() { return this.t > SPIN[1] + 1.2 && this.dx.every((d, i) => Math.abs(d) < 0.3 && Math.abs(this.dy[i]) < 0.3 && Math.abs(this.vx[i]) + Math.abs(this.vy[i]) < 4); }
  private web(t: number) {
    const out = this.leaving;
    if (!out && !this.hangs) { this.kept = false; return this.weave(t); }
    const { w, hh, dpr } = this, s = unit(w, hh);
    if (!this.kept) {
      const g = this.g, c = (this.layer ??= new OffscreenCanvas(Math.round(w * dpr), Math.round(hh * dpr))), on = c.getContext("2d")!;
      on.setTransform(1, 0, 0, 1, 0, 0);
      on.clearRect(0, 0, c.width, c.height);
      on.setTransform(s * dpr, 0, 0, s * dpr, c.width / 2, c.height / 2);
      this.g = on;
      this.weave(t);
      this.g = g;
      this.kept = true;
    }
    this.g.drawImage(this.layer!, -w / 2 / s, -hh / 2 / s, w / s, hh / s);
  }
  private weave(t: number) {
    const spun = this.spun(t), all = new Path2D();
    for (let i = 0; i < RAYS; i++) {
      const from = 1.38 + (((i * 7) % RAYS) / RAYS) * 0.42, k = 1 - Math.pow(1 - clamp((t - from) / 0.22), 3);
      if (k <= 0) continue;
      const end: Point = [Math.cos(this.angles[i]) * this.far[i], Math.sin(this.angles[i]) * this.far[i]];
      if (k < 1) this.thread(this.line([0, 0], [end[0] * k, end[1] * k]), 1, 1);
      else { all.moveTo(0, 0); for (let j = 0; j < RINGS; j++) all.lineTo(...this.at(i, j)); all.lineTo(...end); }
    }
    if (t > SPIN[0] - 0.1) for (let i = 0; i < RAYS; i++) {
      const tau = Math.PI * 2, a = (((this.angles[i] - FIRST) % tau) + tau) % tau;
      let b = this.angles[(i + 1) % RAYS] - this.angles[i];
      if (b < 0) b += tau;
      const k = clamp((spun - a) / b), hot = t < SPIN[1] + 0.3 ? Math.exp(-Math.max(0, spun - a - b) * 2.2) : 0;
      if (k <= 0) continue;
      const to = hot > 0.05 ? new Path2D() : all;
      for (let j = 0; j < RINGS; j++) {
        const p = this.at(i, j), e = this.at(i + 1, j);
        // One curve sagging towards the middle; as far along it as it is spun.
        const mx = (p[0] + e[0]) * 0.37, my = (p[1] + e[1]) * 0.37, qx = lerp(p[0], mx, k), qy = lerp(p[1], my, k);
        to.moveTo(...p);
        to.quadraticCurveTo(qx, qy, lerp(qx, lerp(mx, e[0], k), k), lerp(qy, lerp(my, e[1], k), k));
      }
      if (to !== all) this.thread(to, 0.8, hot);
    }
    this.thread(all, 0.9, 0, 0);
  }

  private site(c: Card, t: number) {
    const s = clamp((t - (c.t - 0.22)) / 0.2);
    if (s <= 0) return;
    const { g } = this, k = clamp((t - c.t) / FLY), e = 1 - Math.pow(1 - k, 2.4), rest = t - c.t - FLY;
    let x = lerp(c.from[0], c.x, e), y = lerp(c.from[1], c.y, e), a = c.a + (1 - e) * 1.6;
    if (rest >= 0) {
      // Hangs in the web, and moves with it.
      let bx = 0, by = 0, n = 0;
      this.nodes.forEach((p, i) => { if (Math.hypot(p[0] - c.x, p[1] - c.y) < 90) { bx += this.dx[i]; by += this.dy[i]; n++; } });
      if (n) { x += bx / n; y += by / n; }
      a += Math.exp(-rest * 5) * Math.sin(rest * 26) * 0.05;
    }
    const pull = 1 - ss(FLY, FLY + 0.35, t - c.t);
    if (pull > 0) this.thread(this.line([this.x, this.y], t < c.t ? [lerp(this.x, c.from[0], s), lerp(this.y, c.from[1], s)] : [x, y]), pull, 1);
    if (t < c.t) return;
    g.save(); g.translate(x, y); g.rotate(a);
    if (c.sprite) { const { w, h, pad } = CARD; g.drawImage(c.sprite, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2); }
    else { g.fillStyle = "#1a1210"; g.fillRect(-CARD.w / 2, -CARD.h / 2, CARD.w, CARD.h); }
    g.restore();
    const tied = ss(0, 0.3, rest);
    if (!tied) return;
    const p = new Path2D(), co = Math.cos(a), si = Math.sin(a);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = (sx * CARD.w) / 2, ly = (sy * CARD.h) / 2, px = x + co * lx - si * ly, py = y + si * lx + co * ly;
      for (const [u, v] of [[1, 0.25], [0.55, 0.9], [0.2, 1.3]]) { p.moveTo(px - sx * 16, py - sy * 12); p.lineTo(px + sx * 46 * u * tied, py + sy * 34 * v * tied); }
    }
    this.thread(p, 0.75 * tied);
  }

  private limb(ax: number, ay: number, bx: number, by: number, w0: number, w1: number) {
    const { g } = this, l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l;
    g.beginPath(); g.moveTo(ax + nx * w0, ay + ny * w0); g.lineTo(bx + nx * w1, by + ny * w1); g.lineTo(bx - nx * w1, by - ny * w1); g.lineTo(ax - nx * w0, ay - ny * w0); g.closePath(); g.fill();
  }
  private body(legs: number, size: number, press: number) {
    const { g, x, y, h } = this, co = Math.cos(h), si = Math.sin(h), z = size / 74;
    for (const dark of [true, false]) {
      if (legs > 0.02) REST.forEach((r, i) => {
        const f = this.feet[i], lift = f.k < 1 ? Math.sin(f.k * Math.PI) * 10 : 0, al = [20, 8, -5, -17][r.i] * z, hx = x + co * al - si * r.s * 7 * z, hy = y + si * al + co * r.s * 7 * z, L1 = 50 * legs + 1, L2 = 68 * legs + 1;
        let fx = lerp(hx, f.x, legs), fy = lerp(hy, f.y, legs) - lift;
        const d = Math.hypot(fx - hx, fy - hy) || 1, D = Math.min(d, L1 + L2 - 1);
        fx = hx + ((fx - hx) * D) / d; fy = hy + ((fy - hy) * D) / d;
        const an = Math.atan2(fy - hy, fx - hx) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)) * (r.i < 2 ? r.s : -r.s), kx = hx + Math.cos(an) * L1, ky = hy + Math.sin(an) * L1 - 5 * legs, o = dark ? 1 : 0;
        g.fillStyle = dark ? "rgba(5,2,2,.5)" : "#ececea";
        this.limb(hx + o * 5.4, hy + o * 7.8, kx + o * 11.7, ky + o * 16.9, 3.9, 2.4);
        this.limb(kx + o * 11.7, ky + o * 16.9, fx + o * 1.8, fy + o * 2.6, 2.4, 0.5);
        if (dark) return;
        g.fillStyle = "#e5322d"; g.beginPath(); g.arc(kx, ky, 3.2, 0, 7); g.fill();
        this.limb(lerp(kx, fx, 0.62), lerp(ky, fy, 0.62), fx, fy, 1.6, 0.5);
      });
      const s = (size / MARK.height) * 1.12 * (1 - 0.2 * press);
      g.save(); g.translate(x + (dark ? 9 : 0), y + (dark ? 12 : 0)); g.rotate(h - POINTS); g.scale(s, s); g.translate(-105, -150);
      if (dark) { g.fillStyle = "rgba(5,2,2,.55)"; g.fill(this.whole); }
      else { g.lineJoin = "round"; g.strokeStyle = g.fillStyle = "#0d0c0b"; g.lineWidth = 26; g.stroke(this.whole); g.fill(this.whole); g.fillStyle = "#ececea"; g.fill(this.a); g.fillStyle = "#e5322d"; g.fill(this.f); }
      g.restore();
    }
  }

  /** The next picture, so many seconds after the last. */
  draw(dt: number) {
    for (let n = Math.max(1, Math.round(dt * 120)), i = 0; i < n; i++) this.step(dt / n);
    const { g, t } = this, s = unit(this.w, this.hh) * this.dpr, e = t - this.left, mx = (this.w * this.dpr) / 2, my = (this.hh * this.dpr) / 2;
    const zoom = e > 0 ? 1 + 4 * Math.pow(ss(0.42, GONE, e), 2) : 1, fade = e > 0 ? 1 - ss(0.55, GONE - 0.08, e) : 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, mx * 2, my * 2);
    if (fade <= 0) return;
    g.globalAlpha = fade;
    // The web grows out of the point it was clicked at.
    g.setTransform(s * zoom, 0, 0, s * zoom, mx + this.x * s * (1 - zoom), my + this.y * s * (1 - zoom));
    if (t > 1.3) this.web(t);
    if (t > 1 && t < 1.5) this.thread(this.line(this.start, [this.x, this.y]), 1 - ss(1.4, 1.5, t), 1);
    for (const c of this.cards) this.site(c, t);
    g.setTransform(s, 0, 0, s, mx, my);
    const k = clamp((Math.min(t, this.left) - 0.5) / 0.4), grown = k <= 0 ? 0 : 1 - Math.pow(2, -9 * k) * Math.sin((k * 9 - 0.75) * 2.1);
    this.body(clamp(grown, 0, 1.15) * (1 - io(0, 0.34, e)), lerp(74, 118, 1 - io(0.6, 1.1, Math.min(t, this.left))), ss(0.34, 0.42, e) * (1 - ss(0.46, 0.6, e)));
    g.globalAlpha = 1;
  }
}
