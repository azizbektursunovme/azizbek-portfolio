import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forget, grab, nextTexture, screenOptions } from "@/components/journey/screens";

/** Pictures decoded and not closed again. */
let open = 0;
const bitmap = () => { open++; let shut = false; return { width: 8, height: 8, close() { if (!shut) open--; shut = true; } }; };
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  open = 0;
  screenOptions.tiny = false;
  vi.useFakeTimers();
  vi.stubGlobal("createImageBitmap", async () => bitmap());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("project pictures", () => {
  it("are asked for again after a dropped connection, and not for ever", async () => {
    let asked = 0;
    vi.stubGlobal("fetch", async () => { if (++asked < 3) throw new TypeError("network"); return new Response("x"); });
    const shown = vi.fn(), me = {};
    grab(me, "/a.webp", new AbortController().signal, shown);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked).toBe(3);
    nextTexture()!.dispose();
    expect(shown).toHaveBeenCalledOnce();

    asked = -99;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    grab(me, "/b.webp", new AbortController().signal, shown);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(asked).toBe(-95);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
  it("leave nothing behind when nobody wants them any more", async () => {
    vi.stubGlobal("fetch", async () => new Response("x"));
    const me = {}, gone = new AbortController();
    // Waiting for a free frame when the world is taken down.
    grab(me, "/a.webp", gone.signal, () => {});
    await settle();
    expect(open).toBe(1);
    forget(me);
    expect(open).toBe(0);
    expect(nextTexture()).toBeUndefined();
    // Still on its way then.
    grab(me, "/b.webp", gone.signal, () => {});
    gone.abort();
    await settle();
    expect(open).toBe(0);
    expect(nextTexture()).toBeUndefined();
  });
});
