import { describe, expect, it } from "vitest";
import { Stroll, type Obstacle } from "@/components/journey/stroll";

const room = { x: 3.7, near: 0.6, far: -6.4 };
const things: Obstacle[] = [{ x: 0, z: -5.75, w: 1.35, d: 0.4 }, { x: -3.46, z: -3.2, w: 0.24, d: 1.35 }, { x: -1.5, z: -4.6, r: 0.33 }];
const make = () => new Stroll({ x: 0, z: -1.35, pitch: -0.05 }, room, things);
const run = (s: Stroll, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) s.update(1 / 60); };
const clear = (s: { x: number; z: number }) => {
  expect(Math.abs(s.x)).toBeLessThanOrEqual(3.7 - 0.27);
  expect(s.z).toBeGreaterThanOrEqual(-6.4 + 0.27);
  expect(s.z).toBeLessThanOrEqual(0.6 - 0.27);
  for (const o of things) {
    if (o.r !== undefined) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThan(o.r + 0.27);
    else expect(Math.abs(s.x - o.x) > o.w + 0.27 || Math.abs(s.z - o.z) > o.d + 0.27).toBe(true);
  }
};

describe("walking about in the workshop", () => {
  it("turns all the way round by dragging, and never tips over", () => {
    const s = make();
    for (let i = 0; i < 40; i++) { s.drag(0.2, 0.2); s.update(1 / 60); }
    run(s, 1);
    expect(s.pitch).toBeLessThanOrEqual(1.05);
    // Eight radians are one full turn and a bit.
    expect(s.yaw).toBeCloseTo(8 - Math.PI * 2, 1);
  });
  it("walks to a tapped spot and stops there", () => {
    const s = make();
    s.go(2, -3.5);
    run(s, 4);
    expect([s.x, s.z]).toEqual([expect.closeTo(2, 1), expect.closeTo(-3.5, 1)]);
    expect(s.moving).toBe(false);
  });
  it("walks where it looks with W, and stops when the key is let go", () => {
    const s = make();
    s.drag(-Math.PI / 2, 0);
    run(s, 1);
    s.key("KeyW", true);
    run(s, 0.8);
    s.key("KeyW", false);
    run(s, 1);
    expect(s.x).toBeGreaterThan(1);
    expect(s.z).toBeCloseTo(-1.35, 1);
    expect(s.moving).toBe(false);
  });
  it("never ends up inside furniture or a wall, wherever it is sent", () => {
    const s = make();
    for (let i = 0; i < 120; i++) {
      s.go(Math.sin(i * 7.3) * 5, -3 + Math.cos(i * 3.1) * 5);
      for (let k = 0; k < 90; k++) { s.update(1 / 60); clear(s); }
    }
  });
  it("lets the page scroll back out only from the door", () => {
    const s = make();
    expect(s.wheel(-0.4)).toBe(false);
    expect(s.wheel(0.9)).toBe(true);
    run(s, 2);
    expect(s.z).toBeLessThan(-1.9);
    expect(s.wheel(-0.4)).toBe(true);
  });
  it("forgets the walk when the visitor leaves", () => {
    const s = make();
    s.go(3, -2);
    run(s, 2);
    s.reset();
    expect([s.x, s.z, s.yaw]).toEqual([0, -1.35, 0]);
    expect(s.moving).toBe(false);
  });
});
