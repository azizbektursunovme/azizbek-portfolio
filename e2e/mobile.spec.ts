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

test("the still page is one screen: name, work and contacts, nothing below but the footer", async ({ page }) => {
  await page.goto("/en");
  const still = page.getByTestId("still");
  await expect(still.getByRole("heading", { level: 1 })).toHaveText(profile.name);
  await expect(still.getByRole("navigation", { name: "Work" }).getByRole("link")).toHaveCount(projects.filter((p) => p.caseStudy || p.links.liveStatus === "live").length);
  for (const n of ["Telegram", "Instagram", "LinkedIn", "Email", "Download CV"]) await expect(still.getByRole("link", { name: n })).toHaveCount(1);
  for (const id of ["work", "websites", "branding", "ads", "about", "contact"]) await expect(page.locator(`#${id}`)).toHaveCount(0);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});
