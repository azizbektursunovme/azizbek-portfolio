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
  await sharp(`${base}.png`).resize({ width }).webp({ quality: 82 }).toFile(path.join(out, `${name}.webp`));
};

async function main() {
  await page("Azizbek_Tursunov_CV.pdf", 1, "cv", 1100);
  for (const n of [1, 2, 4, 6]) await page("work/jjr-transportation/guide.pdf", n, `guide-jjr-${n}`, 1000);
  for (const n of [1, 2, 4, 7]) await page("work/davr-group/guide.pdf", n, `guide-davr-${n}`, 1000);
  // The painted side of each trailer, without cab and wheels.
  await sharp(path.join(pub, "work/jjr-transportation/trailer-mockup.png")).extract({ left: 434, top: 72, width: 994, height: 160 }).webp({ quality: 86 }).toFile(path.join(out, "trailer-jjr.webp"));
  await sharp(path.join(pub, "work/davr-group/trailer-mockup.png")).extract({ left: 626, top: 122, width: 1414, height: 214 }).resize({ width: 1024 }).webp({ quality: 86 }).toFile(path.join(out, "trailer-davr.webp"));
  for (const [slug, file, name] of [["jjr-transportation", "brand-preview.png", "brand-jjr"], ["davr-group", "brand-preview.png", "brand-davr"], ["good-idea-cargo-ads", "logo-square.png", "brand-gic"]])
    await sharp(path.join(pub, "work", slug, file)).resize({ width: name === "brand-gic" ? 700 : 1200, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(out, `${name}.webp`));
  // The brands' marks on one sheet, two by three, printed in ink.
  const marks = ["jjr-transportation/mark-mono.svg", "davr-group/mark-mono.svg", "fragrise/mark-mono.svg", "good-idea-cargo-ads/mark-mono.svg", "gfs-group/mark-mono.png"];
  const W = 1500, H = 1050, cw = 640, ch = 260;
  const ink = await Promise.all(marks.map((m) => sharp(path.join(pub, "work", m), { density: 300 }).resize({ width: m.includes("good-idea") ? 260 : m.includes("gfs") ? 380 : m.includes("davr") ? 430 : 540, height: 230, fit: "inside" }).png().toBuffer({ resolveWithObject: true })));
  const word = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="200"><text x="210" y="152" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="168" letter-spacing="-10" fill="#151515">8iz</text></svg>`)).png().toBuffer({ resolveWithObject: true });
  const at = (i: number, w: number, h: number) => ({ left: Math.round(90 + (i % 2) * (cw + 40) + (cw - w) / 2), top: Math.round(95 + Math.floor(i / 2) * (ch + 40) + (ch - h) / 2) });
  const rules = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g stroke="#151515" stroke-opacity=".28" stroke-width="2"><path d="M750 90V960M90 375H1410M90 675H1410"/></g></svg>`;
  await sharp({ create: { width: W, height: H, channels: 3, background: "#efe6d4" } })
    .composite([{ input: Buffer.from(rules) }, ...[...ink, word].map((m, i) => ({ input: m.data, ...at(i, m.info.width, m.info.height) }))])
    .webp({ quality: 88 }).toFile(path.join(out, "clients.webp"));
  rmSync(tmp, { recursive: true });
}
void main();
