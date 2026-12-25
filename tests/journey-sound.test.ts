import { describe, expect, it } from "vitest";
import { CUES, take } from "@/components/journey/soundBank";

const RATE = 32000;
const loud = (a: Float32Array) => {
  // The loudest 50 ms, which is about what an ear goes by.
  const n = RATE / 20;
  let best = 0;
  for (let i = 0; i < a.length; i += n / 2) { let s = 0; for (let k = i; k < Math.min(a.length, i + n); k++) s += a[k] * a[k]; best = Math.max(best, Math.sqrt(s / n)); }
  return best;
};

describe("the generated sounds", () => {
  it.each(CUES)("%s is a clean sound at a sensible level", (name) => {
    for (const v of [0, 1, 2]) {
      const a = take(name, v), peak = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0), mean = a.reduce((s, x) => s + x, 0) / a.length;
      expect(a.every(Number.isFinite)).toBe(true);
      expect(peak).toBeGreaterThan(0.03);
      expect(peak).toBeLessThan(1.6);
      expect(Math.abs(mean)).toBeLessThan(0.01);
      expect(loud(a)).toBeGreaterThan(0.006);
      expect(loud(a)).toBeLessThan(0.42);
      // It starts at once and has died away by the end.
      const tail = a.subarray(a.length - 320).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      expect(tail).toBeLessThan(peak * 0.25);
    }
  });
  it("two steps are never the same step", () => {
    const [a, b] = [take("wood", 0), take("wood", 1)];
    expect(a.some((x, i) => Math.abs(x - b[i]) > 0.02)).toBe(true);
  });
});
