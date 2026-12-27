/**
 * Draws the cards for shared links, one for the site and one for every case page: public/og/*.png, 1200 by 630.
 * Run: npx tsx scripts/og.ts    CHROMIUM names a browser to use instead of Playwright's own.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { profile } from "../data/profile";
import { projects } from "../data/projects";
import { caseCopy } from "../data/sections";
import { seo } from "../data/seo";
import { projectTitle, tr } from "../lib/localize";
import { BRAND, MARK } from "../lib/mark";

const font = readFileSync("app/fonts/Satoshi-Variable.woff2").toString("base64");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

interface Card { name: string; eyebrow: string; title: string; body: string; footer: string }
const cards: Card[] = [
  { name: "home", eyebrow: tr(profile.jobTitle, "en"), title: profile.name, body: tr(profile.tagline, "en"), footer: tr(seo.location, "en") },
  ...projects.filter((p) => p.caseStudy).map((p) => ({ name: p.slug, eyebrow: `${tr(caseCopy.caseStudy, "en")} · ${profile.name}`, title: projectTitle(p, "en"), body: clip(tr(p.summary, "en"), 130), footer: tr(profile.jobTitle, "en") })),
];

const page = ({ eyebrow, title, body, footer }: Card) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:S;src:url(data:font/woff2;base64,${font});font-weight:300 900}
*{box-sizing:border-box;margin:0}body{position:relative;width:1200px;height:630px;padding:64px 72px;overflow:hidden;background:${BRAND.sheet};color:${BRAND.ink};font-family:S;display:flex;flex-direction:column}
svg{position:absolute;right:-6px;top:22px;width:470px}.e{font-size:28px;font-weight:600;color:#bb211d}
.m{flex:1;display:flex;flex-direction:column;justify-content:center;max-width:${title.length > 30 ? 780 : 730}px}h1{font-size:${title.length <= 9 ? 150 : title.length <= 18 ? 122 : 76}px;font-weight:900;letter-spacing:-.055em;line-height:.92}
p{margin-top:26px;font-size:32px;font-weight:500;line-height:1.28;max-width:640px}.f{display:flex;justify-content:space-between;align-items:center;font-size:26px;font-weight:600}
.f b{padding:14px 34px 14px 22px;background:#dc2c27;color:#fff;clip-path:polygon(0 0,100% 0,100% calc(100% - 20px),calc(100% - 20px) 100%,0 100%)}</style>
<svg viewBox="-196 -218 392 440" fill="none"><g transform="translate(-70.02 -145.51)"><path fill="${BRAND.ink}" d="${MARK.a}"/><path fill="${BRAND.red}" d="${MARK.t}"/></g><g transform="rotate(-25)" stroke="${BRAND.ink}" stroke-width=".8" opacity=".6"><path d="M0 -215V230M-26.2 -215L147.6 150M26.2 -215L-147.6 150M25 -190V215M-25 -190V215M-190 92H190"/><circle r="160"/><circle r="152"/></g></svg>
<div class="e">${esc(eyebrow)}</div><div class="m"><h1>${esc(title).replace(/(\S+-\S+)/g, '<span style="white-space:nowrap">$1</span>')}</h1><p>${esc(body)}</p></div><div class="f"><span>${esc(footer)}</span><b>azizbektursunov.uz</b></div>`;

async function main() {
  mkdirSync("public/og", { recursive: true });
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const card of cards) {
    await tab.setContent(page(card));
    await tab.evaluate(() => document.fonts.ready);
    await sharp(await tab.screenshot()).png({ palette: true, colours: 128, compressionLevel: 9 }).toFile(`public/og/${card.name}.png`);
  }
  await browser.close();
}
void main();
