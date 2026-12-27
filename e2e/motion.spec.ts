import { expect, test, type Locator } from "@playwright/test";

/**
 * Content must never stay hidden when animations don't run.
 * Playwright's toBeVisible() treats opacity:0 as visible, so we also
 * check the effective opacity (the product of the element's and all its
 * ancestors' computed opacity).
 */
async function effectiveOpacity(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    let o = 1;
    for (let n: Element | null = el; n; n = n.parentElement) {
      o *= parseFloat(getComputedStyle(n).opacity);
    }
    return o;
  });
}

async function expectShown(locator: Locator) {
  await expect(locator).toBeVisible();
  await expect.poll(() => effectiveOpacity(locator), { timeout: 5000 }).toBeGreaterThan(0.99);
}

const modes = [
  { name: "reduced motion", options: { reducedMotion: "reduce" as const } },
  { name: "JavaScript disabled", options: { javaScriptEnabled: false } },
];

for (const mode of modes) {
  test.describe(mode.name, () => {
    test.use(mode.options);

    test("hero title is visible", async ({ page }) => {
      await page.goto("/en");
      await expectShown(page.getByRole("heading", { level: 1 }));
    });

    test("header, nav and footer are visible", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/en");
      const nav = page.getByRole("navigation", { name: "Main" });
      await expectShown(nav.getByRole("link", { name: /^Telegram/ }));
      await expectShown(page.getByRole("link", { name: /Download CV/ }).first());
      const footer = page.locator("footer");
      await footer.scrollIntoViewIfNeeded();
      await expectShown(footer.getByText(/^© \d{4} Azizbek Tursunov$/));
    });

    test("the work and the contacts are visible", async ({ page }) => {
      await page.goto("/en");
      const still = page.getByTestId("still");
      await expectShown(still.getByRole("link", { name: /Hirara/ }).first());
      await expectShown(still.getByRole("link", { name: "Telegram" }).first());
    });
  });
}

test.describe("script failsafe", () => {
  test("if the app never hydrates, html.js is dropped", async ({ page }) => {
    // The inline script still runs, but no client chunk loads, so React never hydrates.
    await page.route("**/_next/static/chunks/**", (route) => route.abort());
    await page.goto("/en");
    const html = page.locator("html");
    await expect(html).toHaveClass(/(^|\s)js(\s|$)/);
    await expect(html).not.toHaveClass(/(^|\s)js(\s|$)/, { timeout: 6000 });
    await expectShown(page.getByRole("heading", { level: 1 }));
  });

  test("without IntersectionObserver, html.js is never set", async ({ page }) => {
    await page.addInitScript(() => {
      // @ts-expect-error simulate an old browser
      delete window.IntersectionObserver;
    });
    // Check only the inline flag script: keep the app bundle out of it.
    await page.route("**/_next/static/chunks/**", (route) => route.abort());
    await page.goto("/en");
    await expect(page.locator("html")).not.toHaveClass(/(^|\s)js(\s|$)/);
    await expectShown(page.getByRole("heading", { level: 1 }));
  });

  test("hydrated pages keep html.js", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("data-hydrated", "");
    await page.waitForTimeout(3500);
    await expect(page.locator("html")).toHaveClass(/(^|\s)js(\s|$)/);
  });
});
