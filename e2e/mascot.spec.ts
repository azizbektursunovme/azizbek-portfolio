import { expect, test } from "@playwright/test";

test.describe("cat mascot narrative", () => {
  test("desktop: Hero cat is visible before scroll, reacts on scroll, and reverses back to sit", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");

    const cat = page.getByTestId("hero-cat");
    const dot = page.getByTestId("hero-copper-dot");
    await expect(cat).toBeVisible();
    await expect(dot).toBeVisible();
    await expect(cat).toHaveAttribute("data-phase", "sit");

    const catBox = (await cat.boundingBox())!;
    expect(catBox.y + catBox.height).toBeLessThanOrEqual(900);

    // Scroll slightly: cat crouches to bat the copper dot.
    await page.evaluate(() => window.scrollTo(0, 120));
    await expect(cat).toHaveAttribute("data-phase", "crouch");

    // Scroll further: dot rolls and cat walks after it.
    await page.evaluate(() => window.scrollTo(0, 320));
    await expect(cat).toHaveAttribute("data-phase", "walk");

    // Scroll back to top: reverses smoothly back to sitting.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(cat).toHaveAttribute("data-phase", "sit");
  });

  test("desktop: paw trails, fleeting tail peek, and footer cat + Copy email replay work", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");

    // Entry paw trail stamps in as we scroll past Hero into Selected work.
    const entryTrail = page.getByTestId("paw-trail-entry");
    await entryTrail.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 180));
    await expect(entryTrail.getByTestId("paw-print").first()).toHaveAttribute("data-visible", "true");

    // Tail peek rises into view at the Websites -> Branding border.
    const tail = page.getByTestId("tail-peek");
    await tail.scrollIntoViewIfNeeded();
    await expect(tail).toHaveAttribute("data-visible", "true");

    // Footer cat custom element upgrades and exposes its accessible replay button.
    const footer = page.locator("#site-footer");
    await footer.scrollIntoViewIfNeeded();
    const footerCat = page.getByTestId("footer-cat");
    await expect(footerCat).toBeVisible();
    await expect.poll(() =>
      page.evaluate(() => Boolean(customElements.get("portfolio-cat"))),
    ).toBe(true);
    const replayBtn = footerCat.locator("button");
    await expect(replayBtn).toBeVisible();
    await replayBtn.click();

    // Clicking "Copy email" dispatches portfolio:email-copied without error.
    const copiedEvent = page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          document.addEventListener("portfolio:email-copied", () => resolve(true), { once: true });
          setTimeout(() => resolve(false), 3000);
        }),
    );
    const copyBtn = page.locator("#contact").getByTestId("copy-email");
    await copyBtn.scrollIntoViewIfNeeded();
    await copyBtn.click();
    expect(await copiedEvent).toBe(true);
  });

  test("mobile 390px: Hero cat fits in first viewport with zero horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en");

    const cat = page.getByTestId("hero-cat");
    await expect(cat).toBeVisible();
    const box = (await cat.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(844);

    // Scroll through the entire page and verify zero horizontal overflow.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
    });
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(390);
  });

  test("reduced motion: Hero cat stays static on scroll and paw prints stay statically visible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");

    const cat = page.getByTestId("hero-cat");
    await expect(cat).toHaveAttribute("data-phase", "sit");
    await page.evaluate(() => window.scrollTo(0, 320));
    await expect(cat).toHaveAttribute("data-phase", "sit");

    const entryTrail = page.getByTestId("paw-trail-entry");
    await expect(entryTrail.getByTestId("paw-print").first()).toHaveAttribute("data-visible", "true");
  });
});
