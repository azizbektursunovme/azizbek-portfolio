import { ROOM_EYE, clamp, damp, lerp } from "./util";

/*
 * Somebody walking about in the workshop. Speed, step length and the way the
 * head moves follow what people do: about two steps a second at an easy pace,
 * longer and quicker ones the faster they go, half a second to get going and a
 * little less to stop. Furniture is walked around; a chair on castors gives
 * way when it is bumped into, and can be sat in: then it turns with the visitor
 * until they walk off. Plain numbers in metres, seconds and radians, so
 * it is unit-tested without a scene. Yaw 0 looks along -z, toward the window;
 * positive turns left.
 */
export type Obstacle = { x: number; z: number } & ({ w: number; d: number; r?: undefined } | { r: number });
/** Something on wheels: it moves when walked into, and rolls on for a bit. */
export interface Roller { x: number; z: number; r: number; yaw: number; vx: number; vz: number; spin: number; /** How hard it was just bumped, m/s; whoever plays the sound clears it. */ bump?: number }
export interface Spot { x: number; z: number; yaw?: number; pitch?: number }

/** Half a shoulder's width kept from everything. */
export const BODY = 0.26;
/** Eyes of someone 1.76 m tall. */
export const EYES = ROOM_EYE;
const EASY = 1.42, BRISK = 1.95, RUN = 2.9;
const TURN = Math.PI * 2;
const wrap = (a: number) => a - TURN * Math.round(a / TURN);
const CELL = 0.14;
/** This close to the place the feet turn toward what is to be looked at. */
const LAST = 0.75;
/** How much lower the eyes are of somebody sitting, and how long sitting down takes. */
const LOW = 0.45, SIT = 1.25, RISE = 0.85;

export class Stroll {
  x: number;
  z: number;
  yaw = 0;
  pitch = 0;
  /** What the step does to the head: up, sideways, lean, nod. */
  head = { y: 0, x: 0, roll: 0, nod: 0 };
  /** Where the pointer meets the floor, for the marker. */
  spot: { x: number; z: number } | null = null;
  goal: Spot | null = null;
  /** Speed over the floor now. */
  speed = 0;
  /** Which part of the stride, 0..1; the left heel lands at 0, the right one at a half. */
  stride = 0;
  private toYaw = 0;
  private toPitch = 0;
  private spin = 0;
  private roll = 0;
  private vx = 0;
  private vz = 0;
  /** How much of the full step shows in the head. */
  private gait = 0;
  private breath = 0;
  private stuck = 0;
  private route: { x: number; z: number }[] = [];
  private arrive?: () => void;
  /** Walking to a tapped place, the head turns there by itself until the visitor turns it. */
  private lead = false;
  private held = new Set<string>();
  private sx = 0;
  private sy = 0;
  /** The chair they sit in, or are getting into or out of. */
  seat: Roller | null = null;
  /** 0 on their feet, 1 seated. */
  private sat = 0;
  private rising = false;
  /** How far down they were when they began to get up. */
  private from = 1;
  /** Where the move into or out of the chair began, and where it leads. */
  private was = { x: 0, z: 0, yaw: 0, pitch: 0 };
  private to = { x: 0, z: 0, yaw: 0, pitch: 0 };
  private next?: () => void;

  constructor(private start: { x: number; z: number; pitch: number }, private room: { x: number; near: number; far: number }, private things: Obstacle[], readonly rollers: Roller[] = [], private calm = false) {
    this.x = start.x;
    this.z = start.z;
    this.pitch = this.toPitch = start.pitch;
  }

  /** Back to where the visitor came in. */
  reset() {
    this.x = this.start.x;
    this.z = this.start.z;
    this.yaw = this.toYaw = 0;
    this.pitch = this.toPitch = this.start.pitch;
    this.spin = this.roll = this.vx = this.vz = this.speed = this.gait = 0;
    this.head = { y: 0, x: 0, roll: 0, nod: 0 };
    this.halt();
    this.spot = null;
    this.seat = null;
    this.sat = 0;
    this.rising = false;
    this.next = undefined;
    this.letGo();
  }

  /** How far the eyes are below those of somebody standing. */
  get low() { const k = this.sat; return LOW * k * k * (3 - 2 * k); }
  /** Settled in the chair, not on the way into or out of it. */
  get seated() { return this.seat !== null && !this.rising && this.sat >= 1; }
  /** Turns round in front of the chair and sits down in it. Its back is at its own -z. */
  sit(r: Roller) {
    if (this.seat) return;
    this.halt();
    this.letGo();
    this.vx = this.vz = this.roll = this.spin = this.speed = 0;
    r.vx = r.vz = r.spin = 0;
    this.seat = r;
    this.was = { x: this.x, z: this.z, yaw: this.yaw, pitch: this.pitch };
    this.to = { x: r.x, z: r.z, yaw: this.yaw + wrap(r.yaw + Math.PI - this.yaw), pitch: -0.06 };
    if (this.calm) { this.sat = 1; this.x = r.x; this.z = r.z; this.yaw = this.toYaw = this.to.yaw; this.pitch = this.toPitch = this.to.pitch; this.was = { ...this.to }; }
  }
  /** Up again and a step forward; `then` runs once they stand. */
  rise(then?: () => void) {
    if (!this.seat) return;
    if (then) this.next = then;
    if (this.rising) return;
    this.rising = true;
    this.from = this.sat || 1;
    this.spin = 0;
    // The side they face, or whichever one has room to stand.
    let best = this.free(this.x, this.z), off = Infinity;
    // Half-way down: back up where they are. Settled: a step off the chair.
    for (let i = 0; i < (this.sat < 1 ? 0 : 12); i++) {
      const a = this.yaw + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 6, d = this.seat.r + BODY + 0.03;
      const x = this.seat.x - Math.sin(a) * d, z = this.seat.z - Math.cos(a) * d, f = this.free(x, z), miss = Math.hypot(f.x - x, f.z - z) + i * 0.01 + (this.clear(f.x, f.z) ? 0 : 9);
      if (miss < off) { off = miss; best = f; }
    }
    this.was = { x: this.x, z: this.z, yaw: this.yaw, pitch: this.pitch };
    this.to = { ...best, yaw: this.yaw, pitch: this.pitch };
    if (this.calm) this.sat = 0;
  }
  /** In the chair: it turns with them, and rolls nowhere. */
  private rest(dt: number, turn: number, up: boolean) {
    const r = this.seat!, was = this.sat;
    this.sat = clamp(this.sat + (this.rising ? -dt / RISE : dt / SIT));
    const k = this.rising ? 1 - this.sat / this.from : this.sat, e = k * k * (3 - 2 * k);
    // The feet get there first, then comes the turn; looking about is free from the start.
    this.x = lerp(this.was.x, this.to.x, e);
    this.z = lerp(this.was.z, this.to.z, e);
    if (!this.rising && was < 1) {
      const t = clamp(k / 0.85), a = t * t * (3 - 2 * t);
      this.yaw = this.toYaw = lerp(this.was.yaw, this.to.yaw, a);
      this.pitch = this.toPitch = lerp(this.was.pitch, this.to.pitch, a);
    } else {
      this.toYaw += (this.spin + turn * 1.9) * dt;
      // A chair on a good bearing goes on turning for a while.
      this.spin = damp(this.spin, 0, 1.5, dt);
      this.yaw = damp(this.yaw, this.toYaw, 11, dt);
      this.pitch = damp(this.pitch, this.toPitch, 14, dt);
      if (!this.rising) r.yaw = this.yaw - Math.PI;
    }
    this.speed = 0;
    this.walk(dt);
    if (up && this.seated) this.rise();
    if (this.rising && this.sat <= 0) {
      const then = this.next;
      this.seat = null;
      this.rising = false;
      this.next = undefined;
      then?.();
    }
  }
  /** Stays where they are, whatever they were on their way to. */
  halt() {
    this.goal = null;
    this.route = [];
    this.arrive = undefined;
    this.lead = false;
  }

  /** All of it is off: where they were going, what they held down, and what was to happen once they stood. */
  stop() { this.halt(); this.letGo(); this.next = undefined; }

  /** The room follows the pointer: `x`, `y` are the drag in radians of view. */
  drag(x: number, y: number) {
    this.toYaw += x;
    this.toPitch = clamp(this.toPitch + y, -1.2, 1.1);
    this.spin = 0;
    this.lead = false;
  }
  /** Let go of the drag at this speed, radians a second; it runs out by itself. */
  release(speed: number) { this.spin = this.calm ? 0 : clamp(speed, -5, 5); }

  /** Wheel, in metres; positive walks the way the visitor looks. False when there is nowhere further back: the page may scroll on. */
  wheel(m: number): boolean {
    // A swipe to the side on a trackpad brings a little up and down with it: that is looking round, not getting up.
    if (this.seat) { if (Math.abs(m) > 0.05) this.rise(); return true; }
    if (m < 0 && this.z > this.start.z - 0.12 && Math.cos(this.yaw) > 0.5) return false;
    this.halt();
    this.roll = clamp(this.roll + m, -1.6, 1.6);
    return true;
  }
  /**
   * Walk there, around whatever stands in the way. With a yaw and pitch the
   * visitor also ends up looking that way. `then` runs on arrival.
   */
  go(to: Spot, then?: () => void) {
    if (this.seat) return this.rise(() => this.go(to, then));
    this.halt();
    const end = this.free(to.x, to.z);
    this.goal = { ...to, ...end };
    this.route = this.plan(end);
    this.arrive = then;
    this.lead = true;
    this.stuck = this.roll = this.spin = 0;
  }
  /** There at once, for visitors who asked for less motion. */
  place(to: Spot) {
    this.halt();
    this.seat = null;
    this.sat = 0;
    this.rising = false;
    this.next = undefined;
    Object.assign(this, this.free(to.x, to.z));
    this.yaw = this.toYaw = to.yaw ?? this.yaw;
    this.pitch = this.toPitch = to.pitch ?? this.pitch;
    this.vx = this.vz = this.speed = this.spin = this.roll = 0;
  }
  /** Keys held down. Returns whether the key means anything here. */
  key(code: string, down: boolean): boolean {
    if (!/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code)) return false;
    if (down) this.held.add(code); else this.held.delete(code);
    return !code.startsWith("Shift");
  }
  /** A thumb on the stick: x to the right, y forward, both -1..1. */
  stick(x: number, y: number) { this.sx = clamp(x, -1, 1); this.sy = clamp(y, -1, 1); }
  letGo() { this.held.clear(); this.stick(0, 0); }

  get moving() {
    if (this.seat && (this.rising || this.sat < 1)) return true;
    return this.goal !== null || this.held.size > 0 || Math.hypot(this.sx, this.sy) > 0.1 || this.speed > 0.02 || Math.abs(this.roll) > 0.02 || Math.abs(this.toYaw - this.yaw) + Math.abs(this.toPitch - this.pitch) > 0.002 || Math.abs(this.spin) > 0.02
      || this.rollers.some((r) => Math.hypot(r.vx, r.vz) + Math.abs(r.spin) > 0.03);
  }

  /** The nearest place to (x, z) where something of this radius can stand. */
  free(x: number, z: number, body = BODY, rollers = true): { x: number; z: number } {
    const { room } = this;
    for (let n = 0; n < 12; n++) {
      x = clamp(x, -room.x + body, room.x - body);
      z = clamp(z, room.far + body, room.near - body);
      let hit = false;
      for (const o of rollers ? [...this.things, ...this.rollers] : this.things) {
        const dx = x - o.x, dz = z - o.z;
        if (o.r !== undefined) {
          const d = Math.hypot(dx, dz), r = o.r + body;
          if (d >= r) continue;
          x = o.x + (d > 1e-4 ? dx / d : 0) * r;
          z = o.z + (d > 1e-4 ? dz / d : 1) * r;
        } else {
          const px = o.w + body - Math.abs(dx), pz = o.d + body - Math.abs(dz);
          if (px <= 0 || pz <= 0) continue;
          // Out by the shorter way, unless that way is through a wall.
          const sx = o.x + Math.sign(dx || 1) * (o.w + body), sz = o.z + Math.sign(dz || 1) * (o.d + body);
          const okX = Math.abs(sx) <= room.x - body + 1e-6, okZ = sz >= room.far + body - 1e-6 && sz <= room.near - body + 1e-6;
          if ((px < pz && okX) || !okZ) x = okX ? sx : o.x - Math.sign(dx || 1) * (o.w + body);
          else z = sz;
        }
        hit = true;
      }
      if (!hit) break;
    }
    return { x: clamp(x, -room.x + body, room.x - body), z: clamp(z, room.far + body, room.near - body) };
  }
  private clear(x: number, z: number) { const f = this.free(x, z, BODY - 0.01); return Math.abs(f.x - x) + Math.abs(f.z - z) < 1e-3; }
  private sees(a: { x: number; z: number }, b: { x: number; z: number }) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
    for (let i = 1; i < n; i++) if (!this.clear(lerp(a.x, b.x, i / n), lerp(a.z, b.z, i / n))) return false;
    return true;
  }

  /** Shortest way over a grid of footsteps, then pulled straight where nothing is in between. */
  private plan(end: { x: number; z: number }): { x: number; z: number }[] {
    const from = { x: this.x, z: this.z };
    if (this.sees(from, end)) return [end];
    const { room } = this, W = Math.ceil((room.x * 2) / CELL), H = Math.ceil((room.near - room.far) / CELL);
    const at = (i: number) => ({ x: -room.x + (i % W + 0.5) * CELL, z: room.far + (Math.floor(i / W) + 0.5) * CELL });
    const cell = (p: { x: number; z: number }) => clamp(Math.floor((p.x + room.x) / CELL), 0, W - 1) + W * clamp(Math.floor((p.z - room.far) / CELL), 0, H - 1);
    const first = cell(from), last = cell(end), cost = new Map<number, number>([[first, 0]]), back = new Map<number, number>(), open = new Set([first]);
    const far = (i: number) => { const p = at(i); return Math.hypot(p.x - end.x, p.z - end.z); };
    while (open.size) {
      let i = -1, best = Infinity;
      for (const k of open) { const f = cost.get(k)! + far(k); if (f < best) { best = f; i = k; } }
      if (i === last) break;
      open.delete(i);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const cx = (i % W) + dx, cz = Math.floor(i / W) + dz, k = cx + W * cz;
        if ((!dx && !dz) || cx < 0 || cz < 0 || cx >= W || cz >= H) continue;
        const p = at(k);
        if (k !== last && !this.clear(p.x, p.z)) continue;
        const c = cost.get(i)! + Math.hypot(dx, dz) * CELL;
        if (c < (cost.get(k) ?? Infinity) - 1e-9) { cost.set(k, c); back.set(k, i); open.add(k); }
      }
    }
    if (!back.has(last)) return [end];
    const way = [end];
    for (let i = back.get(last)!; i !== first && i !== undefined; i = back.get(i)!) way.unshift(at(i));
    const out: { x: number; z: number }[] = [];
    let p: { x: number; z: number } = from;
    for (let i = 0; i < way.length; ) {
      let j = way.length - 1;
      while (j > i && !this.sees(p, way[j])) j--;
      out.push((p = way[j]));
      i = j + 1;
    }
    return out;
  }

  update(dt: number) {
    const on = (...k: string[]) => (k.some((c) => this.held.has(c)) ? 1 : 0);
    const forth = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"), side = on("KeyD") - on("KeyA"), turn = on("ArrowLeft", "KeyQ") - on("ArrowRight", "KeyE");
    if (this.seat) return this.rest(dt, clamp(turn - side - (Math.abs(this.sx) > 0.15 ? this.sx : 0), -1, 1), !!forth || (Math.abs(this.sy) > 0.55 && Math.abs(this.sy) > Math.abs(this.sx)));
    if (turn) this.lead = false;
    this.toYaw += (this.spin + turn * 1.7) * dt;
    this.spin = damp(this.spin, 0, 4.5, dt);

    // ---- where to, and how fast ----
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let wx = 0, wz = 0;
    if (forth || side) {
      this.halt();
      this.roll = 0;
      // Backwards and sideways people take it slower.
      const pace = (on("ShiftLeft", "ShiftRight") && forth > 0 ? RUN : EASY) * (forth < 0 ? 0.68 : forth ? 1 : 0.8) / Math.hypot(forth, side);
      wx = (-s * forth + c * side) * pace;
      wz = (-c * forth - s * side) * pace;
    } else if (Math.hypot(this.sx, this.sy) > 0.1) {
      this.halt();
      this.roll = 0;
      // How far the thumb goes is how fast the feet go.
      const h = Math.hypot(this.sx, this.sy), f = this.sy / h, pace = (BRISK * Math.min(1, h) * lerp(0.8, f < 0 ? 0.68 : 1, Math.abs(f))) / h;
      wx = (-s * this.sy + c * this.sx) * pace;
      wz = (-c * this.sy - s * this.sx) * pace;
    } else if (this.goal) {
      const next = this.route[0];
      let left = Math.hypot(next.x - this.x, next.z - this.z);
      if (this.route.length > 1 && left < 0.22) this.route.shift();
      for (let i = 1; i < this.route.length; i++) left += Math.hypot(this.route[i].x - this.route[i - 1].x, this.route[i].z - this.route[i - 1].z);
      const to = this.route[0], dx = to.x - this.x, dz = to.z - this.z, d = Math.hypot(dx, dz);
      const there = left < 0.035 || this.stuck > 0.5;
      const { yaw, pitch } = this.goal;
      if (this.lead) {
        // First the eyes go where the feet are going, then to what was tapped.
        const way = Math.atan2(-dx, -dz), look = yaw !== undefined && (left < LAST || there) ? yaw : d > 0.3 ? way : this.toYaw;
        const off = wrap(look - this.toYaw), ease = yaw !== undefined && left < LAST ? 0 : 0.5;
        // A glance is enough to walk a little to the side.
        if (Math.abs(off) > ease) this.toYaw += clamp((off - Math.sign(off) * ease) * 4.2, -2.6, 2.6) * dt;
        if (pitch !== undefined && left < LAST * 1.6) this.toPitch = damp(this.toPitch, pitch, 4, dt);
      }
      if (there && (this.stuck > 0.5 || !this.lead || yaw === undefined || Math.abs(wrap(yaw - this.toYaw)) < 0.03)) {
        const then = this.arrive;
        this.halt();
        then?.();
      } else if (!there) {
        // Nobody sets off at full pace with their back turned; the last step may be a sideways one.
        const face = this.lead ? clamp(0.25 + 0.9 * Math.cos(wrap(Math.atan2(-dx, -dz) - this.yaw)), left < LAST ? 0.7 : 0.2, 1) : 1;
        const v = Math.min(left > 2.4 ? BRISK : EASY, 0.16 + left * 2.1) * face;
        wx = (dx / d) * v;
        wz = (dz / d) * v;
      }
    } else if (Math.abs(this.roll) > 0.01) {
      // A turn of the wheel is a step or two.
      const v = clamp(this.roll * 3.2, -EASY * 0.7, EASY * 1.1);
      this.roll -= v * dt;
      wx = -s * v;
      wz = -c * v;
    }

    // ---- legs: they push off and brake, no more than they can ----
    const ax = wx - this.vx, az = wz - this.vz, a = Math.hypot(ax, az), most = (Math.hypot(wx, wz) > 0.05 ? 4.2 : 5.2) * dt;
    const k = a > most ? most / a : 1;
    this.vx += ax * k;
    this.vz += az * k;

    this.push(dt);
    const to = this.free(this.x + this.vx * dt, this.z + this.vz * dt);
    const step = Math.hypot(to.x - this.x, to.z - this.z);
    if (dt > 0) {
      // Against a wall the speed is really gone, not saved up.
      const rx = (to.x - this.x) / dt, rz = (to.z - this.z) / dt;
      if (Math.hypot(rx, rz) < Math.hypot(this.vx, this.vz) * 0.98) { this.vx = rx; this.vz = rz; }
      this.speed = damp(this.speed, step / dt, 14, dt);
    }
    this.stuck = this.goal && this.route.length && step < 0.1 * dt && Math.hypot(wx, wz) > 0.1 ? this.stuck + dt : 0;
    this.x = to.x;
    this.z = to.z;

    this.yaw = damp(this.yaw, this.toYaw, 14, dt);
    this.pitch = damp(this.pitch, this.toPitch, 14, dt);
    this.walk(dt);
    this.wheels(dt);
    if (!this.moving && Math.abs(this.yaw) > Math.PI) { const t = Math.sign(this.yaw) * TURN; this.yaw -= t; this.toYaw -= t; }
  }

  /** The step, as the head feels it. */
  private walk(dt: number) {
    const v = this.speed, run = clamp((v - 2) / 0.9);
    // Steps a second grow with the root of the speed; their length makes up the rest.
    if (v > 0.05) this.stride = (this.stride + 0.5 * 1.86 * Math.sqrt(v / 1.4) * (1 + 0.25 * run) * dt) % 1;
    this.gait = damp(this.gait, v < 0.05 ? 0 : clamp(v / 1.4, 0, 1.15) ** 0.8, v < 0.05 ? 5 : 7, dt);
    this.breath = (this.breath + dt * (0.24 + 0.12 * run)) % 1;
    const g = this.calm ? 0 : this.gait, p = this.stride * TURN, b = this.calm ? 0 : 1 - 0.7 * Math.min(1, this.gait);
    // Lowest just after a heel lands, highest over the standing leg; the landing itself is a short dip.
    const land = Math.max(0, Math.cos(2 * p - 0.5)) ** 6;
    this.head.y = g * (-(0.019 + 0.016 * run) * Math.cos(2 * p - 0.35) - 0.006 * land) + b * 0.0035 * Math.sin(this.breath * TURN);
    this.head.x = g * (0.016 + 0.004 * run) * Math.sin(p) + b * 0.002 * Math.sin(this.breath * Math.PI);
    this.head.roll = g * -0.0052 * Math.sin(p + 0.2);
    this.head.nod = g * (0.0042 * Math.cos(2 * p - 0.9) - 0.0025 * land) + b * 0.0012 * Math.cos(this.breath * TURN);
  }

  /** Walking into a chair sets it rolling and costs some speed. */
  private push(dt: number) {
    for (const r of this.rollers) {
      const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, dx = r.x - nx, dz = r.z - nz, d = Math.hypot(dx, dz) || 1e-3, reach = r.r + BODY;
      if (d >= reach) continue;
      const ux = dx / d, uz = dz / d, into = (this.vx - r.vx) * ux + (this.vz - r.vz) * uz;
      if (into <= 0) continue;
      if (into > 0.35) r.bump = into;
      // A person outweighs a chair by about six to one.
      r.vx += ux * into * 1.05;
      r.vz += uz * into * 1.05;
      r.spin += (this.vx * uz - this.vz * ux) * 1.3 + (into > 0.3 ? 0.25 : 0);
      this.vx -= ux * into * 0.16;
      this.vz -= uz * into * 0.16;
      // Moved out of the way at once, so that nobody walks through it.
      const f = this.free(r.x + ux * (reach - d), r.z + uz * (reach - d), r.r, false);
      r.x = f.x;
      r.z = f.z;
    }
  }
  private wheels(dt: number) {
    for (const r of this.rollers) {
      if (Math.hypot(r.vx, r.vz) + Math.abs(r.spin) < 0.004) { r.vx = r.vz = r.spin = 0; continue; }
      const x = r.x + r.vx * dt, z = r.z + r.vz * dt, f = this.free(x, z, r.r, false);
      // Off a wall or a table leg it comes back a little.
      if (Math.abs(f.x - x) > 1e-5) { r.vx *= -0.25; r.spin *= 0.6; }
      if (Math.abs(f.z - z) > 1e-5) { r.vz *= -0.25; r.spin *= 0.6; }
      r.x = f.x;
      r.z = f.z;
      r.yaw += r.spin * dt;
      const drag = Math.exp(-2.1 * dt);
      r.vx *= drag;
      r.vz *= drag;
      r.spin *= Math.exp(-1.3 * dt);
    }
  }
}
