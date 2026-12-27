import { readFile } from "node:fs/promises";
import path from "node:path";

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

/**
 * The picture that stands beside a shared link. The cards are drawn ahead of time in a real browser, with the site's own
 * letters (npx tsx scripts/og.ts after a change to a title, a summary or the logo) and lie in public/og.
 */
export async function ogCard(name: string) {
  const file = (n: string) => readFile(path.join(process.cwd(), "public/og", `${n}.png`));
  const png = await file(name).catch(() => file("home"));
  return new Response(new Uint8Array(png), { headers: { "Content-Type": ogContentType, "Cache-Control": "public, max-age=86400" } });
}
