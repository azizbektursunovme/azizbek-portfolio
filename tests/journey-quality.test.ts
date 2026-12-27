import { describe, expect, it } from "vitest";
import { Governor } from "@/components/journey/governor";
import { classify, forced, pickTier, walks } from "@/components/journey/quality";

const SWIFT = "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)";
const UHD = "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)";
const RTX = "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)";

describe("what the device can carry", () => {
  it("tells a graphics chip from software drawing", () => {
    expect(classify(null)).toBe("none");
    expect(classify(SWIFT)).toBe("software");
    expect(classify("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe("software");
    expect(classify("ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)")).toBe("software");
    expect(classify(UHD)).toBe("gpu");
    expect(classify("Adreno (TM) 610")).toBe("gpu");
  });
  it("starts ordinary machines low enough", () => {
    const desk = { touch: false, width: 1440 };
    expect(pickTier({ ...desk, renderer: RTX, cores: 12, memory: 8 })).toBe("high");
    expect(pickTier({ ...desk, renderer: "Apple M1", cores: 8 })).toBe("high");
    // Eight threads do not make an office laptop a gaming machine.
    expect(pickTier({ ...desk, renderer: UHD, cores: 8, memory: 8 })).toBe("mid");
    expect(pickTier({ ...desk, renderer: "ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)", cores: 12, memory: 8 })).toBe("mid");
    expect(pickTier({ ...desk, renderer: UHD, cores: 4, memory: 4 })).toBe("low");
    expect(pickTier({ touch: true, width: 390, renderer: "Apple GPU", cores: 6 })).toBe("low");
  });
  it("gives old and small devices the lightest version, and no others", () => {
    const phone = { touch: true, width: 390 }, desk = { touch: false, width: 1366, cores: 4, memory: 8 };
    for (const r of ["Adreno (TM) 308", "Adreno (TM) 506", "Mali-G52 MC2", "Mali-T830", "PowerVR Rogue GE8320"]) expect(pickTier({ ...phone, renderer: r, cores: 8, memory: 4 }), r).toBe("lite");
    for (const r of ["ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Intel, Intel(R) HD Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "Mesa Intel(R) HD Graphics 500 (APL 2)"]) expect(pickTier({ ...desk, renderer: r }), r).toBe("lite");
    for (const r of ["Adreno (TM) 619", "Adreno (TM) 730", "Mali-G78 MP20", "Mali-G610", "Apple GPU"]) expect(pickTier({ ...phone, renderer: r, cores: 8, memory: 8 }), r).toBe("low");
    for (const r of [UHD, "ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E92) Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Intel, Intel(R) HD Graphics 620 (0x00005916) Direct3D11 vs_5_0 ps_5_0, D3D11)"]) expect(pickTier({ ...desk, renderer: r, cores: 8 }), r).toBe("mid");
    expect(pickTier({ ...phone, renderer: "Adreno (TM) 619", cores: 8, memory: 2 })).toBe("lite");
  });
  it("walks only where it makes sense, unless the visitor insists", () => {
    expect(walks("gpu", "", false)).toBe(true);
    expect(walks("gpu", "", true)).toBe(false);
    expect(walks("software", "", false)).toBe(false);
    expect(walks("software", "?3d=1", true)).toBe(true);
    expect(walks("gpu", "?3d=0", false)).toBe(false);
    expect(walks("none", "?3d=1", false)).toBe(false);
    expect(forced("?3d=low")).toEqual({ on: true, tier: "low" });
  });
});

describe("frame-time governor", () => {
  /** Plays a device whose frame time depends on what the governor asks of it. */
  const play = (g: Governor, ms: (g: Governor) => number, seconds: number) => {
    const said: string[] = [];
    for (let t = 0; t < seconds * 1000; ) {
      const f = Math.max(16.7, ms(g));
      t += f;
      const v = g.sample(f);
      if (v) said.push(v);
    }
    return said;
  };
  it("leaves a fast device alone", () => {
    const g = new Governor(0.1);
    expect(play(g, () => 8, 20)).toEqual([]);
    expect([g.scale, g.level]).toEqual([1, 0]);
  });
  it("lowers resolution until a weak graphics chip keeps up, within seconds", () => {
    const g = new Governor(0.1);
    play(g, (x) => 5 + 45 * x.scale, 6);
    expect(5 + 45 * g.scale).toBeLessThan(23);
    // Bloom is cheap and stays.
    expect(g.level).toBeLessThan(3);
  });
  it("gives up effects before the picture turns soft", () => {
    const g = new Governor(0.1);
    play(g, (x) => 4 + 24 * x.scale + 5 * (2 - Math.min(2, x.level)), 10);
    expect(g.scale).toBeGreaterThanOrEqual(0.6);
    expect(g.level).toBeGreaterThan(0);
  });
  it("reacts to frames slower than a quarter of a second too", () => {
    const g = new Governor(0.1);
    play(g, (x) => 20 + 580 * x.scale, 3);
    expect(g.scale).toBeCloseTo(0.1);
  });
  it("drops effects instead when resolution is not the problem", () => {
    const g = new Governor(0.1);
    play(g, (x) => 40 - 9 * x.level, 6);
    expect(g.level).toBeGreaterThan(0);
  });
  it("accepts a screen that is held at 30 frames per second", () => {
    const g = new Governor(0.1);
    play(g, () => 33.3, 12);
    expect([g.scale, g.level]).toEqual([1, 0]);
  });
  it("does not take a chip that needs 31 and then 21 ms for such a screen, though a 60 Hz one shows 33 both times", () => {
    const g = new Governor(0.1), shown = (ms: number) => Math.ceil(ms / 16.67 - 0.01) * 16.67;
    play(g, (x) => shown(5 + 26 * x.scale - 2 * Math.min(2, x.level)), 12);
    expect(shown(5 + 26 * g.scale - 2 * Math.min(2, g.level))).toBeLessThan(17);
  });
  it("wants a smooth picture again once the battery saver is off", () => {
    const g = new Governor(0.1);
    play(g, () => 33.3, 6);
    play(g, () => 16.7, 6);
    g.newScene();
    play(g, (x) => 5 + 34 * x.scale, 12);
    expect(5 + 34 * g.scale).toBeLessThan(23);
  });
  it("says so when nothing helps", () => {
    expect(play(new Governor(0.1), () => 90, 15)).toContain("slow");
    expect(play(new Governor(0.1), () => 600, 8)).toContain("stuck");
  });
  it("recovers after a passing load", () => {
    const g = new Governor(0.1);
    play(g, () => 200, 3);
    expect(g.scale).toBeLessThan(0.2);
    play(g, () => 9, 60);
    expect([g.scale, g.level]).toEqual([1, 0]);
  });
});
