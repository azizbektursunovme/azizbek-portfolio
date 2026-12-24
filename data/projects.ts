import type { ArchiveItem, Discipline, Localized, Media, Project } from "./types";

/** A text of the site. */
const L = (en: string): Localized => ({ en });

const img = (src: string, width: number, height: number, alt: Localized): Media => ({
  src,
  width,
  height,
  alt,
  kind: "image",
});

const video = (src: string, poster: string, width: number, height: number, alt: Localized): Media => ({
  src,
  poster,
  width,
  height,
  alt,
  kind: "video",
});

/* Alt text patterns that repeat across projects. */
const siteDesktop = (name: string) =>
  L(`${name} website, desktop`);
const siteMobile = (name: string) =>
  L(`${name} website, mobile`);
const kitPreview = (name: string) =>
  L(`${name} brand kit preview`);
const primaryLogo = (name: string) =>
  L(`${name} primary logo`);
const symbol = (name: string) => L(`${name} symbol`);
const trailerMockup = (name: string) =>
  L(`${name} trailer livery mockup`);

/* Type roles in brand kits. */
const DISPLAY = L("Display");
const BODY = L("Body");
const LABELS = L("Labels");

const GFS_CONTEXT = L("Delivered at GFS Group");
const STARTUP_CONTEXT = L(
  "Two-person startup, built in collaboration",
);
const MADE_AT_GFS = L("Made at GFS Group");

const GIC_A1_9x16 = L("Good Idea Cargo ad A1, 9:16");

export const projects: Project[] = [
  {
    slug: "jjr-transportation",
    title: "JJR Transportation",
    client: "JJR Transportation",
    context: GFS_CONTEXT,
    year: "2026",
    disciplines: ["web", "brand"],
    summary: L(
      "Website and brand kit for a US dry-van carrier, built from zero.",
    ),
    role: L("Website + brand identity"),
    stack: ["Next.js 16", "Tailwind CSS 4", "Web3Forms"],
    links: { live: "https://jjr-transportation-website.vercel.app", liveStatus: "live" },
    cover: img("/work/jjr-transportation/brand-preview.png", 1375, 943, kitPreview("JJR Transportation")),
    featured: 1,
    caseStudy: {
      brief: L(
        "JJR Transportation is a US dry-van carrier. The work was done through GFS Group and started from nothing: no site and no brand kit.",
      ),
      whatIDid: {
        en: [
          "Designed and built the website in Next.js 16 with Tailwind CSS 4.",
          "Built three forms, sent through Web3Forms.",
          "Created the brand kit: logo variants, palette, typography, brand guide and fleet mockups.",
        ],
      },
      result: L(
        "A live website and a complete brand kit delivered to the company.",
      ),
      web: {
        desktop: [img("/work/jjr-transportation/desktop-1.webp", 1440, 900, siteDesktop("JJR Transportation"))],
        mobile: [img("/work/jjr-transportation/mobile-1.webp", 390, 844, siteMobile("JJR Transportation"))],
      },
      brand: {
        logos: [
          img("/work/jjr-transportation/logo-primary.svg", 1382, 110, primaryLogo("JJR Transportation")),
          img("/work/jjr-transportation/logo-symbol.svg", 1590, 536, symbol("JJR Transportation")),
        ],
        palette: [
          { name: "Graphite", hex: "#25282c" },
          { name: "Orange", hex: "#f46328" },
          { name: "Warm white", hex: "#faf9f5" },
          { name: "Steel", hex: "#a7aaad" },
          { name: "Muted", hex: "#5e636a" },
        ],
        type: [
          { name: "Barlow Condensed", role: DISPLAY },
          { name: "Barlow", role: BODY },
        ],
        applications: [
          img("/work/jjr-transportation/trailer-mockup.png", 1520, 395, trailerMockup("JJR Transportation")),
          img("/work/jjr-transportation/brand-preview.png", 1375, 943, kitPreview("JJR Transportation")),
        ],
        guidePdf: "/work/jjr-transportation/guide.pdf",
        monoSrc: "/work/jjr-transportation/mark-mono.svg",
      },
    },
  },
  {
    slug: "davr-group",
    title: "DAVR GROUP",
    client: "DAVR GROUP LLC",
    context: GFS_CONTEXT,
    year: "2026",
    disciplines: ["web", "brand"],
    summary: L(
      "Website and brand kit for a US trucking company, built from zero.",
    ),
    role: L("Website + brand identity"),
    stack: ["Next.js", "three.js"],
    links: { live: "https://davr-group-llc.vercel.app", liveStatus: "live" },
    cover: img("/work/davr-group/brand-preview.png", 1375, 970, kitPreview("DAVR GROUP")),
    featured: 2,
    caseStudy: {
      brief: L(
        "DAVR GROUP LLC is a US trucking company. The work was done through GFS Group: a website and a brand kit, both from zero.",
      ),
      whatIDid: {
        en: [
          "Built the website as a static Next.js site with a three.js scene and tests.",
          "Created the brand kit: logo variants, palette, typography, brand guide PDF and a trailer mockup.",
        ],
      },
      result: L(
        "A website and a complete brand kit delivered to the company.",
      ),
      web: {
        desktop: [img("/work/davr-group/desktop-1.webp", 1440, 900, siteDesktop("DAVR GROUP"))],
        mobile: [img("/work/davr-group/mobile-1.webp", 390, 844, siteMobile("DAVR GROUP"))],
      },
      brand: {
        logos: [
          img("/work/davr-group/logo-primary.svg", 555, 192, primaryLogo("DAVR GROUP")),
          img("/work/davr-group/logo-symbol.svg", 249, 192, symbol("DAVR GROUP")),
        ],
        palette: [
          { name: "Plum", hex: "#54287c" },
          { name: "Deep plum", hex: "#2f1548" },
          { name: "Coral", hex: "#f36b46" },
          { name: "Ink", hex: "#20192d" },
          { name: "Lavender", hex: "#f4eff9" },
        ],
        type: [
          { name: "Red Hat Display", role: DISPLAY },
          { name: "Red Hat Text", role: BODY },
          { name: "Red Hat Mono", role: LABELS },
        ],
        applications: [
          img("/work/davr-group/trailer-mockup.png", 2172, 588, trailerMockup("DAVR GROUP")),
          img("/work/davr-group/brand-preview.png", 1375, 970, kitPreview("DAVR GROUP")),
        ],
        guidePdf: "/work/davr-group/guide.pdf",
        monoSrc: "/work/davr-group/mark-mono.svg",
      },
    },
  },
  {
    slug: "hirara",
    title: "Hirara",
    client: "Hirara",
    context: STARTUP_CONTEXT,
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Uzbek SaaS for Telegram shops, bio pages and landing pages.",
    ),
    role: L("Co-developer"),
    stack: [],
    links: { live: "https://hirara.uz", liveStatus: "live" },
    cover: img("/work/hirara/desktop-1.webp", 1440, 900, L("Hirara, desktop")),
    featured: 3,
    caseStudy: {
      brief: L(
        "Hirara is an Uzbek SaaS for building a Telegram shop, a bio page and landing pages. It is a two-person startup, built in collaboration.",
      ),
      whatIDid: {
        en: [
          "Built the Ilgich store template.",
          "Added order notifications and limits.",
          "Bug fixes.",
        ],
      },
      result: L(
        "In progress. The product is being connected to hirara.uz.",
      ),
      web: {
        desktop: [1, 2, 3, 4, 5].map((n) =>
          img(
            `/work/hirara/desktop-${n}.webp`,
            1440,
            900,
            L(`Hirara, desktop view ${n}`),
          ),
        ),
        mobile: [1, 2, 3].map((n) =>
          img(
            `/work/hirara/mobile-${n}.webp`,
            390,
            844,
            L(`Hirara, mobile view ${n}`),
          ),
        ),
      },
    },
  },
  {
    slug: "fragrise",
    title: "FRAGRISE",
    client: "Fragrise",
    year: "2026",
    disciplines: ["web", "brand"],
    summary: L(
      "Brand identity and website design for a CS2 tournament platform in Uzbekistan.",
    ),
    role: L("Brand identity + website design"),
    stack: [],
    links: { live: "https://fragrise.uz", liveStatus: "live" },
    cover: img("/work/fragrise/desktop-1.webp", 1440, 900, siteDesktop("FRAGRISE")),
    featured: 4,
    caseStudy: {
      brief: L(
        "FRAGRISE is a CS2 tournament platform in Uzbekistan. My part was the brand identity and the website design, not the development.",
      ),
      whatIDid: {
        en: [
          "Designed the brand identity: mark, wordmark lockup, palette and type pairing.",
          "Designed the website.",
          "Mocked up the brand on social, share-image and stream overlay formats.",
        ],
      },
      result: L(
        "A complete brand kit and a live website at fragrise.uz.",
      ),
      web: {
        desktop: [img("/work/fragrise/desktop-1.webp", 1440, 900, siteDesktop("FRAGRISE"))],
        mobile: [img("/work/fragrise/mobile-1.webp", 390, 844, siteMobile("FRAGRISE"))],
      },
      brand: {
        logos: [
          img(
            "/work/fragrise/lockup-light.svg",
            1906,
            727,
            L("FRAGRISE lockup, light version"),
          ),
          img(
            "/work/fragrise/lockup-dark.svg",
            1906,
            727,
            L("FRAGRISE lockup, dark version"),
          ),
          img("/work/fragrise/mark.svg", 442, 474, L("FRAGRISE mark, cream")),
          img("/work/fragrise/mark-black.svg", 442, 474, L("FRAGRISE mark, black")),
        ],
        palette: [
          { name: "Black", hex: "#080808" },
          { name: "Cream", hex: "#F5F4F0" },
          { name: "Signal Red", hex: "#EE343E" },
          { name: "Surface", hex: "#151517" },
          { name: "Muted", hex: "#A4A4AB" },
        ],
        type: [
          {
            name: "Arial Bold",
            role: L(
              "Wordmark / display (as on the live site)",
            ),
          },
          { name: "Barlow", role: BODY },
          { name: "Chakra Petch", role: L("Numerals / scores") },
        ],
        applications: [
          img("/work/fragrise/app-social.webp", 1080, 1350, L("FRAGRISE social post mockup")),
          img("/work/fragrise/app-og.webp", 1200, 630, L("FRAGRISE share image")),
          img("/work/fragrise/app-stream.webp", 1920, 1080, L("FRAGRISE stream overlay mockup")),
        ],
        monoSrc: "/work/fragrise/mark-mono.svg",
      },
    },
  },
  {
    slug: "8iz",
    title: "8iz",
    client: "8iz",
    context: STARTUP_CONTEXT,
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Redesign of an Uzbek apparel brand's store.",
    ),
    role: L("Co-founder · design and front-end"),
    stack: [],
    // No link to 8iz.uz until the redesign is confirmed as deployed.
    links: { liveStatus: "soon" },
    cover: img("/work/8iz/desktop-1.webp", 1440, 900, L("8iz redesign, desktop")),
    featured: 5,
    caseStudy: {
      brief: L(
        "8iz is an Uzbek apparel brand and store. The redesign is a two-person startup effort, built in collaboration.",
      ),
      whatIDid: {
        en: [
          "Designed the new 8iz.uz look (steel gear-unit style).",
          "Built the redesign together with my co-founder.",
          "Features: outfit builder, print studio, 15-model catalog.",
        ],
      },
      result: L("Launching soon."),
      web: {
        desktop: [
          img("/work/8iz/desktop-1.webp", 1440, 900, L("8iz redesign, home")),
          img("/work/8iz/desktop-2.webp", 1440, 900, L("8iz redesign, desktop view 2")),
          img("/work/8iz/desktop-3.webp", 1440, 900, L("8iz redesign, desktop view 3")),
        ],
        mobile: [
          img("/work/8iz/mobile-1.webp", 390, 844, L("8iz redesign, mobile")),
          img("/work/8iz/mobile-2.webp", 390, 844, L("8iz redesign, mobile view 2")),
        ],
      },
    },
  },
  {
    slug: "good-idea-cargo-ads",
    title: "Good Idea Cargo: Owner-Operator Recruiting",
    localTitle: L(
      "Good Idea Cargo: Owner-Operator Recruiting",
    ),
    client: "Good Idea Cargo",
    context: MADE_AT_GFS,
    year: "2026",
    disciplines: ["ads", "brand"],
    summary: L(
      "Facebook and Instagram lead-form campaign recruiting owner-operators in the US.",
    ),
    role: L("Ad creatives + campaign setup"),
    stack: ["Meta Ads Manager", "Higgsfield", "Seedance"],
    links: { liveStatus: "none" },
    cover: img("/work/good-idea-cargo-ads/ad-a1-9x16.jpg", 720, 1280, GIC_A1_9x16),
    featured: 6,
    caseStudy: {
      brief: L(
        "Recruit owner-operator drivers for Good Idea Cargo with a Facebook and Instagram lead-form campaign in the US, run in the Employment ad category (November 2026).",
      ),
      whatIDid: {
        en: [
          "Set up the lead-form campaign in Meta Ads Manager.",
          "Designed creative A1, \"Keep up to 88% of your gross\", in 9:16 and 4:5.",
          "Made creative A2: a Seedance clip with an end card.",
          "Made creative O1: a carousel.",
          "Set up a call-log pipeline for the leads.",
        ],
      },
      result: L(
        "Campaign launched with three ad videos; the opening hook held 39.9% of viewers.",
      ),
      brand: {
        logos: [
          img("/work/good-idea-cargo-ads/logo.svg", 800, 800, L("Good Idea Cargo logo")),
          img(
            "/work/good-idea-cargo-ads/logo-square.png",
            1080,
            1080,
            L("Good Idea Cargo logo, square"),
          ),
        ],
        palette: [
          { name: "Navy", hex: "#032553" },
          { name: "Gold", hex: "#CC8E02" },
          { name: "White", hex: "#FFFFFF" },
        ],
        type: [],
        applications: [
          img("/work/good-idea-cargo-ads/ad-a1-9x16.jpg", 720, 1280, GIC_A1_9x16),
          img(
            "/work/good-idea-cargo-ads/ad-a2-9x16.jpg",
            720,
            1280,
            L("Good Idea Cargo ad A2, 9:16"),
          ),
          img(
            "/work/good-idea-cargo-ads/o1-slide1.webp",
            1080,
            1350,
            L("Good Idea Cargo carousel, slide 1"),
          ),
        ],
        monoSrc: "/work/good-idea-cargo-ads/mark-mono.svg",
      },
      ads: {
        objective: L(
          "Owner-operator recruiting through Facebook and Instagram lead forms, US.",
        ),
        creatives: [
          video(
            "/work/good-idea-cargo-ads/ad-a1-9x16.mp4",
            "/work/good-idea-cargo-ads/ad-a1-9x16.jpg",
            720,
            1280,
            L(
              "Creative A1, 9:16: Keep up to 88% of your gross",
            ),
          ),
          video(
            "/work/good-idea-cargo-ads/ad-a1-4x5.mp4",
            "/work/good-idea-cargo-ads/ad-a1-4x5.jpg",
            720,
            900,
            L(
              "Creative A1, 4:5: Keep up to 88% of your gross",
            ),
          ),
          video(
            "/work/good-idea-cargo-ads/ad-a2-9x16.mp4",
            "/work/good-idea-cargo-ads/ad-a2-9x16.jpg",
            720,
            1280,
            L(
              "Creative A2, 9:16: Seedance clip with end card",
            ),
          ),
          ...[1, 4, 5].map((n) =>
            img(
              `/work/good-idea-cargo-ads/o1-slide${n}.webp`,
              1080,
              1350,
              L(`Creative O1, carousel slide ${n}`),
            ),
          ),
        ],
        tools: ["Meta Ads Manager", "Higgsfield", "Seedance"],
        facts: {
          en: [
            "Facebook and Instagram lead-form campaign",
            "Audience: US, Employment ad category",
            "Hook rate: 39.9%",
          ],
        },
      },
    },
  },
  {
    slug: "convertboost-ai",
    title: "ConvertBoost AI",
    client: "Own product",
    year: "2026",
    disciplines: ["web"],
    summary: L("AI landing-page audit SaaS."),
    role: L("Own product: design and development"),
    stack: [],
    links: { live: "https://convertboost-ai.vercel.app", liveStatus: "live" },
    cover: img("/work/convertboost-ai/desktop-1.webp", 1440, 900, siteDesktop("ConvertBoost AI")),
  },
  {
    slug: "workers",
    title: "Workers",
    client: "Workers",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Website for wrkrs.uz, a rap collective from Tashkent.",
    ),
    role: L("Website"),
    stack: ["Next.js"],
    links: { live: "https://wrkrs.uz", liveStatus: "live" },
    cover: img("/work/workers/desktop-1.webp", 1440, 900, siteDesktop("Workers")),
  },
  {
    slug: "motionforge",
    title: "MotionForge",
    client: "Own experiment",
    year: "2026",
    disciplines: ["web"],
    summary: L("Studio website concept."),
    role: L(
      "Own experiment: design and development",
    ),
    stack: ["React", "TypeScript", "Vite"],
    links: {
      live: "https://motionforge-dun.vercel.app",
      liveStatus: "live",
      github: "https://github.com/azizbektursunovme/MotionForge",
    },
    cover: img("/work/motionforge/desktop-1.webp", 1440, 900, siteDesktop("MotionForge")),
  },
  {
    slug: "silk-road",
    title: "Silk Road Uzbekistan",
    client: "Own project",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Travel guide to Uzbekistan's Silk Road cities, in English, Russian and Uzbek.",
    ),
    role: L("Own project: design and development"),
    stack: ["React 18", "Vite", "Tailwind CSS", "Framer Motion", "React Router"],
    // Not deployed (scope decision); the user can deploy it later.
    links: { liveStatus: "none", github: "https://github.com/azizbektursunovme/silk-road-uzbekistan" },
    cover: img("/work/silk-road/desktop-1.webp", 1440, 900, siteDesktop("Silk Road Uzbekistan")),
  },
  {
    slug: "cleanpro",
    title: "CleanPro",
    client: "CleanPro",
    year: "2026",
    disciplines: ["brand"],
    summary: L(
      "Logo, color system and business cards for a cleaning service.",
    ),
    role: L("Brand identity"),
    stack: [],
    links: { liveStatus: "none" },
    cover: img(
      "/work/cleanpro/business-card/front.png",
      480,
      280,
      L("CleanPro business card, front"),
    ),
    caseStudy: {
      brief: L(
        "Logo, colour system and business cards.",
      ),
      whatIDid: {
        en: [
          "Logo, colour system and business cards.",
        ],
      },
      result: L(
        "A concise identity package: logo, colors and business cards.",
      ),
      brand: {
        logos: [
          img("/work/cleanpro/CleanPro-logo.svg", 1000, 1000, L("CleanPro logo")),
          img("/work/cleanpro/logo-colors.svg", 400, 200, L("CleanPro logo colors")),
        ],
        palette: [
          { name: "Teal", hex: "#1DC9A5" },
          { name: "Graphite", hex: "#313131" },
          { name: "Grey", hex: "#828282" },
          { name: "White", hex: "#FFFFFF" },
        ],
        type: [],
        applications: [
          img(
            "/work/cleanpro/business-card/front.png",
            480,
            280,
            L("CleanPro business card, front"),
          ),
          img(
            "/work/cleanpro/business-card/back.png",
            480,
            280,
            L("CleanPro business card, back"),
          ),
        ],
      },
    },
  },
  {
    slug: "gfs-ads",
    title: "GFS Group: ad video and motion",
    localTitle: L(
      "GFS Group: ad video and motion",
    ),
    client: "GFS Group LLC",
    context: MADE_AT_GFS,
    year: "2026",
    disciplines: ["ads"],
    summary: L(
      "Owner-operator recruiting ad (9:16).",
    ),
    role: L("Ad video"),
    stack: [],
    links: { liveStatus: "none" },
    cover: img(
      "/work/gfs-ads/ad-gfs-9x16.jpg",
      720,
      1280,
      L(
        "GFS owner-operator ad video, poster frame",
      ),
    ),
  },
];

/** GFS Group redesign concepts. Not deployed on real domains: links only, no case page, no tile. */
export const redesignLinks: { name: string; url: string }[] = [
  { name: "GFS Group v1", url: "https://azizbektursunovme.github.io/gfs-group-redesign/" },
  { name: "GFS Group v2", url: "https://azizbektursunovme.github.io/gfs-group-redesign-v2/" },
  { name: "GFS Express", url: "https://azizbektursunovme.github.io/gfs-xpress-redesign/" },
  { name: "Good Idea Cargo", url: "https://azizbektursunovme.github.io/goodideacargo-redesign/" },
  { name: "Lion King", url: "https://azizbektursunovme.github.io/lionking-redesign/" },
  { name: "T-Logistics", url: "https://azizbektursunovme.github.io/t-logistics-redesign/" },
];

const a = (
  name: string,
  thumb: [number, number],
  full: [number, number],
  alt: Localized,
  label: Localized,
  year: string,
): ArchiveItem => ({
  src: `/images-portfolio/${name}-thumb.webp`,
  width: thumb[0],
  height: thumb[1],
  full: { src: `/images-portfolio/${name}-full.webp`, width: full[0], height: full[1] },
  alt,
  label,
  year,
});

/* Archive labels: the old project titles. */
const IQTIDOR_ACADEMY = L("Iqtidor Academy");
const SCHOOL_BANNER = L("Iqtidor School Banner");
const IJARACHI = L("Ijarachi Banners");
const SOCIAL = L("Social Media Design");
const KOFEMATOR = L("Kofemator");
const FLYER = L("Organic Product Flyer");
const PERSONAL = L("Personal Projects");

/** Earlier work: images only, labelled with the old project titles. */
export const archive: ArchiveItem[] = [
  a("academy", [640,640], [1080,1080], L("Iqtidor Academy grant announcement social post"), IQTIDOR_ACADEMY, "2025"),
  a("consulting-post", [640,798], [1083,1350], L("Education consulting social media post"), IQTIDOR_ACADEMY, "2025"),
  a("banner-school", [550,500], [550,500], L("Iqtidor School Russian course admission banner"), SCHOOL_BANNER, "2025"),
  a("banner-school2", [600,300], [600,300], L("Iqtidor School green advertising banner variation"), SCHOOL_BANNER, "2025"),
  a("ijarachi-banner1", [640,213], [1600,533], L("Ijarachi real estate service horizontal banner"), IJARACHI, "2025"),
  a("ijarachi-banner2", [640,213], [1600,533], L("Ijarachi horizontal advertising banner variation"), IJARACHI, "2025"),
  a("creative-post", [640,800], [1080,1350], L("Creative design service social post"), SOCIAL, "2025"),
  a("dr-azamat-post", [640,800], [1080,1350], L("Dr Azamat social media post"), SOCIAL, "2025"),
  a("insta-post", [640,904], [680,960], L("Vertical Instagram post design"), SOCIAL, "2025"),
  a("masterclass-post", [640,800], [1080,1350], L("Masterclass announcement social media post"), SOCIAL, "2025"),
  a("sushi-post", [640,800], [864,1080], L("Sushi social media post design"), SOCIAL, "2025"),
  a("product-design", [600,780], [600,780], L("Kofemator Russell Hobbs coffee machine product ad"), KOFEMATOR, "2026"),
  a("flyer", [640,1415], [1573,3477], L("Organic product tall poster layout"), FLYER, "2025"),
  a("personal-blog", [640,1138], [1080,1920], L("Vertical personal blog creative post"), PERSONAL, "2024"),
  a("flyer-front", [640,1415], [1573,3477], L("Organic product flyer front"), PERSONAL, "2024"),
  a("flyer-back", [640,1415], [1573,3477], L("Organic product flyer back"), PERSONAL, "2024"),
];

export function getProject(slug: string): Project | undefined {
  return projects.find((p) => p.slug === slug);
}

export function byDiscipline(d: Discipline): Project[] {
  return projects.filter((p) => p.disciplines.includes(d));
}

export function featuredProjects(): Project[] {
  return projects
    .filter((p) => p.featured !== undefined)
    .sort((x, y) => (x.featured as number) - (y.featured as number));
}
