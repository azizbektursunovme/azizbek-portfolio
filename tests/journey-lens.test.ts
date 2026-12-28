import { describe, expect, it } from "vitest";
import { lens, roomLens } from "@/components/journey/screens";

const half = (deg: number) => Math.tan((deg * Math.PI) / 360);

describe("the workshop's lens", () => {
  it("takes in as much as a phone's camera at 0.6 on an upright phone", () => {
    for (const aspect of [360 / 800, 360 / 665, 390 / 844]) expect(half(lens(aspect)) / half(roomLens(aspect))).toBeCloseTo(0.6, 5);
  });
  it("is the usual one in wide windows, and comes to that without a jump", () => {
    for (const aspect of [0.9, 1.33, 1.78, 2.2]) expect(roomLens(aspect)).toBeCloseTo(lens(aspect), 5);
    for (let a = 0.4; a < 0.89; a += 0.01) expect(Math.abs(roomLens(a + 0.01) - roomLens(a))).toBeLessThan(3);
  });
});
