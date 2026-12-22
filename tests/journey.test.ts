import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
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
  it("is written in all three languages with Uzbek letters spelled right", () => {
    for (const v of [...Object.values(journeyCopy), ...journeyStops.flatMap((s) => [s.name, s.action, s.line, ...(s.coda ? [s.coda] : [])])]) {
      expect(v.en && v.ru && v.uz).toBeTruthy();
      expect(v.uz).not.toMatch(/[og]['‘’`]/i);
    }
    for (const words of [journeyTape.en, journeyTape.ru, journeyTape.uz]) expect(words).toHaveLength(5);
  });
});
