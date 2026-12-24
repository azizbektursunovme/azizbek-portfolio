import type { Localized } from "./types";

/* Per-locale SEO copy: meta description, keywords and the OG image footer line. */
export const seo: { description: Localized; keywords: Localized<string[]>; location: Localized } = {
  description: {
    en: "Frontend Developer & Brand Designer in Tashkent. Websites, brand identities, and the ads that sell them. Open to freelance.",
  },
  keywords: {
    en: [
      "Azizbek Tursunov",
      "frontend developer",
      "brand designer",
      "web developer Tashkent",
      "brand identity",
      "Next.js developer",
      "Meta ads creatives",
      "freelance designer Uzbekistan",
      "portfolio",
    ],
  },
  location: { en: "Tashkent, Uzbekistan" },
};
