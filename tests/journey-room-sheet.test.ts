import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROOM_SHEET } from "@/components/journey/roomShots";

describe("the workshop's photograph sheet", () => {
  it("gives every corner of every fixed surface a place", () => {
    const file = readFileSync(`public${ROOM_SHEET.corners}`), n = file.readUInt32LE(0);
    const counts = Array.from({ length: n }, (_, i) => file.readUInt32LE(4 + i * 4));
    expect(n).toBeGreaterThan(5);
    expect(counts.every((c) => c > 0 && c % 3 === 0)).toBe(true);
    expect(file.length).toBe(4 + n * 4 + counts.reduce((a, b) => a + b, 0) * 4);
  });
});
