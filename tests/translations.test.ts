import { describe, expect, test } from "vitest";
import * as about from "../data/about";
import * as experience from "../data/experience";
import * as hero from "../data/hero";
import * as journey from "../data/journey";
import * as nav from "../data/nav";
import * as profile from "../data/profile";
import * as projects from "../data/projects";
import * as sections from "../data/sections";
import * as seo from "../data/seo";
import { locales } from "../i18n/dictionaries";

/* The site is in English only: no text in data/ carries another language, and none is empty. */

const texts: { path: string; text: string }[] = [];
const keys = new Set<string>();
(function walk(v: unknown, path: string, seen: Set<unknown>) {
  if (typeof v === "string") texts.push({ path, text: v });
  if (typeof v !== "object" || v === null || seen.has(v)) return;
  seen.add(v);
  for (const [k, x] of Object.entries(v)) {
    if (!Array.isArray(v)) keys.add(k);
    walk(x, `${path}.${k}`, seen);
  }
})({ about, experience, hero, journey, nav, profile, projects, sections, seo }, "data", new Set());

describe("English only", () => {
  test("en is the one language", () => {
    expect(locales).toEqual(["en"]);
    expect([...keys].filter((k) => k === "ru" || k === "uz")).toEqual([]);
  });
  test("every text is there and in Latin script", () => {
    const copy = texts.filter((t) => /\.en(\.\d+)?$/.test(t.path));
    expect(copy.length).toBeGreaterThan(200);
    expect(copy.filter((t) => !t.text.trim()).map((t) => t.path)).toEqual([]);
    expect(texts.filter((t) => /[А-Яа-яЁё]/.test(t.text)).map((t) => t.path)).toEqual([]);
  });
});
