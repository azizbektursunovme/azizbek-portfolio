import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Lamps, type Glow } from "@/components/journey/nature";
import { Air, turn } from "@/components/journey/voxelNature";

describe("valley light", () => {
  it("turns from blue to green along the walk, never back", () => {
    expect(turn(12)).toBe(0);
    expect(turn(-124)).toBe(1);
    for (let z = 12, last = 0; z > -124; z -= 2) {
      expect(turn(z)).toBeGreaterThanOrEqual(last);
      last = turn(z);
    }
    const air = new Air();
    const blue = air.fog.clone();
    air.at(1);
    // Compared with red, blue leads at the start and green catches up by the end.
    expect(blue.b - blue.g).toBeGreaterThan(air.fog.b - air.fog.g);
  });

  it("keeps few lamps real and fades them, so none pops on or off", () => {
    const all: Glow[] = Array.from({ length: 12 }, (_, i) => ({ position: new THREE.Vector3(i % 2 ? 3.4 : -3.4, 13, 4 - i * 11), color: new THREE.Color("#ffb050"), intensity: 16, reach: 11 }));
    const lamps = new Lamps(all, 3);
    expect(lamps.lights).toHaveLength(3);
    const seen = () => new Map(lamps.lights.map((l) => [l.position.z, l.intensity]));
    const eye = new THREE.Vector3(0, 10.7, 12);
    lamps.update(eye);
    let before = seen();
    for (; eye.z > -110; eye.z -= 0.25) {
      lamps.update(eye);
      const now = seen();
      for (const z of new Set([...before.keys(), ...now.keys()])) expect(Math.abs((now.get(z) ?? 0) - (before.get(z) ?? 0))).toBeLessThan(2.5);
      before = now;
    }
  });
});
