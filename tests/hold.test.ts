import { afterEach, beforeEach, expect, it, vi } from "vitest";

const style = { overflow: "" };
beforeEach(() => { vi.resetModules(); style.overflow = ""; vi.stubGlobal("document", { documentElement: { style } }); });
afterEach(() => vi.unstubAllGlobals());

it("keeps the page still until the last one has let go, in whatever order", async () => {
  const { holdPage } = await import("@/lib/hold");
  const menu = holdPage(), card = holdPage();
  expect(style.overflow).toBe("hidden");
  menu();
  menu();
  expect(style.overflow).toBe("hidden");
  card();
  expect(style.overflow).toBe("");
});
