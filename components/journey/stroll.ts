import { clamp, damp } from "./util";

/*
 * Walking about in the workshop: turning by dragging, walking by wheel, keys
 * or a tap on the floor, and not walking through the furniture. Plain numbers
 * in metres and radians, so it is unit-tested without a scene. Yaw 0 looks
 * along -z, toward the window; positive turns left.
 */
export type Obstacle = { x: number; z: number } & ({ w: number; d: number; r?: undefined } | { r: number });

/** Half a shoulder's width kept from everything. */
const BODY = 0.28;
const TURN = Math.PI * 2;

export class Stroll {
  x: number;
  z: number;
  yaw = 0;
  pitch = 0;
  /** Metres walked so far, for the step in the camera. */
  walked = 0;
  /** Where the pointer meets the floor, for the marker. */
  spot: { x: number; z: number } | null = null;
  goal: { x: number; z: number } | null = null;
  private toYaw = 0;
  private toPitch = 0;
  private spin = 0;
  private roll = 0;
  private vx = 0;
  private vz = 0;
  private stuck = 0;
  private held = new Set<string>();

  constructor(private start: { x: number; z: number; pitch: number }, private room: { x: number; near: number; far: number }, private things: Obstacle[]) {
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
    this.spin = this.roll = this.vx = this.vz = 0;
    this.goal = this.spot = null;
    this.held.clear();
  }

  /** The room follows the pointer: `x`, `y` are the drag in radians of view. */
  drag(x: number, y: number) {
    this.toYaw += x;
    this.toPitch = clamp(this.toPitch + y, -1.15, 1.05);
    this.spin = 0;
  }
  /** Let go of the drag at this speed, radians a second; it runs out by itself. */
  release(speed: number) { this.spin = clamp(speed, -5, 5); }

  /** Wheel, in metres; positive walks the way the visitor looks. False when there is nowhere further back: the page may scroll on. */
  wheel(m: number): boolean {
    if (m < 0 && this.z > this.start.z - 0.12 && Math.cos(this.yaw) > 0.5) return false;
    this.goal = null;
    this.roll = clamp(this.roll + m * 5, -4, 4);
    return true;
  }
  /** Walk there; furniture in the way moves the end point to its edge. */
  go(x: number, z: number) {
    this.goal = this.free(x, z);
    this.stuck = this.roll = 0;
  }
  /** Keys held down: KeyW, KeyA, KeyS, KeyD, arrows, ShiftLeft. Returns whether the key means anything here. */
  key(code: string, down: boolean): boolean {
    if (!/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code)) return false;
    if (down) this.held.add(code); else this.held.delete(code);
    return !code.startsWith("Shift");
  }
  letGo() { this.held.clear(); }

  get moving() {
    return this.goal !== null || this.held.size > 0 || Math.hypot(this.vx, this.vz) > 0.02 || Math.abs(this.toYaw - this.yaw) + Math.abs(this.toPitch - this.pitch) > 0.002 || Math.abs(this.spin) > 0.02;
  }

  /** The nearest place to (x, z) where a visitor can stand. */
  free(x: number, z: number): { x: number; z: number } {
    for (let n = 0; n < 4; n++) {
      x = clamp(x, -this.room.x + BODY, this.room.x - BODY);
      z = clamp(z, this.room.far + BODY, this.room.near - BODY);
      let hit = false;
      for (const o of this.things) {
        const dx = x - o.x, dz = z - o.z;
        if (o.r !== undefined) {
          const d = Math.hypot(dx, dz), r = o.r + BODY;
          if (d >= r) continue;
          x = o.x + (d > 1e-4 ? dx / d : 0) * r;
          z = o.z + (d > 1e-4 ? dz / d : 1) * r;
        } else {
          const px = o.w + BODY - Math.abs(dx), pz = o.d + BODY - Math.abs(dz);
          if (px <= 0 || pz <= 0) continue;
          // Out by the shorter way, unless that way is through a wall.
          const sx = o.x + Math.sign(dx || 1) * (o.w + BODY), sz = o.z + Math.sign(dz || 1) * (o.d + BODY);
          const okX = Math.abs(sx) <= this.room.x - BODY + 1e-6, okZ = sz >= this.room.far + BODY - 1e-6 && sz <= this.room.near - BODY + 1e-6;
          if ((px < pz && okX) || !okZ) x = okX ? sx : o.x - Math.sign(dx || 1) * (o.w + BODY);
          else z = sz;
        }
        hit = true;
      }
      if (!hit) break;
    }
    return { x, z };
  }

  update(dt: number) {
    const on = (...k: string[]) => (k.some((c) => this.held.has(c)) ? 1 : 0);
    const forth = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"), side = on("KeyD") - on("KeyA"), turn = on("ArrowLeft", "KeyQ") - on("ArrowRight", "KeyE");
    this.toYaw += (this.spin + turn * 1.9) * dt;
    this.spin = damp(this.spin, 0, 4.5, dt);
    this.yaw = damp(this.yaw, this.toYaw, 16, dt);
    this.pitch = damp(this.pitch, this.toPitch, 16, dt);

    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let wx = 0, wz = 0;
    if (forth || side) {
      this.goal = null;
      const pace = (on("ShiftLeft", "ShiftRight") ? 3.1 : 1.9) / Math.hypot(forth, side);
      wx = (-s * forth + c * side) * pace;
      wz = (-c * forth - s * side) * pace;
    } else if (this.goal) {
      const dx = this.goal.x - this.x, dz = this.goal.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.03 || this.stuck > 0.35) this.goal = null;
      else { const v = Math.min(2.5, 0.25 + d * 2.6); wx = (dx / d) * v; wz = (dz / d) * v; }
    }
    wx -= s * this.roll;
    wz -= c * this.roll;
    this.roll = damp(this.roll, 0, 5, dt);
    this.vx = damp(this.vx, wx, 9, dt);
    this.vz = damp(this.vz, wz, 9, dt);
    const to = this.free(this.x + this.vx * dt, this.z + this.vz * dt);
    const step = Math.hypot(to.x - this.x, to.z - this.z);
    this.stuck = this.goal && step < 0.12 * dt ? this.stuck + dt : 0;
    this.walked += step;
    this.x = to.x;
    this.z = to.z;
    if (!this.moving) while (Math.abs(this.yaw) > Math.PI) { const k = Math.sign(this.yaw) * TURN; this.yaw -= k; this.toYaw -= k; }
  }
}
