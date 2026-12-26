import { expect, test } from "@playwright/test";
import { projects } from "../data/projects";

const pages = ["/en", ...projects.filter((p) => p.caseStudy).map((p) => `/en/work/${p.slug}`)];
/** Projects whose live URL must never be linked (not live yet, or not deployed). */
const hidden = projects.filter((p) => p.links.liveStatus !== "live" && p.links.live).map((p) => p.links.live!);

for (const path of pages) {
  test(`links on ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);

    for (const url of hidden) await expect(page.locator(`a[href^="${url}"]`)).toHaveCount(0);

    const blank = page.locator("a[target=_blank]");
    const n = await blank.count();
    for (let i = 0; i < n; i++) {
      await expect(blank.nth(i)).toHaveAttribute("rel", /\bnoopener\b/);
    }
  });
}

test("a live project's case page links to its site in a new tab", async ({ page }) => {
  for (const [slug, url] of [["hirara", "https://hirara.uz"], ["8iz", "https://8iz-yangi.vercel.app"]]) {
    await page.goto(`/en/work/${slug}`);
    const live = page.getByTestId("case-meta").locator(`a[href="${url}"]`);
    await expect(live).toHaveCount(1);
    await expect(live).toHaveAttribute("target", "_blank");
  }
});

test("brand guide PDFs are download links", async ({ page }) => {
  await page.goto("/en/work/cleanpro");
  const guide = page.locator('a[href="/work/cleanpro/guide.pdf"]').first();
  await expect(guide).toHaveAttribute("download", /.*/);
});
