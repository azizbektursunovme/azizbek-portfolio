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
    slug: "t-logistics",
    title: "T-Logistics",
    client: "T-LOGISTICS Inc",
    context: GFS_CONTEXT,
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Animated website for a US dry-van carrier: a truck drives through the page as you scroll.",
    ),
    role: L("Website"),
    stack: ["JavaScript", "GSAP", "Lenis"],
    links: { live: "https://t-logisticsinc.com", liveStatus: "live" },
    cover: img("/work/t-logistics/desktop-1.webp", 1440, 900, siteDesktop("T-Logistics")),
  },
  {
    slug: "gfs-group",
    title: "GFS Group",
    client: "GFS Group LLC",
    context: GFS_CONTEXT,
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Website for a US trucking group, made to bring in drivers: routes, partners, reviews and a way to apply.",
    ),
    role: L("Website"),
    stack: ["Next.js", "React", "Tailwind CSS"],
    links: { live: "https://gfs-groupllc.com", liveStatus: "live" },
    cover: img("/work/gfs-group/desktop-1.webp", 1440, 900, siteDesktop("GFS Group")),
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
        "Live at hirara.uz.",
      ),
      web: {
        desktop: ["home page", "the seller's list of products", "a demo shop", "the Ilgich template, clothes on a rail", "a bio page"].map((what, i) =>
          img(`/work/hirara/desktop-${i + 1}.webp`, 1440, 900, L(`Hirara, ${what}`)),
        ),
        mobile: ["home page", "a demo shop", "the Ilgich template"].map((what, i) =>
          img(`/work/hirara/mobile-${i + 1}.webp`, 390, 844, L(`Hirara on a phone, ${what}`)),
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
      "Online store of an Uzbek streetwear brand, with a catalogue and a studio for one's own prints.",
    ),
    role: L("Co-founder · design and front-end"),
    stack: [],
    links: { live: "https://8iz-yangi.vercel.app", liveStatus: "live" },
    cover: img("/work/8iz/desktop-1.webp", 1440, 900, L("8iz store, desktop")),
    caseStudy: {
      brief: L(
        "8iz is an Uzbek apparel brand and store. The store is a two-person startup effort, built in collaboration.",
      ),
      whatIDid: {
        en: [
          "Designed the look of the store: steel blue, technical labels and one loud green.",
          "Built the store together with my co-founder.",
          "Features: outfit builder, print studio, 15-model catalog.",
        ],
      },
      result: L("The store is online."),
      web: {
        desktop: [
          img("/work/8iz/desktop-1.webp", 1440, 900, L("8iz store, home")),
          img("/work/8iz/desktop-2.webp", 1440, 900, L("8iz store, the catalogue")),
          img("/work/8iz/desktop-3.webp", 1440, 900, L("8iz store, putting an outfit together")),
        ],
        mobile: [
          img("/work/8iz/mobile-1.webp", 390, 844, L("8iz store, mobile")),
          img("/work/8iz/mobile-2.webp", 390, 844, L("8iz store, mobile, colours and catalogue")),
        ],
      },
    },
  },
  {
    slug: "zandn",
    title: "Z&N",
    client: "Z&N",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "Online store of made-to-order menswear, laid out like a shop: clothes stand on lit shelves, and a whole outfit is put together shelf by shelf.",
    ),
    role: L("Website"),
    stack: ["Next.js"],
    links: { live: "https://zandn-main.vercel.app", liveStatus: "live" },
    cover: img("/work/zandn/desktop-1.webp", 1440, 900, siteDesktop("Z&N")),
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
    disciplines: ["ads"],
    summary: L(
      "Facebook and Instagram lead-form campaign recruiting owner-operators in the US.",
    ),
    role: L("Ad creatives + campaign setup"),
    stack: ["Meta Ads Manager", "Higgsfield", "Seedance"],
    links: { liveStatus: "none" },
    cover: img("/work/good-idea-cargo-ads/ad-a1-9x16.jpg", 720, 1280, GIC_A1_9x16),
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
          ...[1, 4, 5].map((n, i) =>
            img(
              `/work/good-idea-cargo-ads/o1-slide${n}.webp`,
              1080,
              1350,
              L(`Creative O1, carousel, picture ${i + 1} of 3`),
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
    slug: "resepio",
    title: "Resepio",
    client: "Own product",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "An AI receptionist for clinics and service businesses: it answers in Telegram day and night, understands voice messages and books the visit.",
    ),
    role: L("Own product: design and development"),
    stack: ["React", "TypeScript", "three.js", "Node.js", "Redis"],
    links: { live: "https://resepio-zeta.vercel.app", liveStatus: "live" },
    cover: img("/work/resepio/desktop-1.webp", 1440, 900, siteDesktop("Resepio")),
  },
  {
    slug: "xarajat",
    title: "Xarajat",
    client: "Own product",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "A pocket book for spending, debts and loans that opens inside Telegram. The figures on the screens are sample data.",
    ),
    role: L("Own product: design and development"),
    stack: ["JavaScript", "Telegram Mini App", "Cloudflare Workers"],
    links: { live: "https://azizbektursunovme.github.io/xarajat/", liveStatus: "live" },
    cover: img("/work/xarajat/desktop-1.webp", 1440, 900, L("Xarajat, three screens of the app")),
  },
  {
    slug: "ai-agent-laboratory",
    title: "AI Agent Laboratory",
    client: "Own product",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "A company of AI agents in an isometric office: departments, rooms and teams that hand work on to each other.",
    ),
    role: L("Own product: design and development"),
    stack: ["JavaScript", "Vercel Functions"],
    links: { live: "https://ai-agent-laboratory.vercel.app", liveStatus: "live" },
    cover: img("/work/ai-agent-laboratory/desktop-1.webp", 1440, 900, siteDesktop("AI Agent Laboratory")),
  },
  {
    slug: "my-ai-studio",
    title: "My AI Studio",
    client: "Own product",
    year: "2026",
    disciplines: ["web"],
    summary: L(
      "A private workspace for many AI models: chat with a live preview, agents, skills, slides and PDF. It opens with a password, so here is a filmed tour.",
    ),
    role: L("Own product: design and development"),
    stack: ["Next.js", "TypeScript", "PostgreSQL"],
    // Behind a login: shown as a film, not linked.
    links: { liveStatus: "none" },
    cover: img("/work/my-ai-studio/tour.webp", 1280, 800, L("My AI Studio, start screen")),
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
      "Full brand kit for a cleaning service: logo system, colour, type, service signs, cards, uniform, van, supplies and social posts.",
    ),
    role: L("Brand identity"),
    stack: [],
    links: { liveStatus: "none" },
    cover: img("/work/cleanpro/kit.webp", 1600, 1130, kitPreview("CleanPro")),
    caseStudy: {
      brief: L(
        "A brand for a cleaning service: one logo that reads on a card, a van and a bottle, and the rules that hold the rest together.",
      ),
      whatIDid: {
        en: [
          "Drew the logo: the A is a vacuum cleaner in one line, and a spark is what it leaves behind.",
          "Made its versions: primary, reversed, one ink dark, one ink white, and the A alone for small places.",
          "Set the palette and the type, with the contrast of every pair worked out.",
          "Drew six service signs, the teal stripe and the spark pattern.",
          "Put the kit to use: business card, uniform, van, bottle labels and social posts.",
          "Wrote it all down in a 15-page brand guide.",
        ],
      },
      decisions: {
        en: [
          "Teal is for lines and shapes on white, not for words: it is too light to read there.",
          "The teal stripe always runs along the lower edge, like the floor that has just been cleaned.",
        ],
      },
      result: L(
        "A complete kit in one PDF, with the logo files in SVG. The pictures of cards, van, uniform and bottles are mock-ups.",
      ),
      brand: {
        logos: [
          img("/work/cleanpro/logo-primary.svg", 645, 112, primaryLogo("CleanPro")),
          img("/work/cleanpro/logo-reversed.svg", 645, 112, L("CleanPro logo, reversed")),
          img("/work/cleanpro/logo-symbol.svg", 260, 260, symbol("CleanPro")),
          img("/work/cleanpro/app-icon.svg", 260, 260, L("CleanPro app icon")),
        ],
        palette: [
          { name: "Black", hex: "#000000" },
          { name: "Teal", hex: "#1DC9A5" },
          { name: "Graphite", hex: "#313131" },
          { name: "White", hex: "#FFFFFF" },
          { name: "Grey", hex: "#828282" },
        ],
        type: [
          { name: "Syne", role: DISPLAY },
          { name: "Montserrat", role: BODY },
        ],
        applications: [
          img("/work/cleanpro/cards.webp", 1600, 1000, L("CleanPro business cards, mock-up")),
          img("/work/cleanpro/supplies.webp", 1600, 1000, L("CleanPro bottles and cloths, mock-up")),
          img("/work/cleanpro/van.webp", 1600, 900, L("CleanPro van livery")),
          img("/work/cleanpro/uniform.webp", 1600, 900, L("CleanPro uniform")),
          img("/work/cleanpro/posts.webp", 1600, 900, L("CleanPro social posts")),
        ],
        guidePdf: "/work/cleanpro/guide.pdf",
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
  { name: "GFS Express", url: "https://azizbektursunovme.github.io/gfs-xpress-redesign/" },
  { name: "Good Idea Cargo", url: "https://azizbektursunovme.github.io/goodideacargo-redesign/" },
  { name: "Lion King", url: "https://azizbektursunovme.github.io/lionking-redesign/" },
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
