/**
 * Draws the tall posters on the phone of the ring light: public/work/stories/*.webp, 720 by 1280.
 * Own products only, each with a picture of its own site. Run: npx tsx scripts/stories.ts    CHROMIUM names a browser.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { stories, type Story } from "../data/stories";
import { BRAND, MARK } from "../lib/mark";

const font = readFileSync("app/fonts/Satoshi-Variable.woff2").toString("base64");
const uri = async (f: string) => `data:image/png;base64,${(await sharp(`public${f}`).png().toBuffer()).toString("base64")}`;
const LOOK = {
  red: { bg: "#dc2c27", ink: "#fff", a: "#fff", t: BRAND.ink, plate: BRAND.ink, on: "#fff" },
  ink: { bg: BRAND.ink, ink: "#fff", a: "#fff", t: BRAND.red, plate: "#dc2c27", on: "#fff" },
  sheet: { bg: BRAND.sheet, ink: BRAND.ink, a: BRAND.ink, t: BRAND.red, plate: "#dc2c27", on: "#fff" },
} as const;

async function page(s: Story) {
  const c = LOOK[s.look], big = !s.screen;
  const lines = `<g transform="rotate(-25)" stroke="${c.ink}" stroke-width="${big ? 0.8 : 0.6}" opacity=".55" fill="none"><path d="M0 -215V230M-26.2 -215L147.6 150M26.2 -215L-147.6 150M25 -190V215M-25 -190V215M-190 92H190"/><circle r="160"/><circle r="152"/></g>`;
  const mark = `<g transform="translate(-70.02 -145.51)"><path fill="${c.a}" d="${MARK.a}"/><path fill="${c.t}" d="${MARK.t}"/></g>`;
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:S;src:url(data:font/woff2;base64,${font});font-weight:300 900}
*{box-sizing:border-box;margin:0}body{position:relative;width:1080px;height:1920px;overflow:hidden;background:${c.bg};color:${c.ink};font-family:S}
.n{position:absolute;left:80px;top:96px;font-size:40px;font-weight:700}h1{position:absolute;left:74px;top:170px;width:940px;font-size:${big ? 168 : 138}px;font-weight:900;letter-spacing:-.055em;line-height:.92}
svg.art{position:absolute;${big ? "left:40px;top:560px;width:1000px" : "right:-330px;bottom:-190px;width:1240px;opacity:.95"}}
.p{position:absolute;left:50%;top:${s.top ?? 700}px;width:640px;margin-left:-320px;padding:18px;background:#0d0c0b;border-radius:74px;transform:rotate(-7deg);box-shadow:0 60px 120px rgb(0 0 0/.45)${s.look === "ink" ? ",0 0 0 3px #55534f" : ""}}.p img{display:block;width:100%;border-radius:58px}
.f{position:absolute;left:80px;bottom:96px;padding:30px 74px 30px 40px;background:${c.plate};color:${c.on};font-size:44px;font-weight:700;clip-path:polygon(0 0,100% 0,100% calc(100% - 42px),calc(100% - 42px) 100%,0 100%)}</style>
<svg class="art" viewBox="-196 -218 392 440">${big ? mark : ""}${lines}</svg>
<div class="n">${s.name}</div><h1>${s.line}</h1>${s.screen ? `<div class="p"><img src="${await uri(s.screen)}"></div>` : ""}<div class="f">${s.foot}</div>`;
}

async function main() {
  mkdirSync("public/work/stories", { recursive: true });
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const tab = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const s of stories) {
    await tab.setContent(await page(s));
    await tab.evaluate(() => document.fonts.ready);
    await sharp(await tab.screenshot()).resize(720, 1280).webp({ quality: 88 }).toFile(`public/work/stories/${s.id}.webp`);
  }
  await browser.close();
}
void main();
