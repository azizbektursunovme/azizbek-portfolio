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

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    // Served through next/image so `sizes` picks a right-sized webp (sharp resizes at request time).
    formats: ["image/webp"],
    deviceSizes: [390, 640, 768, 1024, 1280, 1536, 1920],
    // Screenshots with small type: 75 leaves smears around the letters.
    qualities: [75, 92],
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
