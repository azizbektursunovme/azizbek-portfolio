import { expect, test } from "@playwright/test";

test.describe("panther mascot narrative", () => {
  test("desktop: Hero Panther scrubs rise -> bite -> chew -> swallow on scroll and reverses to idle", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");

    const stage = page.getByTestId("hero-panther-stage");
    await expect(stage).toHaveAttribute("data-phase", "idle");

    const heroHeight = await page.locator("#intro").evaluate((el) => el.getBoundingClientRect().height);
    const span = heroHeight - 900;
    expect(span).toBeGreaterThan(400);

    // 1. Rise wide-jaw
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(span * 0.16));
    await expect(stage).toHaveAttribute("data-phase", "rise");
    await expect(page.getByTestId("hero-panther-art")).toBeVisible();

    // 2. Bite clamp & blood spray
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(span * 0.36));
    await expect(stage).toHaveAttribute("data-phase", "bite");

    // 3. Chew & rip
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(span * 0.56));
    await expect(stage).toHaveAttribute("data-phase", "chew");

    // 4. Smug swallow & word eaten
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(span * 0.74));
    await expect(stage).toHaveAttribute("data-phase", "swallow");

    // 5. Reverse scroll back to top restores idle & full headline
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(stage).toHaveAttribute("data-phase", "idle");
    await expect(page.getByTestId("hero-bitten-word")).toBeVisible();
  });

  test("desktop: claw slashes, tail peek, and Footer Panther click + Copy email work", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");

    const entry = page.getByTestId("claw-trail-entry");
    await entry.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 200));
    await expect(entry.getByTestId("claw-mark").first()).toHaveAttribute("data-visible", "true");

    const tail = page.getByTestId("panther-tail-peek");
    await tail.scrollIntoViewIfNeeded();
    await expect(tail).toHaveAttribute("data-visible", "true");

    const footer = page.locator("#site-footer");
    await footer.scrollIntoViewIfNeeded();
    const fp = page.getByTestId("footer-panther");
    await expect(fp).toBeVisible();
    await fp.locator("button").click();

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

  test("mobile 390px: zero horizontal overflow across Hero bite and Footer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en");

    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 450) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("reduced motion: Hero stays static and claw trails stay statically visible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");

    const stage = page.getByTestId("hero-panther-stage");
    await expect(stage).toHaveAttribute("data-phase", "idle");
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect(stage).toHaveAttribute("data-phase", "idle");

    const entry = page.getByTestId("claw-trail-entry");
    await expect(entry.getByTestId("claw-mark").first()).toHaveAttribute("data-visible", "true");
  });
});
