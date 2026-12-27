import { describe, expect, it } from "vitest";
import { BODY, Stroll, type Obstacle, type Roller } from "@/components/journey/stroll";

const room = { x: 3.7, near: 0.6, far: -6.4 };
const things: Obstacle[] = [{ x: 0, z: -5.75, w: 1.35, d: 0.4 }, { x: -3.46, z: -3.2, w: 0.24, d: 1.35 }, { x: 1, z: -3, r: 0.4 }];
const chair = (): Roller => ({ x: -1.5, z: -4.6, r: 0.33, yaw: 0, vx: 0, vz: 0, spin: 0 });
const make = (r: Roller[] = []) => new Stroll({ x: 0, z: -1.35, pitch: -0.05 }, room, things, r);
const DT = 1 / 60;
const run = (s: Stroll, seconds: number, each?: (t: number) => void) => { for (let t = 0; t < seconds; t += DT) { s.update(DT); each?.(t); } };
const clear = (s: { x: number; z: number }) => {
  expect(Math.abs(s.x)).toBeLessThanOrEqual(room.x - BODY + 0.01);
  expect(s.z).toBeGreaterThanOrEqual(room.far + BODY - 0.01);
  expect(s.z).toBeLessThanOrEqual(room.near - BODY + 0.01);
  for (const o of things) {
    if (o.r !== undefined) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThan(o.r + BODY - 0.01);
    else expect(Math.abs(s.x - o.x) > o.w + BODY - 0.01 || Math.abs(s.z - o.z) > o.d + BODY - 0.01).toBe(true);
  }
};

describe("the thumb stick", () => {
  it("walks the way it is pushed, slower when pushed less, and stops when let go", () => {
    const go = (x: number, y: number) => { const s = make(); s.drag(-Math.PI / 2, 0); run(s, 1); const z = s.z; s.stick(x, y); run(s, 1.2); return { s, dx: s.x, dz: s.z - z }; };
    const full = go(0, 1), half = go(0, 0.5), side = go(1, 0);
    expect(full.dx).toBeGreaterThan(1);
    expect(Math.abs(full.dz)).toBeLessThan(0.05);
    expect(half.dx).toBeGreaterThan(0.3);
    expect(half.dx).toBeLessThan(full.dx * 0.75);
    expect(side.dz).toBeGreaterThan(0.4);
    full.s.stick(0, 0);
    run(full.s, 1);
    expect(full.s.moving).toBe(false);
  });
  it("lets one look around while walking, and never walks through things", () => {
    const s = make();
    s.stick(0, 1);
    run(s, 12, (t) => { s.drag(Math.sin(t) * 0.02, 0); clear(s); });
    s.letGo();
    run(s, 1);
    expect(s.moving).toBe(false);
  });
});

describe("walking like a person", () => {
  it("goes at a walking pace, two steps a second, and takes a moment to start and stop", () => {
    const s = make();
    s.drag(-Math.PI / 2, 0);
    run(s, 1);
    s.key("KeyW", true);
    s.update(DT);
    s.update(DT);
    expect(s.speed).toBeLessThan(0.3);
    let steps = 0, last = s.stride, top = 0;
    run(s, 1.5, (t) => { if (t > 0.6) { top = Math.max(top, s.speed); if (Math.floor(s.stride * 2) !== Math.floor(last * 2)) steps++; } last = s.stride; });
    expect(top).toBeGreaterThan(1.3);
    expect(top).toBeLessThan(1.6);
    expect(steps).toBeGreaterThanOrEqual(1);
    expect(steps).toBeLessThanOrEqual(3);
    s.key("KeyW", false);
    const x = s.x;
    run(s, 1);
    expect(s.x - x).toBeGreaterThan(0.08);
    expect(s.x - x).toBeLessThan(0.45);
    expect(s.moving).toBe(false);
  });
  it("rises and sinks with every step by a few centimetres, and is still when standing", () => {
    const s = make();
    s.go({ x: 0.2, z: -4.6 });
    let lo = 1, hi = -1;
    run(s, 1.6, (t) => { if (t > 0.7) { lo = Math.min(lo, s.head.y); hi = Math.max(hi, s.head.y); } });
    expect(hi - lo).toBeGreaterThan(0.02);
    expect(hi - lo).toBeLessThan(0.07);
    run(s, 4);
    expect(Math.abs(s.head.y)).toBeLessThan(0.006);
  });
  it("keeps the head still for those who asked for less motion", () => {
    const s = new Stroll({ x: 0, z: -1.35, pitch: 0 }, room, things, [], true);
    s.go({ x: 0, z: -4.5 });
    run(s, 1.2, () => expect(Math.abs(s.head.y) + Math.abs(s.head.x) + Math.abs(s.head.roll)).toBe(0));
  });
  it("walks to a tapped spot, looks where it was asked to and says so once", () => {
    const s = make();
    let told = 0;
    s.go({ x: 2.6, z: -4.4, yaw: -1.2, pitch: -0.2 }, () => told++);
    run(s, 6, () => clear(s));
    expect([s.x, s.z]).toEqual([expect.closeTo(2.6, 1), expect.closeTo(-4.4, 1)]);
    expect(s.yaw).toBeCloseTo(-1.2, 1);
    expect(told).toBe(1);
    expect(s.moving).toBe(false);
  });
  it("is there at once for those who asked for less motion", () => {
    const s = make();
    s.place({ x: 2.6, z: -4.4, yaw: -1.2, pitch: -0.2 });
    expect([s.x, s.z, s.yaw, s.pitch]).toEqual([2.6, -4.4, -1.2, -0.2]);
    expect(s.moving).toBe(false);
  });
  it("goes round furniture instead of rubbing along it", () => {
    const s = make();
    s.x = 1.05;
    s.z = -1.8;
    s.go({ x: 0.95, z: -4.3 });
    run(s, 6, () => clear(s));
    expect(Math.hypot(s.x - 0.95, s.z + 4.3)).toBeLessThan(0.1);
  });
  it("gives up on a spot it cannot reach instead of pushing on for ever", () => {
    // Shut in by three chairs, and asked to look somewhere once there.
    const shut = [[-2.88, -5.69], [-1.94, -4.86], [-1.93, -5.67]].map(([x, z]) => ({ ...chair(), x, z })), s = make(shut);
    let there = false;
    s.go({ x: -1.06, z: -6.01, yaw: 2.32 }, () => (there = true));
    run(s, 15);
    expect(there).toBe(true);
    expect(s.goal).toBeNull();
  });
  it("drops everything when told to stop: way, keys and what was to happen there", () => {
    const s = make();
    let there = false;
    s.go({ x: 2.5, z: -1 }, () => (there = true));
    s.key("KeyW", true);
    s.stop();
    const { x, z } = s;
    run(s, 4);
    expect(there).toBe(false);
    expect(Math.hypot(s.x - x, s.z - z)).toBeLessThan(0.1);
  });
  it("never ends up inside furniture or a wall, wherever it is sent", () => {
    const s = make([chair()]);
    for (let i = 0; i < 80; i++) {
      s.go({ x: Math.sin(i * 7.3) * 5, z: -3 + Math.cos(i * 3.1) * 5 });
      for (let k = 0; k < 110; k++) { s.update(DT); clear(s); }
    }
  });
  it("pushes the chair away, which rolls on a little and stops inside the room", () => {
    const c = chair(), s = make([c]);
    s.x = -1.5;
    s.z = -2.9;
    s.key("KeyW", true);
    run(s, 1.4, () => expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(c.r + BODY - 0.03));
    s.key("KeyW", false);
    expect(c.z).toBeLessThan(-4.7);
    run(s, 5);
    expect(Math.hypot(c.vx, c.vz)).toBe(0);
    expect(c.z).toBeGreaterThan(room.far + c.r - 0.01);
  });
  it("turns all the way round by dragging, and never tips over", () => {
    const s = make();
    for (let i = 0; i < 40; i++) { s.drag(0.2, 0.2); s.update(DT); }
    run(s, 1.5);
    expect(s.pitch).toBeLessThanOrEqual(1.1);
    expect(s.yaw).toBeCloseTo(8 - Math.PI * 2, 1);
  });
  it("lets the page scroll back out only from the door", () => {
    const s = make();
    expect(s.wheel(-0.4)).toBe(false);
    expect(s.wheel(1)).toBe(true);
    run(s, 2.5);
    expect(s.z).toBeLessThan(-1.9);
    expect(s.wheel(-0.4)).toBe(true);
  });
  it("forgets the walk when the visitor leaves", () => {
    const s = make();
    s.go({ x: 3, z: -2 }, () => { throw new Error("should not arrive"); });
    run(s, 0.8);
    s.reset();
    run(s, 2);
    expect([s.x, s.z, s.yaw]).toEqual([0, -1.35, 0]);
    expect(s.moving).toBe(false);
  });

  describe("the chair can be sat in", () => {
    const seat = (calm = false) => {
      const c = chair(), s = new Stroll({ x: 0, z: -1.35, pitch: 0 }, { x: 3.7, near: 1, far: -6.2 }, [], [c], calm);
      s.place({ x: -1.1, z: -3.7, yaw: 0.4 });
      return { c, s };
    };
    const go = (s: Stroll, secs: number) => { for (let i = 0; i < secs * 60; i++) s.update(1 / 60); };

    it("turns round, sits down lower and looks the way the chair does", () => {
      const { c, s } = seat();
      c.yaw = 2.5;
      s.sit(c);
      expect(s.moving).toBe(true);
      go(s, 1.6);
      expect(s.seated).toBe(true);
      expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeLessThan(1e-6);
      expect(s.low).toBeCloseTo(0.45);
      expect(Math.cos(s.yaw - Math.PI - 2.5)).toBeCloseTo(1, 3);
    });

    it("turns with the visitor all the way round and goes on for a while when let go", () => {
      const { c, s } = seat();
      s.sit(c);
      go(s, 1.6);
      const x = c.x, from = s.yaw;
      s.drag(Math.PI * 2, 0);
      go(s, 1);
      expect(s.yaw - from).toBeCloseTo(Math.PI * 2, 1);
      expect(c.yaw).toBeCloseTo(s.yaw - Math.PI, 5);
      s.release(4);
      go(s, 1);
      expect(s.yaw - from).toBeGreaterThan(Math.PI * 2 + 1);
      expect(c.x).toBe(x);
    });

    it("stands up on a step forward, on a wheel turn or on the way to something, clear of the chair", () => {
      for (const up of [(s: Stroll) => s.key("KeyW", true), (s: Stroll) => s.wheel(0.4), (s: Stroll) => s.go({ x: 1.5, z: -2 }), (s: Stroll) => s.rise(), (s: Stroll) => s.stick(0, 1)]) {
        const { c, s } = seat();
        s.sit(c);
        go(s, 1.6);
        up(s);
        go(s, 0.5);
        s.letGo();
        go(s, 6);
        expect(s.seat).toBeNull();
        expect(s.low).toBe(0);
        expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(c.r + 0.2);
      }
    });

    it("goes where it was last sent, also when that was said while getting up", () => {
      const c = chair(), s = make([c]), done: string[] = [];
      s.sit(c);
      run(s, 3);
      s.go({ x: 2.5, z: -1 }, () => done.push("first"));
      run(s, 0.2);
      s.go({ x: -2.5, z: -0.5 }, () => done.push("second"));
      run(s, 8);
      expect(done).toEqual(["second"]);
      expect(Math.hypot(s.x + 2.5, s.z + 0.5)).toBeLessThan(0.3);
    });
    it("gets up from half-way down without a jump", () => {
      const c = chair(), s = make([c]);
      s.sit(c);
      run(s, 0.4);
      let last = { x: s.x, z: s.z, low: s.low }, most = 0;
      s.rise();
      run(s, 2, () => { most = Math.max(most, Math.hypot(s.x - last.x, s.z - last.z), Math.abs(s.low - last.low)); last = { x: s.x, z: s.z, low: s.low }; });
      expect(most).toBeLessThan(0.06);
      expect(s.seat).toBeNull();
      expect(s.low).toBe(0);
    });
    it("does not get up over a swipe to the side", () => {
      const c = chair(), s = make([c]);
      s.sit(c);
      run(s, 3);
      s.wheel(0.02);
      run(s, 1);
      expect(s.seated).toBe(true);
    });
    it("asks for no movement of those who want none", () => {
      const { c, s } = seat(true);
      s.sit(c);
      expect(s.low).toBeCloseTo(0.45);
      s.update(1 / 60);
      expect(s.seated).toBe(true);
      s.rise();
      s.update(1 / 60);
      expect(s.seat).toBeNull();
    });
  });
});
