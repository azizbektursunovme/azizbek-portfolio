import { describe, expect, it } from "vitest";
import { card } from "@/components/journey/Gate";

describe("the entrance names the visitor's own graphics card", () => {
  it.each([
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)", "NVIDIA GeForce RTX 3060"],
    ["ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E92) Direct3D11 vs_5_0 ps_5_0, D3D11)", "Intel UHD Graphics 630"],
    ["ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)", "AMD Radeon Graphics"],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "Apple M2"],
    ["Adreno (TM) 740", "Adreno 740"],
    ["Mali-G78", "Mali-G78"],
    ["Apple GPU", "Apple GPU"],
    [null, "unknown"],
  ])("%s", (raw, name) => expect(card(raw)).toBe(name));
  it("keeps very long names on one line", () => expect(card("x".repeat(90)).length).toBeLessThanOrEqual(34));
});
