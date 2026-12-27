import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

// Dark paper (#0d0c0b) and light paper (#ececea) as computed styles.
const DARK_PAPER = "rgb(13, 12, 11)";
const LIGHT_PAPER = "rgb(236, 236, 234)";

/** browser.newContext() with the project's baseURL, so relative paths work. */
const ctx = (browser: Browser, options: BrowserContextOptions = {}) =>
  browser.newContext({ baseURL: test.info().project.use.baseURL, ...options });

const bodyBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.describe("theme", () => {
  test("first visit is light, whatever the OS prefers", async ({ browser }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      const context = await ctx(browser, { colorScheme });
      const page = await context.newPage();
      await page.goto("/en");
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      expect(await bodyBackground(page)).toBe(LIGHT_PAPER);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("light");
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#ececea");
      await context.close();
    }
  });

  test("without JavaScript the page is still light", async ({ browser }) => {
    const context = await ctx(browser, { javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await bodyBackground(page)).toBe(LIGHT_PAPER);
    await context.close();
  });

  test("toggle switches to dark, persists across reloads, and switches back", async ({ page }) => {
    await page.goto("/en");
    const toggle = page.getByRole("button", { name: "Switch to dark theme" });
    await expect(toggle).toBeVisible();
    await toggle.click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bodyBackground(page)).toBe(DARK_PAPER);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("dark");
    await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bodyBackground(page)).toBe(DARK_PAPER);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0d0c0b");

    // The choice follows the visitor to other pages.
    await page.goto("/en/work/fragrise");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await bodyBackground(page)).toBe(LIGHT_PAPER);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("a stored dark choice is applied before first paint (no hydration warning)", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("/en");
    // Read the attribute as soon as the document is parsed: the head script has run already.
    expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe("dark");
    await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
    expect(errors.filter((e) => /hydrat/i.test(e))).toEqual([]);
  });

  test("a dark choice lasts when one leaves the CV or a page that does not exist", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    for (const from of ["/en/nothing-here", "/cv"]) {
      await page.goto(from);
      await page.locator('a[href="/en"]').last().click();
      await expect(page.getByTestId("still")).toBeVisible();
      await expect(page.locator("html"), from).toHaveAttribute("data-theme", "dark");
    }
  });

  test("toggle is in the bar at a 375px mobile viewport, keyboard operable, 44px target", async ({ browser }) => {
    const context = await ctx(browser, { viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    await page.goto("/en");
    const toggle = page.getByRole("button", { name: "Switch to dark theme" });
    await expect(toggle).toBeVisible();
    await expect(toggle).toBeInViewport();
    const box = await toggle.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await context.close();
  });

  test("music begins with the first click, on any page, and the speaker button stops it for good", async ({ page }) => {
    // The element is never in the page, so what is played and paused is noted here.
    await page.addInitScript(() => {
      const w = window as unknown as { music: HTMLMediaElement | null };
      w.music = null;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { if ("music" in this.dataset) w.music = this; return play.call(this); };
    });
    const playing = () => page.evaluate(() => { const m = (window as unknown as { music: HTMLMediaElement | null }).music; return m ? !m.paused : null; });
    await page.goto("/en/work/hirara");
    expect(await playing()).toBeNull();
    await page.getByRole("heading", { level: 1 }).click();
    await expect.poll(playing).toBe(true);
    const speaker = page.getByTestId("sound-toggle");
    await speaker.click();
    await expect(speaker).toHaveAccessibleName("Turn sound on");
    await expect.poll(playing).toBe(false);
    await page.reload();
    await page.getByRole("heading", { level: 1 }).click();
    await page.waitForTimeout(400);
    expect(await playing()).toBeNull();
  });

  test("on a phone the speaker is in the menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto("/en/work/hirara");
    await expect(page.getByTestId("sound-toggle")).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "Turn sound off" }).click();
    await expect(page.getByRole("button", { name: "Turn sound on" })).toBeVisible();
  });

  test("the printable CV stays light", async ({ page }) => {
    await page.goto("/cv");
    expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBeNull();
  });
});
