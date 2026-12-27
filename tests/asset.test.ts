import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

const plain = (f: string) => readFileSync(`public${f}`);

describe("files under public/", () => {
  it.each(["/journey/jet/jet.bin", "/journey/room/walls.bin"])("%s has an up-to-date packed copy beside it", (f) => {
    const packed = plain(`${f}.br`);
    expect(brotliDecompressSync(packed).equals(plain(f))).toBe(true);
    expect(packed.length).toBeLessThan(plain(f).length * 0.6);
  });

  it("carry the fingerprint of their folder", async () => {
    vi.resetModules();
    vi.stubEnv("ASSET_PRINTS", JSON.stringify({ "/journey/city": "1a2b3c4d" }));
    const { asset } = await import("@/lib/asset");
    expect(asset("/journey/city/c00.webp")).toBe("/journey/city/c00.webp?v=1a2b3c4d");
    expect(asset("/journey/room/walls.webp")).toBe("/journey/room/walls.webp");
    vi.unstubAllEnvs();
  });

  it("come plain when a server does not say that they are packed", async () => {
    vi.resetModules();
    vi.stubEnv("ASSET_SIZES", JSON.stringify({ "/a.bin": 8 }));
    const { numbers } = await import("@/lib/asset");
    const asked: string[] = [];
    const server = (says: boolean) => async (url: string) => { asked.push(url); return new Response(new Uint8Array(url.endsWith(".br") && !says ? 3 : 8)); };
    expect((await numbers("/a.bin", server(true))).byteLength).toBe(8);
    expect(asked.splice(0)).toEqual(["/a.bin.br"]);
    expect((await numbers("/a.bin", server(false))).byteLength).toBe(8);
    expect(asked).toEqual(["/a.bin.br", "/a.bin"]);
    vi.unstubAllEnvs();
  });
});
