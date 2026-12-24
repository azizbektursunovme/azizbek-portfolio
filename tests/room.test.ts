import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { projects } from "@/data/projects";
import { roomFor } from "@/data/room";
import type { Locale } from "@/data/types";

const locales: Locale[] = ["en", "ru", "uz"];
const onDisk = (p: string) => existsSync(path.join(process.cwd(), "public", p));

describe("the workshop", () => {
  test.each(locales)("%s: every thing holds something, with all its files on disk", (locale) => {
    const room = roomFor(locale);
    expect(room.items).toHaveLength(16);
    for (const item of room.items) {
      expect(item.samples.length, item.id).toBeGreaterThan(0);
      expect(item.name && item.holds, item.id).toBeTruthy();
      for (const s of item.samples) {
        expect(s.title, item.id).toBeTruthy();
        for (const f of [s.show.image, s.show.small, s.show.video]) if (f) expect(onDisk(f), f).toBe(true);
        for (const l of s.links ?? []) {
          expect(l.label, l.href).toBeTruthy();
          if (l.kind === "file") expect(onDisk(l.href), l.href).toBe(true);
        }
      }
    }
  });

  test("every project is somewhere in the room", () => {
    const titles = new Set(roomFor("en").items.flatMap((i) => i.samples.map((s) => s.title)));
    for (const p of projects) expect(titles.has(p.title), p.slug).toBe(true);
  });

  test("a site that is not live is never linked", () => {
    const hidden = projects.filter((p) => p.links.liveStatus !== "live" && p.links.live).map((p) => p.links.live!);
    const links = roomFor("en").items.flatMap((i) => i.samples.flatMap((s) => s.links ?? []));
    for (const l of links) expect(hidden.some((h) => l.href.startsWith(h)), l.href).toBe(false);
  });

  test("case links stay in the visitor's language", () => {
    for (const l of roomFor("uz").items.flatMap((i) => i.samples.flatMap((s) => s.links ?? []))) if (l.kind === "case") expect(l.href).toMatch(/^\/uz\/work\//);
  });
});
