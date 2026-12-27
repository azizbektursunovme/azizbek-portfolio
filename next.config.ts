import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

/**
 * Old /{lang}/projects/<id> URLs from the previous site. CleanPro has a case
 * page now; everything else was graphic design that hangs in the
 * workshop at the end of the walk.
 */
const LEGACY_CASES: Record<string, string> = {
  "cleanpro-branding": "/work/cleanpro",
};
const LEGACY_ARCHIVE = [
  "kofemator-post",
  "organic-product-flyer",
  "iqtidor-academy",
  "school-banner",
  "social-media-design",
  "advertising-banners",
  "personal-projects",
];
/** The site used to come in Russian and Uzbek too; those addresses lead to the same page in English. */
const LANG = ":lang(en|ru|uz)";

/** One short fingerprint for every folder of pictures, films and sounds (lib/asset.ts). */
function prints(): string {
  const out: Record<string, string> = {}, root = join(process.cwd(), "public");
  const walk = (dir: string) => {
    if (!existsSync(join(root, dir))) return;
    const hash = createHash("sha1"), files = readdirSync(join(root, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    let n = 0;
    for (const f of files) {
      if (f.isDirectory()) { walk(`${dir}/${f.name}`); continue; }
      hash.update(f.name).update(readFileSync(join(root, dir, f.name)));
      n++;
    }
    if (n) out[`/${dir}`] = hash.digest("hex").slice(0, 8);
  };
  for (const dir of ["journey", "work", "images-portfolio"]) walk(dir);
  return JSON.stringify(out);
}

/** Models and the like, which are sent packed (lib/asset.ts), and how long each is when unpacked. */
const PACKED = ["journey/jet/jet.bin", "journey/room/walls.bin"];
const sizes = () => JSON.stringify(Object.fromEntries(PACKED.map((f) => [`/${f}`, statSync(join(process.cwd(), "public", f)).size])));

/** An address with a fingerprint never changes its contents. */
const FOR_GOOD = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { ASSET_PRINTS: prints(), ASSET_SIZES: sizes() },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      ...["journey", "work", "images-portfolio"].map((dir) => ({ source: `/${dir}/:path*`, has: [{ type: "query" as const, key: "v" }], headers: FOR_GOOD })),
      ...PACKED.map((f) => ({ source: `/${f}.br`, headers: [{ key: "Content-Encoding", value: "br" }, { key: "Content-Type", value: "application/octet-stream" }] })),
    ];
  },
  poweredByHeader: false,
  // The preview pictures of shared links are drawn on request, with a font that nothing imports: without this line it is
  // not packed with them, and Telegram or LinkedIn would show no picture.
  outputFileTracingIncludes: { "**/opengraph-image/**": ["./app/fonts/InstrumentSerif-Regular.ttf"] },
  images: {
    // Served through next/image so `sizes` picks a right-sized webp (sharp resizes at request time).
    formats: ["image/webp"],
    deviceSizes: [390, 640, 768, 1024, 1280, 1536, 1920],
    // Screenshots with small type: 75 leaves smears around the letters.
    qualities: [75, 92],
    // A replaced picture keeps its name, so not for good; an hour, as it was, is too short for a visitor who comes back.
    minimumCacheTTL: 86400,
  },
  async redirects() {
    return [
      ...Object.entries(LEGACY_CASES).map(([id, path]) => ({
        source: `/${LANG}/projects/${id}`,
        destination: `/en${path}`,
        permanent: true,
      })),
      ...LEGACY_ARCHIVE.map((id) => ({
        source: `/${LANG}/projects/${id}`,
        destination: "/en",
        permanent: true,
      })),
      // A project that is no longer shown.
      { source: `/${LANG}/work/jjr-transportation`, destination: "/en", permanent: false },
      { source: "/:lang(ru|uz)/:rest*", destination: "/en/:rest*", permanent: true },
      // A language code we never had (/de, /de/anything, /fr-CA) goes to the home page.
      // /cv is the CV page (app/cv), not a language.
      {
        source: "/:lang((?!(?:en|cv)(?:/|$))[a-zA-Z]{2}(?:-[a-zA-Z]{2,4})?)/:rest*",
        destination: "/en",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
