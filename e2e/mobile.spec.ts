import { expect, test } from "@playwright/test";
import { profile } from "../data/profile";
import { projects } from "../data/projects";

const NAV = [/^Telegram/, /^Instagram/, /^LinkedIn/, /^Email$/];

test.use({ viewport: { width: 390, height: 844 } });

test("no horizontal overflow at 390px", async ({ page }) => {
  await page.goto("/en");
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(390);
});

test("menu button opens and closes a menu with every way to get in touch", async ({ page }) => {
  await page.goto("/en");
  const button = page.getByRole("button", { name: /menu/i });
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  // aria-controls only points at an id that exists.
  await expect(button).not.toHaveAttribute("aria-controls", /.*/);

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(button).toHaveAttribute("aria-controls", "mobile-menu");
  const menu = page.locator("#mobile-menu");
  await expect(menu).toBeVisible();

  // Focus moves into the sheet; the page behind is inert.
  await expect(menu.getByRole("link", { name: /^Telegram/ })).toBeFocused();
  await expect(page.locator("#main")).toHaveAttribute("inert", "");
  await expect(page.locator("#site-footer")).toHaveAttribute("inert", "");
  const links = menu.getByRole("navigation", { name: "Main" }).getByRole("link");
  await expect(links).toHaveText(NAV);
  await expect(menu.getByRole("link", { name: /Download CV/ })).toHaveAttribute(
    "href",
    "/Azizbek_Tursunov_CV.pdf",
  );
  await expect(menu.getByRole("link", { name: /Download CV/ })).toHaveAttribute("download", "");

  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);

  // Choosing an item closes the menu.
  await button.click();
  await menu.getByRole("link", { name: "Email", exact: true }).click();
  await expect(menu).toBeHidden();
});

test("the menu leaves the page where it was, and closes when the name is pressed", async ({ page }) => {
  await page.goto("/en");
  const button = page.getByRole("button", { name: /menu/i }), at = () => page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: "instant" }));
  // By the mouse itself: click() would scroll the page for a button in a sticky bar.
  const box = (await button.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#mobile-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#mobile-menu")).toBeHidden();
  expect(await at()).toBe(900);
  await button.click();
  await page.locator("header [data-wordmark] a").click();
  await expect(page.locator("#mobile-menu")).toBeHidden();
});

test("back to the top is a ride, not a jump", async ({ page }) => {
  await page.goto("/en");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  const from = await page.evaluate(() => window.scrollY);
  await page.getByRole("link", { name: "Back to top" }).click();
  const soon = await page.evaluate(() => new Promise<number>((r) => setTimeout(() => r(window.scrollY), 60)));
  expect(soon).toBeGreaterThan(0);
  expect(soon).toBeLessThanOrEqual(from);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("desktop nav lists items in order with CV and no language switch", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(NAV);
  await expect(nav.getByRole("link", { name: /^Telegram/ })).toHaveAttribute("href", profile.telegram);
  await expect(nav.getByRole("link", { name: "Email" })).toHaveAttribute("href", `mailto:${profile.email}`);
  await expect(page.locator("a[hreflang]")).toHaveCount(0);
  await expect(page.getByRole("banner").getByRole("link", { name: /Download CV/ })).toHaveAttribute("download", "");
});

test("where 3D cannot run the walk comes in pictures: five worlds with their work, and the contacts", async ({ page }) => {
  await page.goto("/en");
  const still = page.getByTestId("still");
  await expect(still.getByRole("heading", { level: 1 })).toHaveText(profile.name);
  await expect(still.locator("[data-world]")).toHaveCount(5);
  // Whatever can be opened from the walk can be opened from here.
  for (const p of projects.filter((x) => x.links.liveStatus === "live")) await expect(still.locator(`a[href="${p.links.live}"]`), p.slug).toHaveCount(1);
  for (const n of ["Telegram", "Instagram", "LinkedIn", "Email", "Download CV"]) await expect(still.getByRole("link", { name: n }).last()).toBeVisible();
  for (const id of ["work", "websites", "branding", "ads", "about", "contact"]) await expect(page.locator(`#${id}`)).toHaveCount(0);
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
  // The rows of cards are swiped sideways; their pictures load as they come in.
  await page.evaluate(async () => { for (const row of document.querySelectorAll("[data-testid=still] ul")) { row.scrollIntoView(); for (let x = 0; x < row.scrollWidth; x += 200) { row.scrollLeft = x; await new Promise((r) => setTimeout(r, 50)); } } });
  await expect.poll(() => still.locator("img").evaluateAll((l) => l.filter((i) => !(i as HTMLImageElement).naturalWidth).length)).toBe(0);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});

test("no page is wider than the phone: a browser would shrink the whole of it to show the rest", async ({ browser }) => {
  // Only a real phone, or one that is emulated as such, widens its view for what sticks out.
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  for (const path of ["/en?3d=0", "/en/work/t-logistics", "/en/work/davr-group", "/en/work/cleanpro", "/en/nothing-here", "/cv"]) {
    await page.goto(path);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth]), path).toEqual([360, 360]);
  }
  await context.close();
});
