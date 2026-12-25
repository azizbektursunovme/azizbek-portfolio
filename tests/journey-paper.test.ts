import { describe, expect, it } from "vitest";
import { PAGE, paperPlane } from "@/components/journey/paperPlane";

const points = (p: ReturnType<typeof paperPlane>) => { const a = p.geometry.attributes.position; return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]); };
const edges = (p: number[][]) => p.map((q, i) => { const n = p[i % 3 === 2 ? i - 2 : i + 1]; return Math.hypot(q[0] - n[0], q[1] - n[1], q[2] - n[2]); });

describe("the paper plane", () => {
  it("is a whole flat page to begin with", () => {
    const p = points(paperPlane());
    let area = 0;
    for (let i = 0; i < p.length; i += 3) area += ((p[i + 1][0] - p[i][0]) * (p[i + 2][1] - p[i][1]) - (p[i + 2][0] - p[i][0]) * (p[i + 1][1] - p[i][1])) / 2;
    expect(area).toBeCloseTo(PAGE.w * PAGE.h, 6);
    expect(p.every((q) => q[2] === 0)).toBe(true);
  });
  it("never stretches while it is folded", () => {
    const plane = paperPlane(), flat = edges(points(plane));
    for (const k of [0.1, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
      plane.fold(k);
      edges(points(plane)).forEach((e, i) => expect(Math.abs(e - flat[i])).toBeLessThan(0.0012));
    }
  });
  it("ends as a dart: narrow at the nose, level wings, a keel below, the same on both sides", () => {
    const plane = paperPlane();
    plane.fold(1);
    const p = points(plane), max = (f: (q: number[]) => number) => Math.max(...p.map(f));
    expect(max((q) => q[0])).toBeGreaterThan(0.06);
    expect(max((q) => q[0])).toBeCloseTo(max((q) => -q[0]), 3);
    for (const q of p.filter((q) => q[1] > 0.13)) expect(Math.abs(q[0])).toBeLessThan(0.012);
    const wing = p.filter((q) => Math.abs(q[0]) > 0.02).map((q) => q[2]);
    expect(Math.max(...wing) - Math.min(...wing)).toBeLessThan(0.02);
    expect(Math.min(...p.map((q) => q[2]))).toBeLessThan(Math.min(...wing) - 0.015);
  });
});
