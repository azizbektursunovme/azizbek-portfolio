import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { projects } from "@/data/projects";

describe("sitemap", () => {
  const entries = sitemap();
  const urls = entries.map((e) => e.url);
  const cases = projects.filter((p) => p.caseStudy);
  it("lists the home page and every case page", () => {
    expect(entries).toHaveLength(1 + cases.length);
    expect(urls).toContain("https://azizbektursunov.uz/en");
    for (const c of cases) expect(urls).toContain(`https://azizbektursunov.uz/en/work/${c.slug}`);
  });
  it("names English as the only language", () => {
    expect(Object.keys(entries[0].alternates?.languages ?? {}).sort()).toEqual(["en", "x-default"]);
  });
});

describe("robots", () => {
  it("allows all and points to sitemap", () => {
    const r = robots();
    expect(r.sitemap).toBe("https://azizbektursunov.uz/sitemap.xml");
  });
});
