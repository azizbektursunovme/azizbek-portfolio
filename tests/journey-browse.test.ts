import { describe, expect, it } from "vitest";
import { AFTER, Browse, FIRST, FOOT, PACE } from "@/components/journey/browse";

const run = (b: Browse, seconds: number, length: number, each?: (at: number) => void) => { for (let i = 0; i < seconds * 60; i++) { b.step(1 / 60, length); each?.(b.at); } };

describe("reading a site on a screen", () => {
  it("shows the first page first, then moves slowly and never jumps", () => {
    const b = new Browse();
    run(b, FIRST - 0.1, 5);
    expect(b.at).toBe(0);
    let last = 0;
    run(b, 30, 5, (at) => { expect(at - last).toBeGreaterThanOrEqual(0); expect(at - last).toBeLessThan((PACE / 60) * 1.05); last = at; });
    expect(b.at).toBeGreaterThan(2.5);
  });
  it("reaches the foot, rests there and begins again from the top", () => {
    const b = new Browse();
    let foot = 0, tops = 0, was = 0;
    run(b, 60, 2, (at) => { if (at === 2) foot++; if (at === 0 && was > 0) tops++; was = at; });
    expect(foot / 60).toBeGreaterThan(FOOT - 0.2);
    expect(tops).toBeGreaterThan(0);
  });
  it("lets the visitor move it, within the page, and waits before going on", () => {
    const b = new Browse();
    b.nudge(1.5, 3);
    expect(b.at).toBe(1.5);
    run(b, AFTER - 0.1, 3);
    expect(b.at).toBe(1.5);
    run(b, 3, 3);
    expect(b.at).toBeGreaterThan(1.5);
    b.nudge(-9, 3);
    expect(b.at).toBe(0);
    b.nudge(9, 3);
    expect(b.at).toBe(3);
  });
  it("stays put on a page that fits", () => {
    const b = new Browse();
    run(b, 20, 0);
    expect(b.at).toBe(0);
  });
});
