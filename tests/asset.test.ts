import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import config from "../next.config";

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

  it("are told of by the configuration: a fingerprint for every folder, and what the packed ones are", async () => {
    const env = config.env as Record<string, string>, headers = await config.headers!();
    for (const dir of ["/journey/city", "/journey/room/s", "/work/8iz"]) expect(JSON.parse(env.ASSET_PRINTS)[dir], dir).toMatch(/^[\da-f]{8}$/);
    const packed = Object.entries(JSON.parse(env.ASSET_SIZES) as Record<string, number>);
    expect(packed.length).toBeGreaterThan(0);
    for (const [file, size] of packed) {
      expect(size).toBe(plain(file).length);
      expect(headers.find((h) => h.source === `${file}.br`)?.headers).toContainEqual({ key: "Content-Encoding", value: "br" });
    }
    // What may be kept for good must be asked for with a fingerprint, or an old file would stay with visitors for a year.
    const lasting = headers.filter((h) => h.headers.some((x) => x.value.includes("immutable")));
    expect(lasting.length).toBeGreaterThan(0);
    for (const h of lasting) expect(h.has, h.source).toEqual([{ type: "query", key: "v" }]);
  });
});
