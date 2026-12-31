import { expect, test, type Page } from "@playwright/test";

/*
 * The 3D walk ("walk" project in playwright.config.ts). Software WebGL draws
 * slowly, so these specs check behaviour, not smoothness. The site itself skips
 * the walk on software WebGL; ?3d=1 insists on it.
 */
test.use({ viewport: { width: 640, height: 400 } });
// Generous: where the processor does the drawing a single frame may take a second or two.
test.describe.configure({ timeout: 240_000 });

const stage = (page: Page) => page.getByTestId("journey");
/** Lengths of the worlds before the aeroplane together (LENGTHS in Journey.tsx). */
const END = 5.2;
/** The spider before the entrance, unless it has already gone by itself. */
const past = async (page: Page) => {
  const skip = page.getByRole("button", { name: "Skip intro" });
  if (await skip.isVisible()) await skip.click({ timeout: 5_000 }).catch(() => {});
  await expect(page.getByTestId("intro")).toHaveCount(0, { timeout: 60_000 });
};
/** Says yes at the entrance and waits until the walk is there. */
const enter = async (page: Page) => {
  await past(page);
  // Drawn on the processor every walk is slow, and the notice that says so would lie over what is to be clicked.
  await page.addStyleTag({ content: "[data-testid=journey] [role=status] { display: none }" });
  await page.getByRole("button", { name: "Yes, let me in" }).click();
  await expect(stage(page)).toHaveAttribute("data-gate", "open", { timeout: 100_000 });
  await expect(stage(page)).toHaveAttribute("data-phase", "ready");
};
/** `at`: how far along, in world lengths. */
const walkTo = (page: Page, at: number) =>
  page.evaluate((k) => {
    const el = document.querySelector<HTMLElement>("[data-testid=journey]")!;
    window.scrollTo({ top: el.offsetTop + (el.offsetHeight - window.innerHeight) * k, behavior: "instant" });
  }, at / END);

/** Waits until the glide to where the page is scrolled to is over. */
const arrive = (page: Page) => {
  const place = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-testid=journey] [style*='--walk']")?.style.getPropertyValue("--walk"));
  return expect.poll(async () => { const a = await place(); await page.waitForTimeout(700); return a !== undefined && a === (await place()); }, { timeout: 100_000 }).toBe(true);
};

test("three taps break a block, then it opens its project", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en?3d=1");
  await enter(page);
  // The name goes along from the first step.
  const name = page.locator("header [data-wordmark]");
  await expect(name).toBeVisible();
  await walkTo(page, 0.43);

  const blocks = page.locator('[data-testid=journey] button[data-show="true"]:not([data-aside])');
  await expect(blocks).toHaveCount(3, { timeout: 60_000 });
  const hirara = page.locator("[data-testid=journey] button[data-show]").nth(1);
  for (const left of [2, 1]) {
    await hirara.dispatchEvent("click");
    await expect(hirara).toHaveAccessibleName(`Break the block: ${left} taps left`);
  }
  await hirara.dispatchEvent("click");
  await expect(hirara).toHaveAccessibleName(/^Hirara/);

  await hirara.dispatchEvent("click");
  const card = page.getByRole("dialog", { name: "Hirara" });
  await expect(card).toBeVisible();
  await expect(card).toBeFocused();
  await expect(card.getByRole("link", { name: "Read the case" })).toHaveAttribute("href", "/en/work/hirara");
  await expect(card).toContainText("to look through the site");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(hirara).toBeFocused();
  // There is no way out into another page: the walk is the site.
  await expect(page.getByRole("link", { name: /skip the walk/i })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("nothing follows the walk, and the name goes along to its far end", async ({ page }) => {
  // A link into one of the old sections opens the walk as well.
  await page.goto("/en?3d=1#work");
  await enter(page);
  await expect(page.getByTestId("still")).toBeHidden();
  await expect(page.locator("#site-footer")).toBeHidden();
  const below = await stage(page).evaluate((el) => document.documentElement.scrollHeight - (el.getBoundingClientRect().bottom + window.scrollY));
  expect(Math.abs(below)).toBeLessThanOrEqual(1);
  const name = page.locator("header [data-wordmark]");
  await expect(name).toBeVisible();
  const workshop = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" });
  await workshop.click();
  await expect(workshop).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await expect(workshop).not.toHaveAttribute("aria-busy", { timeout: 100_000 });
  await walkTo(page, END);
  await expect(name).toBeVisible({ timeout: 100_000 });
  await expect(page.locator('[data-testid=journey] a[href="?3d=0"]:not([role=status] a)')).toHaveCount(0);
});

test("one still screen stands in where the walk cannot run", async ({ page }) => {
  await page.goto("/en?3d=0");
  await expect(stage(page)).toHaveCount(0);
  await expect(page.getByTestId("still").getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.locator("header [data-wordmark]")).toBeVisible();
});

test("8iz opens with a link to its live store", async ({ page }) => {
  await page.goto("/en?3d=1");
  await enter(page);
  const iz = page.locator("[data-testid=journey] button[data-show]").nth(4);
  await walkTo(page, 1.55);
  await expect(iz).toHaveAttribute("data-show", "true", { timeout: 100_000 });
  for (let i = 0; i < 4; i++) await iz.dispatchEvent("click");
  const card = page.getByRole("dialog", { name: "8iz" });
  await expect(card.getByRole("link", { name: "Open the live site" })).toHaveAttribute("href", "https://8iz-yangi.vercel.app");
});

test("the world keys hop to the television world, where a dial tunes a project in", async ({ page }) => {
  await page.goto("/en?3d=1");
  await enter(page);
  const hop = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "Behind the Glass" });
  await hop.click();
  await expect(hop).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  const set = page.locator("[data-testid=journey] button[data-show]").nth(6);
  await expect(set).toHaveAttribute("data-show", "true", { timeout: 100_000 });
  await expect(set).toHaveAccessibleName("Turn the dial: 3 taps left");
  for (let i = 0; i < 4; i++) await set.dispatchEvent("click");
  await expect(page.getByRole("dialog", { name: "Resepio" })).toBeVisible();
});

test("things in the workshop open, turn through the work they hold and close again", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en?3d=1");
  await enter(page);
  const hop = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" });
  await hop.click();
  await expect(hop).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await walkTo(page, END);
  const monitor = page.locator("[data-thing=monitor]");
  await expect(monitor).toHaveAttribute("data-show", "true", { timeout: 100_000 });
  await expect(monitor).toHaveAccessibleName("Monitor: Who I am, and websites");

  await monitor.dispatchEvent("click");
  // The visitor walks over first, so the card takes a moment.
  const card = page.getByRole("dialog");
  await expect(card).toHaveAccessibleName("Azizbek Tursunov", { timeout: 100_000 });
  await expect(card).toBeFocused();
  await expect(card).toContainText("1 / 8");
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card).toHaveAccessibleName("T-Logistics");
  await expect(card.getByRole("link", { name: "Visit site" })).toHaveAttribute("href", "https://t-logisticsinc.com");
  // Two back is the last one.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(card).toHaveAccessibleName("8iz");
  await expect(card.getByRole("link", { name: "Visit site" })).toHaveAttribute("href", "https://8iz-yangi.vercel.app");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(monitor).toBeFocused();

  await page.locator("[data-thing=phone]").dispatchEvent("click");
  await expect(card.getByRole("link", { name: "Telegram" })).toHaveAttribute("href", /^https:\/\/t\.me\//, { timeout: 100_000 });
  await card.getByRole("button", { name: "Back to the room" }).click();
  // The lamp only turns day into evening.
  await page.locator("[data-thing=lamp]").dispatchEvent("click");
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("one button ends the scrolling in the workshop, and the keys walk at once", async ({ page }) => {
  await page.goto("/en?3d=1");
  await enter(page);
  // Just through the star, as a visitor who scrolls there stands.
  await walkTo(page, 4.89);
  const steer = page.getByRole("button", { name: /^Take control/ });
  await expect(steer).toBeInViewport({ timeout: 100_000, ratio: 1 });
  await expect(stage(page)).not.toHaveAttribute("data-roam");
  await steer.click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  await expect(steer).toHaveCount(0);
  // Holding W brings the desk closer: its things spread apart on the screen.
  const gap = async () => (await page.locator("[data-thing=rollup]").boundingBox())!.x - (await page.locator("[data-thing=film]").boundingBox())!.x;
  for (const id of ["rollup", "film"]) await expect(page.locator(`[data-thing=${id}]`)).toHaveAttribute("data-show", "true", { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const before = await gap(), at = await page.evaluate(() => window.scrollY);
  await page.keyboard.down("w");
  await expect.poll(gap, { timeout: 60_000 }).toBeGreaterThan(before * 1.1);
  await page.keyboard.up("w");
  expect(await page.evaluate(() => window.scrollY)).toBe(at);
});

test("the gate in the workshop leads to an aeroplane that ends above the clouds with the contacts", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en?3d=low");
  await enter(page);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await worlds.getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  await page.getByRole("button", { name: /^Got a project/ }).click();
  await expect(stage(page)).toHaveAttribute("data-fly", "gate");
  await expect(stage(page)).toHaveAttribute("data-fly", "up", { timeout: 100_000 });
  await expect(worlds.getByRole("button", { name: "Above the Clouds" })).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "Skip the flight" }).click();
  const letter = page.getByRole("region", { name: "Got a project? Come aboard." });
  await expect(letter).toBeVisible({ timeout: 100_000 });
  await expect(letter).toBeFocused();
  await expect(letter.getByRole("link", { name: "Write to me" })).toHaveAttribute("href", /^mailto:.+@.+/);
  for (const name of ["Telegram", "LinkedIn", "Instagram"]) await expect(letter.getByRole("link", { name })).toHaveAttribute("href", /^https:/);
  // The page may have been moved a little meanwhile, by focus or zoom.
  await page.evaluate(() => window.scrollBy(0, -60));
  await letter.getByRole("button", { name: "Back to the workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  await expect(stage(page)).not.toHaveAttribute("data-fly");
  expect(errors).toEqual([]);
});

test("the fifth key flies straight up from the first world, and one can walk it again from there", async ({ page }) => {
  await page.goto("/en?3d=low");
  await enter(page);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await worlds.getByRole("button", { name: "Above the Clouds" }).click();
  await expect(stage(page)).toHaveAttribute("data-fly", "up", { timeout: 100_000 });
  await expect(page.getByRole("region", { name: "Got a project? Come aboard." })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Walk it again" }).click();
  await expect(stage(page)).not.toHaveAttribute("data-fly", /./, { timeout: 100_000 });
  await expect(worlds.getByRole("button", { name: "Lantern Valley" })).toHaveAttribute("aria-current", "step", { timeout: 60_000 });
});

test("a world key takes one tap, also while another finger holds the stick", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/en?3d=1");
  await enter(page);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await worlds.getByRole("button", { name: "The Workshop" }).tap();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  const middle = async (l: ReturnType<typeof page.locator>, id: number) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, id }; };
  const stick = await middle(page.locator("[data-stick]"), 1), key = await middle(worlds.getByRole("button", { name: "Behind the Glass" }), 2);
  const fingers = await context.newCDPSession(page);
  await fingers.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [stick] });
  await fingers.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [stick, key] });
  await fingers.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(worlds.getByRole("button", { name: "Behind the Glass" })).toHaveAttribute("aria-current", "step");
  await context.close();
});

test("leafing through a card moves neither its buttons nor its edges", async ({ page }) => {
  await page.goto("/en?3d=1");
  await enter(page);
  await page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  await page.locator("[data-thing=phone]").dispatchEvent("click");
  const card = page.getByRole("dialog"), next = card.getByRole("button", { name: "Next" });
  await expect(card).toBeVisible({ timeout: 60_000 });
  for (const [width, height] of [[1366, 768], [360, 649], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(1200);
    const place = async () => JSON.stringify([await card.boundingBox(), await next.boundingBox()]);
    const first = await place(), names = new Set<string>();
    const edge = (await card.boundingBox())!, back = (await card.getByRole("button", { name: "Back to the room" }).boundingBox())!;
    expect(back.x + back.width, `the way back is on the card at ${width}`).toBeLessThanOrEqual(edge.x + edge.width - 8);
    for (let i = 0; i < 13; i++) {
      names.add((await card.getAttribute("aria-label"))!);
      expect(await place(), `leaf ${i + 1} at ${width}`).toBe(first);
      await next.click();
    }
    expect(names.size).toBe(13);
  }
});

test("on a touch screen a stick walks the workshop", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/en?3d=low");
  await enter(page);
  await page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" }).click();
  const stick = page.locator("[data-stick]");
  await expect(stick).toBeInViewport({ timeout: 100_000, ratio: 1 });
  const box = (await stick.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  const monitor = page.locator("[data-thing=monitor]");
  await expect(monitor).toHaveAttribute("data-show", "true", { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const before = (await monitor.boundingBox())!.y;
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 45, id: 1 }] });
  await expect.poll(async () => Math.abs((await monitor.boundingBox())!.y - before), { timeout: 60_000 }).toBeGreaterThan(8);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await context.close();
});

test("the fourth world key leads straight to walking about", async ({ page }) => {
  await page.goto("/en?3d=1");
  await enter(page);
  await page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
});

test("the workshop is walked with the mouse: turn, step, open what is pointed at, leave by the star", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en?3d=1");
  await enter(page);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await worlds.getByRole("button", { name: "The Workshop" }).click();
  await expect(worlds.getByRole("button", { name: "The Workshop" })).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await walkTo(page, END);
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  const thing = (id: string) => page.locator(`[data-thing=${id}]`);
  await expect(thing("monitor")).toHaveAttribute("data-show", "true", { timeout: 60_000 });

  // The monitor itself, just under its label.
  const label = (await thing("monitor").boundingBox())!;
  await page.mouse.click(label.x + label.width / 2, label.y + label.height + 14);
  const card = page.getByRole("dialog");
  await expect(card).toHaveAccessibleName("Azizbek Tursunov", { timeout: 100_000 });
  await expect(card).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);

  // Dragging to the right brings the left wall into view.
  await expect(thing("monitor")).toHaveAttribute("data-show", "true", { timeout: 60_000 });
  await expect(thing("truck")).toHaveAttribute("data-show", "false");
  await page.mouse.move(200, 330);
  await page.mouse.down();
  await page.mouse.move(420, 330, { steps: 8 });
  await page.mouse.move(600, 330, { steps: 8 });
  await page.mouse.up();
  await expect(thing("truck")).toHaveAttribute("data-show", "true", { timeout: 60_000 });

  // The wheel takes a step instead of scrolling the page away.
  const at = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(at);

  await thing("door").dispatchEvent("click");
  await expect(worlds.getByRole("button", { name: "Inside the Wire" })).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await expect(stage(page)).not.toHaveAttribute("data-roam");
  expect(errors).toEqual([]);
});

test("in the first worlds one looks aside by dragging, and goes from site to site", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/en?3d=low");
  await enter(page);
  await walkTo(page, 0.43);
  const tags = page.locator("[data-testid=journey] button[data-show]:not([data-aside]):not([data-thing])");
  const shown = () => tags.evaluateAll((l) => l.slice(0, 3).map((b) => (b as HTMLElement).dataset.show === "true"));
  await expect.poll(async () => (await shown()).some(Boolean), { timeout: 100_000 }).toBe(true);
  // A narrow window does not hold all three: turning to either side brings the outer ones in.
  const sweep = async (dx: number) => {
    // Beside the world keys, which are buttons of their own.
    const x = dx > 0 ? 40 : 290;
    await page.mouse.move(x, 520);
    await page.mouse.down();
    await page.mouse.move(x + dx, 520, { steps: 5 });
    await page.mouse.up();
  };
  const at = await page.evaluate(() => window.scrollY);
  await sweep(270);
  await expect.poll(async () => (await shown())[0], { timeout: 60_000 }).toBe(true);
  await sweep(-270);
  await sweep(-270);
  await expect.poll(async () => (await shown())[2], { timeout: 60_000 }).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(at);

  for (let i = 0; i < 4; i++) await tags.nth(0).dispatchEvent("click");
  const card = page.getByRole("dialog");
  await expect(card).toHaveAccessibleName("Workers", { timeout: 60_000 });
  await expect(card).toContainText("1 / 3");
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card).toHaveAccessibleName("Hirara");
  // Sideways over the picture leads on as well, and up and down does not.
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await page.mouse.move(120, 205, { steps: 5 });
  await page.mouse.up();
  await expect(card).toHaveAccessibleName("Z&N");
  await expect(card).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(card).toHaveAccessibleName("Workers");
  await page.mouse.move(200, 260);
  await page.mouse.down();
  await page.mouse.move(204, 130, { steps: 5 });
  await page.mouse.up();
  await expect(card).toHaveAccessibleName("Workers");
});

test("the way out of an opened site is in view on small screens, for every site of a world", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/en?3d=low");
  await enter(page);
  const hop = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "Behind the Glass" });
  await hop.click();
  await expect(hop).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await expect(hop).not.toHaveAttribute("aria-busy", { timeout: 100_000 });
  const set = page.locator("[data-testid=journey] button[data-show]:not([data-aside]):not([data-thing])").nth(6);
  for (let i = 0; i < 4; i++) await set.dispatchEvent("click");
  const card = page.getByRole("dialog"), out = card.getByRole("button", { name: "Keep walking" });
  for (const name of ["Resepio", "AI Agent Laboratory", "Xarajat"]) {
    await expect(card).toHaveAccessibleName(name, { timeout: 60_000 });
    for (const [width, height] of [[360, 640], [320, 568], [412, 700]]) {
      await page.setViewportSize({ width, height });
      await expect(out).toBeInViewport({ ratio: 1 });
      await expect(card.getByRole("link", { name: "Open the live site" })).toBeInViewport({ ratio: 1 });
      // In the window is not enough: it must not be cut off by the card either.
      expect(await out.evaluate((b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.bottom - 3); return b.contains(t); }), `${name} ${width}x${height}`).toBe(true);
    }
    await card.getByRole("button", { name: "Next" }).click();
  }
  await out.click();
  await expect(card).toHaveCount(0);
});

test("one can sit down in the chair, turn round in it and stand up again", async ({ page }) => {
  await page.goto("/en?3d=low");
  await enter(page);
  await page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  const chair = page.locator("[data-thing=chair]"), up = page.getByRole("button", { name: /^Stand up/ });
  await expect(chair).toHaveAccessibleName("Chair: Sit down");
  await expect(up).toHaveCount(0);
  await chair.dispatchEvent("click");
  await expect(up).toBeVisible({ timeout: 100_000 });
  // From the chair the chair itself has no label; things around still open.
  await expect(chair).toHaveAttribute("data-show", "false");
  await page.mouse.move(420, 120);
  await page.mouse.down();
  await page.mouse.move(120, 120, { steps: 6 });
  await page.mouse.up();
  await expect(up).toBeVisible();
  await up.click();
  await expect(up).toHaveCount(0, { timeout: 60_000 });
  await expect(stage(page)).toHaveAttribute("data-roam", "true");
});

test("before the entrance the pointer grows legs, and leaves by itself or at any key", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en?3d=lite");
  const intro = page.getByTestId("intro"), gate = page.getByTestId("gate");
  await expect(intro).toContainText("Just a cursor?");
  // Really drawn, by the worker.
  await expect(intro).toHaveAttribute("data-intro", "on", { timeout: 30_000 });
  await expect(intro.locator("canvas")).toHaveCount(1);
  // The graphics chip is all its own: no world is built before it is over.
  expect(await page.evaluate(() => performance.getEntriesByType("mark").filter((m) => m.name.startsWith("journey:")).length)).toBe(0);
  // What lies behind it cannot be reached.
  expect(await gate.evaluate((el: HTMLElement) => el.inert)).toBe(true);
  await expect(intro).toHaveCount(0, { timeout: 60_000 });
  expect(await gate.evaluate((el: HTMLElement) => el.inert)).toBe(false);

  await page.reload();
  await expect(intro).toHaveAttribute("data-intro", "on", { timeout: 30_000 });
  // The key ends the intro and does not yet answer the question behind it.
  await page.keyboard.press("y");
  await expect(intro).toHaveCount(0, { timeout: 5_000 });
  await expect(stage(page)).toHaveAttribute("data-gate", "shut");
  expect(errors).toEqual([]);
});

test("a computer builds every world once, whichever way one walks", async ({ page }) => {
  await page.goto("/en?3d=mid");
  await enter(page);
  const keys = page.getByRole("navigation", { name: "Worlds" }).getByRole("button");
  for (const i of [1, 2, 3, 4, 2, 0]) {
    await keys.nth(i).click();
    await expect(keys.nth(i)).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
    await expect(keys.nth(i)).not.toHaveAttribute("aria-busy", { timeout: 100_000 });
  }
  const raised = await page.evaluate(() => performance.getEntriesByType("mark").map((m) => m.name).filter((n) => n.startsWith("journey:raise:")).sort());
  expect(raised).toEqual([0, 1, 2, 3, 4].map((i) => `journey:raise:${i}`));
});

test("the sites in the corridor open at a tap, one after another", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en?3d=low");
  await enter(page);
  const hop = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "Inside the Wire" });
  await hop.click();
  await expect(hop).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await expect(hop).not.toHaveAttribute("aria-busy", { timeout: 100_000 });
  await walkTo(page, 3.7);
  const site = page.locator("[data-testid=journey] button[data-show]:not([data-aside]):not([data-thing])").nth(9);
  await expect(site).toHaveAttribute("data-show", "true", { timeout: 100_000 });
  // Nothing to break or to tune first.
  await expect(site).toHaveAccessibleName(/^DAVR GROUP/i);
  await site.dispatchEvent("click");
  const card = page.getByRole("dialog");
  for (const name of [/^DAVR GROUP/i, /ConvertBoost/i, /CleanPro/i, /Silk Road/i]) {
    await expect(card).toHaveAccessibleName(name, { timeout: 60_000 });
    await card.getByRole("button", { name: "Next" }).click();
  }
  await expect(card).toHaveAccessibleName(/^DAVR GROUP/i);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the entrance asks one question, and Y answers it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/hydrat/i.test(m.text())) errors.push(m.text()); });
  await page.goto("/en?3d=1");
  await past(page);
  const gate = page.getByTestId("gate");
  await expect(gate.getByRole("heading", { name: "Are you ready?" })).toBeVisible();
  await expect(gate).toContainText("13 projects · 16 things to open");
  await expect(gate).toContainText("640 × 400");
  await expect(gate.getByRole("button", { name: "Turn sound off" })).toBeVisible();
  await expect(page.getByRole("banner")).toBeHidden();
  // Only what the browser can move without the main thread, which is busy building.
  const moving = await gate.evaluate((el) => [...new Set(el.getAnimations({ subtree: true }).flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap(Object.keys)))]);
  expect(moving.filter((k) => !["offset", "computedOffset", "easing", "composite", "transform", "opacity"].includes(k))).toEqual([]);
  // Nothing scrolls and nothing of the walk can be reached before the answer.
  await page.mouse.move(320, 100);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const keys = page.locator('nav[aria-label="Worlds"] button');
  expect(await keys.first().evaluate((b: HTMLButtonElement) => { b.focus(); return document.activeElement === b; })).toBe(false);
  const reached: string[] = [];
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press("Tab");
    reached.push(await page.evaluate(() => document.activeElement?.textContent ?? ""));
  }
  expect(reached).toEqual(["sound on", "YYes, let me in"]);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(stage(page)).toHaveAttribute("data-phase", "ready", { timeout: 100_000 });
  await expect(stage(page)).toHaveAttribute("data-gate", "shut");
  await page.keyboard.press("y");
  await expect(gate).toHaveCount(0, { timeout: 100_000 });
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Worlds" })).toBeVisible();
  expect(await keys.first().evaluate((b: HTMLButtonElement) => { b.focus(); return document.activeElement === b; })).toBe(true);
  expect(errors).toEqual([]);
});

test("the walk is heard once the visitor is in, keys click when pressed, and the speaker button silences it for good", async ({ page }) => {
  // Counts what is really started, by length: single sounds are short, the air of a place is a six-second loop.
  await page.addInitScript(() => {
    const w = window as unknown as { heard: { short: number; air: number; ctx: AudioContext[] } };
    w.heard = { short: 0, air: 0, ctx: [] };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if ((this.buffer?.duration ?? 0) > 5) w.heard.air++; else w.heard.short++; return start.apply(this, a as []); };
    const Ctx = window.AudioContext;
    window.AudioContext = class extends Ctx { constructor(o?: AudioContextOptions) { super(o); w.heard.ctx.push(this); } };
  });
  type Heard = { short: number; air: number; ctx: AudioContext[] };
  const heard = () => page.evaluate(() => { const h = (window as unknown as { heard: Heard }).heard; return { short: h.short, air: h.air, state: h.ctx.map((c) => c.state) }; });
  await page.goto("/en?3d=1");
  await expect(stage(page)).toHaveAttribute("data-phase", "ready", { timeout: 100_000 });
  expect(await heard()).toEqual({ short: 0, air: 0, state: [] });
  await enter(page);
  await expect.poll(async () => (await heard()).air).toBeGreaterThan(0);
  expect((await heard()).short).toBeGreaterThan(0);

  // In front of the globe, the floor is a keyboard.
  await walkTo(page, 2.35);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await expect(worlds.getByRole("button", { name: "Behind the Glass" })).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await arrive(page);
  const before = (await heard()).short;
  await page.mouse.click(330, 385);
  await expect.poll(async () => (await heard()).short, { timeout: 60_000 }).toBeGreaterThan(before);

  const speaker = page.getByTestId("sound-toggle");
  await expect(speaker).toBeInViewport();
  await speaker.click();
  await expect(speaker).toHaveAccessibleName("Turn sound on");
  await expect.poll(async () => (await heard()).state).toEqual(["suspended"]);
  const quiet = (await heard()).short;
  await page.mouse.click(330, 385);
  await page.waitForTimeout(1200);
  expect((await heard()).short).toBe(quiet);
  // Remembered, and M is the same switch.
  await page.reload();
  await past(page);
  await expect(page.getByTestId("gate").getByRole("button", { name: "Turn sound on" })).toBeVisible();
  await page.keyboard.press("m");
  await expect(page.getByTestId("gate").getByRole("button", { name: "Turn sound off" })).toBeVisible();
});

test.describe("on a small phone", () => {
  test.use({ viewport: { width: 360, height: 640 } });
  test("name, speaker and menu fit side by side at the end of the walk", async ({ page }) => {
    await page.goto("/en?3d=1");
    await enter(page);
    await page.evaluate(() => document.documentElement.setAttribute("data-journey", "end"));
    await expect(page.locator("header [data-wordmark]")).toBeVisible();
    await expect(page.getByTestId("sound-toggle")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Open menu" })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("nothing is built before the answer, and the page stays one screen tall", async ({ page }) => {
    await page.goto("/en?3d=1");
    await expect(stage(page)).toHaveAttribute("data-phase", "idle");
    await expect(page.getByText("nothing here moves until you say yes")).toBeVisible();
    const h = await stage(page).evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeLessThanOrEqual(401);
    await enter(page);
  });
});

test("an old phone gets the lightest version of the walk by itself", async ({ page }) => {
  // The chip's name is what the choice goes by; the drawing is still done here.
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, get = P.getParameter;
    P.getParameter = function (k: number) { return k === 0x9246 || k === 0x1f01 ? "Adreno (TM) 506" : get.call(this, k); };
  });
  // Insisting, or a busy machine would find itself too slow even for that one and show the pictures.
  await page.goto("/en?3d=1");
  await expect(page.getByTestId("gate")).toContainText("lite detail");
  await enter(page);
  await expect(page.locator("header")).toBeVisible();
});

test("a machine that draws WebGL on its processor gets the still page", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("#still-name")).toBeInViewport();
  await expect(stage(page)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-journey");
});

test("3D code that never arrives leaves the page usable", async ({ page }) => {
  await page.route("**/_next/static/chunks/**", async (route) => {
    const loading = await page.evaluate(() => !!document.querySelector('[data-phase="loading"]')).catch(() => false);
    return loading ? route.abort() : route.continue();
  });
  await page.goto("/en?3d=1");
  await expect(stage(page)).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator("#still-name")).toBeInViewport();
});

test("a lost graphics context is rebuilt once, then the page falls back to the still page", async ({ page }) => {
  await page.goto("/en?3d=1");
  await enter(page);
  const lose = () => page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-testid=journey] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await lose();
  await expect(stage(page)).toHaveAttribute("data-phase", "loading");
  await expect(stage(page)).toHaveAttribute("data-phase", "ready", { timeout: 100_000 });
  await lose();
  await expect(stage(page)).toHaveCount(0);
  await expect(page.locator("#still-name")).toBeInViewport();
});

test("a graphics context lost while the first world is still being built does not leave the visitor at the gate", async ({ page }) => {
  await page.goto("/en?3d=1");
  await expect(stage(page)).toHaveAttribute("data-phase", "loading");
  // As soon as there is something to lose.
  await page.waitForFunction(() => performance.getEntriesByName("journey:raise:0").length > 0, null, { timeout: 60_000 });
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-testid=journey] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await enter(page);
  expect(await page.evaluate(() => performance.getEntriesByName("journey:raise:0").length)).toBe(2);
});

test("the workshop can be walked although the aeroplane never arrives", async ({ page }) => {
  await page.route("**/journey/{jet,sky}/**", (route) => route.abort());
  await page.goto("/en?3d=low");
  await enter(page);
  await page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  // A step back towards the star, and in again.
  await walkTo(page, 4.89);
  const steer = page.getByRole("button", { name: /^Take control/ });
  await expect(steer).toBeInViewport({ timeout: 60_000, ratio: 1 });
  await steer.click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 60_000 });
});

test("changing one's mind before the aeroplane is there leads to the other world", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // It is still on its way.
  await page.route("**/journey/{jet,sky}/**", () => {});
  await page.goto("/en?3d=low");
  await enter(page);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await worlds.getByRole("button", { name: "Above the Clouds" }).click();
  await expect(stage(page)).toHaveAttribute("data-fly", "gate");
  await worlds.getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).not.toHaveAttribute("data-fly");
  // The workshop is marked at once; there one is when it has been built.
  await expect(worlds.getByRole("button", { name: "The Workshop" })).toHaveAttribute("aria-current", "step");
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  expect(errors).toEqual([]);
});

test("the name in the header leads straight back to the first world, not through all the others", async ({ page }) => {
  await page.goto("/en?3d=low");
  await enter(page);
  const worlds = page.getByRole("navigation", { name: "Worlds" });
  await worlds.getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  // Every world one is in from here on.
  await page.evaluate(() => {
    const keys = document.querySelector("nav[aria-label=Worlds]")!, been: string[] = ((window as unknown as { been: string[] }).been = []);
    new MutationObserver(() => { const now = keys.querySelector("[aria-current]")?.getAttribute("aria-label"); if (now && now !== been[been.length - 1]) been.push(now); }).observe(keys, { attributes: true, subtree: true });
  });
  await page.locator("header [data-wordmark] a").click();
  const valley = worlds.getByRole("button", { name: "Lantern Valley" });
  await expect(valley).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
  await expect(valley).not.toHaveAttribute("aria-busy", { timeout: 100_000 });
  await expect(stage(page)).not.toHaveAttribute("data-roam");
  expect((await page.evaluate(() => (window as unknown as { been: string[] }).been)).filter((n) => !/Workshop|Valley/.test(n))).toEqual([]);
});

test("the menu can be closed when a card has opened under it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/en?3d=low");
  await enter(page);
  await page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" }).click();
  await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
  // The visitor walks over to it first; meanwhile they open the menu.
  await page.locator("[data-thing=monitor]").dispatchEvent("click");
  const menu = page.getByRole("button", { name: /menu/i });
  await menu.click();
  const card = page.getByRole("dialog", { includeHidden: true });
  await expect(card).toHaveCount(1, { timeout: 100_000 });
  await menu.click();
  await expect(page.locator("#mobile-menu")).toBeHidden();
  await card.getByRole("button", { name: "Back to the room" }).click();
  await expect(card).toHaveCount(0);
});

test("turning the phone does not move the visitor to another world", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/en?3d=low");
  await enter(page);
  await walkTo(page, 1.6);
  const share = () => page.evaluate((end) => { const el = document.querySelector<HTMLElement>("[data-testid=journey]")!; return ((window.scrollY - el.offsetTop) / (el.offsetHeight - window.innerHeight)) * end; }, END);
  await expect.poll(share).toBeCloseTo(1.6, 1);
  for (const [width, height] of [[700, 390], [390, 700]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    expect(Math.abs((await share()) - 1.6)).toBeLessThan(0.03);
  }
});

test("WebGL without the page's scripts still shows the page", async ({ page }) => {
  await page.route("**/_next/static/chunks/**", (route) => route.abort());
  await page.goto("/en?3d=1");
  await expect(page.locator("#still-name")).toBeInViewport({ timeout: 15_000 });
  await expect(page.getByTestId("still").getByRole("link", { name: "Telegram" }).first()).toBeVisible();
  await expect(page.locator("header")).toBeVisible();
});

test.describe("coming back from a case", () => {
  test.use({ viewport: { width: 800, height: 450 } });
  test("Back returns to the same spot without building the world again", async ({ page }) => {
    await page.goto("/en?3d=mid");
    await enter(page);
    await walkTo(page, 0.43);
    const hirara = page.locator("[data-testid=journey] button[data-show]").nth(1);
    await expect(hirara).toHaveAttribute("data-show", "true", { timeout: 100_000 });
    for (let i = 0; i < 4; i++) await hirara.dispatchEvent("click");
    const at = await page.evaluate(() => window.scrollY);
    await page.getByRole("dialog", { name: "Hirara" }).getByRole("link", { name: "Read the case" }).click();
    await expect(page).toHaveURL(/\/en\/work\/hirara/);
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-phase", "ready", { timeout: 5_000 });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(at);
    await expect(hirara).toHaveAccessibleName(/^Hirara/);
    expect(await page.evaluate(() => performance.getEntriesByName("journey:built:0").length)).toBe(1);
  });
  test("a phone, which has to build the walk anew, begins with the world one was in", async ({ page }) => {
    await page.goto("/en?3d=low");
    await enter(page);
    const key = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Green Avenue" });
    await key.click();
    await expect(key).toHaveAttribute("aria-current", "step", { timeout: 100_000 });
    const iz = page.locator("[data-testid=journey] button[data-show]").nth(4);
    await walkTo(page, 1.55);
    await expect(iz).toHaveAttribute("data-show", "true", { timeout: 100_000 });
    for (let i = 0; i < 4; i++) await iz.dispatchEvent("click");
    await page.getByRole("dialog", { name: "8iz" }).getByRole("link", { name: "Read the case" }).click();
    await expect(page).toHaveURL(/\/en\/work\/8iz/);
    await page.evaluate(() => performance.clearMarks());
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-phase", "ready", { timeout: 100_000 });
    await expect(key).toHaveAttribute("aria-current", "step");
    expect(await page.evaluate(() => performance.getEntriesByType("mark").map((m) => m.name).filter((n) => n.startsWith("journey:raise:"))[0])).toBe("journey:raise:1");
  });
  test("in the workshop one goes on walking about", async ({ page }) => {
    await page.goto("/en?3d=mid");
    await enter(page);
    const key = page.getByRole("navigation", { name: "Worlds" }).getByRole("button", { name: "The Workshop" });
    await key.click();
    await expect(stage(page)).toHaveAttribute("data-roam", "true", { timeout: 100_000 });
    await page.locator("[data-thing=monitor]").dispatchEvent("click");
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible({ timeout: 100_000 });
    for (let i = 0; i < 7 && !(await card.getByRole("link", { name: "Read the case" }).count()); i++) await card.getByRole("button", { name: "Next" }).click();
    await card.getByRole("link", { name: "Read the case" }).click();
    await expect(page).toHaveURL(/\/en\/work\//);
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-phase", "ready", { timeout: 5_000 });
    await expect(key).toHaveAttribute("aria-current", "step");
    await expect(stage(page)).toHaveAttribute("data-roam", "true");
    await expect(page.getByRole("button", { name: /^Got a project/ })).toBeVisible();
  });
});

test("a visitor who outruns the loading waits at a closed gate, then walks through", async ({ page }) => {
  // Hold back only the avenue's code (recognised by one of its paints).
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/_next/static/chunks/**", async (route) => {
    const res = await route.fetch();
    if ((await res.text()).includes("#8fa3a6")) await held;
    await route.fulfill({ response: res });
  });
  await page.goto("/en?3d=1");
  await enter(page);
  const keys = page.getByRole("navigation", { name: "Worlds" }).getByRole("button");
  await walkTo(page, 1.15);
  await expect(keys.nth(1)).toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  // The page itself is alive meanwhile.
  await expect(page.getByRole("button", { name: "Turn sound off" })).toBeVisible();
  release();
  await expect(keys.nth(1)).not.toHaveAttribute("aria-busy", { timeout: 100_000 });
  await expect(stage(page).getByText("The Green Avenue", { exact: true }).last()).toBeVisible();
});
