import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { archive, projects } from "@/data/projects";

const at = (file: string) => path.join(process.cwd(), "public", file);

/** Every picture in the data that says how large it is. */
function sized(x: unknown, out = new Map<string, number>()): Map<string, number> {
  if (x && typeof x === "object") {
    const { src, width, height } = x as { src?: unknown; width?: number; height?: number };
    if (typeof src === "string" && /\.(webp|png|jpe?g)$/.test(src) && width && height) out.set(src, width / height);
    Object.values(x).forEach((v) => sized(v, out));
  }
  return out;
}

describe("pictures", () => {
  it("have the shape the data says, or the page would jump and the picture be squeezed", async () => {
    const all = sized([projects, archive]);
    expect(all.size).toBeGreaterThan(20);
    for (const [src, ratio] of all) {
      const { width, height } = await sharp(at(src)).metadata();
      expect(Math.abs(width / height / ratio - 1), `${src} is ${width}×${height}`).toBeLessThan(0.01);
    }
  });

  /** The longest run of rows that are all one plain colour, as a share of a screenful (16:10). */
  const emptiest = async (file: string) => {
    const { data, info } = await sharp(file).resize({ width: 64 }).greyscale().raw().toBuffer({ resolveWithObject: true });
    let run = 0, most = 0;
    for (let y = 0; y < info.height; y++) {
      const row = data.subarray(y * info.width, (y + 1) * info.width);
      run = Math.max(...row) - Math.min(...row) < 5 ? run + 1 : 0;
      most = Math.max(most, run);
    }
    return most / (info.width / 1.6);
  };
  it("of whole sites have no empty stretch longer than most of a screen: nobody should scroll through nothing", async () => {
    const small = readdirSync(at("journey/s")).filter((f) => f.endsWith(".webp"));
    expect(small.length).toBeGreaterThan(8);
    for (const f of small) {
      const large = at(`work/${f.replace(".webp", "")}/desktop-full.webp`);
      for (const file of [at(`journey/s/${f}`), ...(existsSync(large) ? [large] : [])]) expect(await emptiest(file), file).toBeLessThan(0.75);
    }
  });
});
