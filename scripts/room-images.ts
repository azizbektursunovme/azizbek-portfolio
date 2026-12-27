/*
 * Pictures for the 3D workshop, cut from files that are already in public/:
 * the resume, pages of the two brand guides, the trailer sides, brand boards.
 * Needs `pdftoppm` (poppler) on the machine. Run: npx tsx scripts/room-images.ts
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

const pub = path.join(process.cwd(), "public");
const out = path.join(pub, "journey/room");
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), "room-"));

const page = async (pdf: string, n: number, name: string, width: number) => {
  const base = path.join(tmp, name);
  execFileSync("pdftoppm", ["-r", "170", "-f", `${n}`, "-l", `${n}`, "-singlefile", "-png", path.join(pub, pdf), base]);
  // The book's pages are a little taller than a slide: its first and last rows go on to the edge. The paper is a hair
  // taller than its page too: that one bare row is not to be copied on.
  const { width: w = 0, height: h = 0 } = await sharp(`${base}.png`).metadata(), more = pdf.includes("cleanpro") ? Math.max(0, Math.round((w / 1.6 - h) / 2)) : 0;
  const bare = more ? 1 : 0;
  await sharp(await sharp(`${base}.png`).extract({ left: 0, top: 0, width: w, height: h - bare }).extend({ top: more, bottom: more + bare, extendWith: "copy" }).png().toBuffer()).resize({ width }).webp({ quality: 82 }).toFile(path.join(out, `${name}.webp`));
};

/** For phones: as wide as these are ever drawn there. They are what every visitor loads on coming in. */
const SMALL: [string, number][] = [["work/cleanpro/kit", 1100], ["work/cleanpro/card-front", 1150], ["work/cleanpro/card-back", 1150], ["work/fragrise/app-social", 700], ["journey/room/cv", 780], ["journey/room/clients", 1000]];
async function smaller() {
  mkdirSync(path.join(out, "s"), { recursive: true });
  for (const [file, width] of SMALL) await sharp(path.join(pub, `${file}.webp`)).resize({ width }).webp({ quality: 84 }).toFile(path.join(out, "s", `${path.basename(file)}.webp`));
}

async function main() {
  // After a change to one of those pictures alone: npx tsx scripts/room-images.ts small
  if (process.argv[2] === "small") return smaller();
  await page("Azizbek_Tursunov_CV.pdf", 1, "cv", 1100);
  for (const n of [2, 3, 7, 9, 11]) await page("work/cleanpro/guide.pdf", n, `guide-cleanpro-${n}`, 1400);
  for (const n of [1, 2, 4, 7]) await page("work/davr-group/guide.pdf", n, `guide-davr-${n}`, 1000);
  // The painted side of the trailer, without cab and wheels.
  await sharp(path.join(pub, "work/davr-group/trailer-mockup.png")).extract({ left: 626, top: 122, width: 1414, height: 214 }).resize({ width: 1024 }).webp({ quality: 86 }).toFile(path.join(out, "trailer-davr.webp"));
  for (const [slug, file, name] of [["davr-group", "brand-preview.png", "brand-davr"]])
    await sharp(path.join(pub, "work", slug, file)).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(out, `${name}.webp`));
  // The brands' marks on one sheet, two by three, printed in ink.
  const marks = ["davr-group/mark-mono.svg", "fragrise/mark-mono.svg", "cleanpro/logo-graphite.svg", "t-logistics/mark.svg", "gfs-group/mark-mono.png"];
  const W = 1500, H = 1050, cw = 640, ch = 260;
  const ink = await Promise.all(marks.map((m) => sharp(path.join(pub, "work", m), { density: 300 }).resize({ width: m.includes("t-logistics") ? 330 : m.includes("gfs") ? 380 : m.includes("davr") ? 430 : 540, height: 230, fit: "inside" }).png().toBuffer({ resolveWithObject: true })));
  const word = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="200"><text x="210" y="152" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="168" letter-spacing="-10" fill="#151515">8iz</text></svg>`)).png().toBuffer({ resolveWithObject: true });
  const at = (i: number, w: number, h: number) => ({ left: Math.round(90 + (i % 2) * (cw + 40) + (cw - w) / 2), top: Math.round(95 + Math.floor(i / 2) * (ch + 40) + (ch - h) / 2) });
  const rules = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g stroke="#151515" stroke-opacity=".28" stroke-width="2"><path d="M750 90V960M90 375H1410M90 675H1410"/></g></svg>`;
  await sharp({ create: { width: W, height: H, channels: 3, background: "#efe6d4" } })
    .composite([{ input: Buffer.from(rules) }, ...[...ink, word].map((m, i) => ({ input: m.data, ...at(i, m.info.width, m.info.height) }))])
    .webp({ quality: 88 }).toFile(path.join(out, "clients.webp"));
  await smaller();
  rmSync(tmp, { recursive: true });
}
void main();
