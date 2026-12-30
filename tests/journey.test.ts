import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { COVERED, opening, zoom } from "@/components/journey/crossing";
import { createCorridorWorld } from "@/components/journey/corridorWorld";
import { QUALITY } from "@/components/journey/quality";
import { corridor } from "@/data/corridor";
import { journeyCopy, journeyStops, journeyTape } from "@/data/journey";
import { getProject } from "@/data/projects";

describe("3D walk data", () => {
  const all = journeyStops.flatMap((s) => s.projects);
  it("uses real projects, once each, with images on disk", () => {
    expect(new Set(all.map((p) => p.slug)).size).toBe(all.length);
    for (const p of all) {
      expect(getProject(p.slug), p.slug).toBeDefined();
      for (const f of [p.image, p.small]) expect(existsSync(join(process.cwd(), "public", f)), f).toBe(true);
    }
  });
  it("has all its copy", () => {
    for (const v of [...Object.values(journeyCopy), ...journeyStops.flatMap((s) => [s.name, s.action, s.line, ...(s.coda ? [s.coda] : [])])]) expect(v.en).toBeTruthy();
    expect(journeyTape.en).toHaveLength(5);
  });
});

describe("the star between two worlds", () => {
  it("grows from the gate and has covered every corner before the old world ends", () => {
    for (const aspect of [0.45, 1, 1.78, 2.6]) for (const gate of [{ x: 0, y: 0, r: 0.2 }, { x: aspect * 0.8, y: -0.6, r: 2 }]) {
      let r = 0;
      for (let k = 0; k <= 1.0001; k += 0.02) { const o = opening(k, gate, aspect); expect(o.r).toBeGreaterThanOrEqual(r - 1e-9); r = o.r; if (k >= COVERED) expect(o.full).toBe(true); }
      expect(opening(0, gate, aspect).r).toBe(0);
      expect(opening(0.3, gate, aspect).full).toBe(false);
    }
  });
  it("leaves the next world as it is seen at its first step", () => expect(zoom(1)).toBe(1));
});

describe("the red corridor", () => {
  const raise = (still = false) => {
    const plan = createCorridorWorld(corridor.map((c) => ({ ...c, aspect: 1.6 })), QUALITY.low, false, still, true);
    let s = plan.next();
    while (!s.done) s = plan.next();
    return s.value;
  };
  const mk = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() }) as { pos: THREE.Vector3; look: THREE.Vector3; roll?: number };
  it("goes on without a jump, starts and ends upright and turns right over in between", () => {
    const { pose } = raise(), a = mk(), b = mk();
    let most = 0;
    pose(0, a);
    expect(a.roll).toBeCloseTo(0, 5);
    for (let t = 0.002; t <= 1; t += 0.002) { pose(t, b); expect(b.pos.distanceTo(a.pos)).toBeLessThan(0.5); expect(Math.abs(b.roll! - a.roll!)).toBeLessThan(0.12); expect(b.pos.z).toBeLessThan(a.pos.z); a.pos.copy(b.pos); a.roll = b.roll; most = Math.max(most, b.roll!); }
    pose(1, a);
    expect(most).toBeGreaterThan(Math.PI);
    expect(Math.cos(a.roll!)).toBeCloseTo(1, 4);
  });
  it("does not turn where less motion is asked for", () => {
    const { pose } = raise(true), a = mk();
    for (let t = 0; t <= 1; t += 0.05) { pose(t, a); expect(Math.abs(a.roll!)).toBeLessThan(0.05); }
  });
});
