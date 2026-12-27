/**
 * Everything that is made of the logo (lib/mark.ts): the browser tab's icons and the mouse pointers of the site.
 * Run after a change to it: npx tsx scripts/logo.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { BRAND, MARK } from "../lib/mark";

const { ink, red } = BRAND;
const png = (svg: string, size: number, pressed = false) => sharp(Buffer.from(svg), { density: 72 * 8 }).resize(size, size).png({ compressionLevel: 9, palette: pressed }).toBuffer();

// ---- icons ----
/** The mark in the middle of a square of 64; `tall` is its height. Its weight lies left of its middle, so it stands a little to the right. */
const icon = (tall: number, round: number) => {
  const k = tall / MARK.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${round}" fill="#fff"/><g transform="translate(${(32 - (MARK.width * k) / 2 + 1).toFixed(2)} ${(32 - tall / 2).toFixed(2)}) scale(${k.toFixed(4)})"><path fill="${ink}" d="${MARK.a}"/><path fill="${red}" d="${MARK.t}"/></g></svg>`;
};

/** An .ico that holds PNG files. */
function ico(files: { size: number; data: Buffer }[]) {
  const head = Buffer.alloc(6 + 16 * files.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(files.length, 4);
  let at = head.length;
  files.forEach(({ size, data }, i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size, o);
    head.writeUInt8(size, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(data.length, o + 8);
    head.writeUInt32LE(at, o + 12);
    at += data.length;
  });
  return Buffer.concat([head, ...files.map((f) => f.data)]);
}

// ---- pointers ----
/** 32 px is the most that every browser shows; the tip is the point that clicks. */
const pointer = (tall: number, x: number, y: number, a: string, t: string, more = "") => {
  const k = tall / MARK.height, rim = 1.5 / k;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g transform="translate(${x} ${y}) scale(${k})"><path d="${MARK.whole}" fill="#fff" stroke="#fff" stroke-width="${2 * rim}" stroke-linejoin="round"/><path d="${MARK.a}" fill="${a}"/><path d="${MARK.t}" fill="${t}"/></g>${more}</svg>`;
};
const mark = (d: string, c: string) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#fff" stroke-width="5"/><path d="${d}" stroke="${c}" stroke-width="2.2"/></g>`;
const sides = "M5.5 11.5L2.8 16L5.5 20.5M26.5 11.5L29.2 16L26.5 20.5";
const POINTERS = {
  arrow: pointer(27, 2, 2, ink, red),
  link: pointer(27, 2, 2, red, ink),
  grab: pointer(21, 9, 5, ink, red, mark(sides, ink)),
  hold: pointer(21, 9, 5, red, ink, mark(sides, red)),
  wait: pointer(27, 2, 2, ink, red, mark("M19 4H19.01M24 4H24.01M29 4H29.01", ink)),
};

async function main() {
  writeFileSync("app/icon.svg", icon(50, 14));
  writeFileSync("app/apple-icon.png", await png(icon(42, 0), 180));
  writeFileSync("app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(icon(56, 10), size) })))));
  mkdirSync("public/cursor", { recursive: true });
  for (const [name, svg] of Object.entries(POINTERS)) {
    writeFileSync(`public/cursor/${name}.png`, await png(svg, 32, true));
    writeFileSync(`public/cursor/${name}@2x.png`, await png(svg, 64, true));
  }
}
void main();
