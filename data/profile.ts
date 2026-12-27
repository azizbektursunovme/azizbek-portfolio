import type { Localized } from "./types";

const TITLE_EN = "Frontend Developer & Brand Designer";

export const profile: {
  name: string;
  /** English title, used by the CV and as the canonical form. */
  title: string;
  /** The same title per locale, for the site UI and metadata. */
  jobTitle: Localized;
  tagline: Localized;
  status: Localized;
  openTo: Localized;
  bio: Localized<string[]>;
  email: string;
  telegram: string;
  instagram: string;
  linkedin: string;
  cvPath: "/Azizbek_Tursunov_CV.pdf";
  languages: { name: string; level: string }[];
  education: { school: string; detail: string; years: string; roles?: { title: string; years: string }[] }[];
  tools: { group: "Dev" | "Backend & cloud" | "Design & motion" | "AI & growth"; items: string[] }[];
  /** Monochrome marks for the hero strip. `width`/`height` are the file's intrinsic size; no `src` renders a text wordmark. */
  clientMarks: { name: string; src?: string; width?: number; height?: number }[];
} = {
  name: "Azizbek Tursunov",
  title: TITLE_EN,
  jobTitle: {
    en: TITLE_EN,
  },
  tagline: {
    en: "Websites, brand identities, and the ads that sell them.",
  },
  status: {
    en: "IT department @ GFS Group LLC · Tashkent",
  },
  openTo: { en: "Open to freelance" },
  bio: {
    en: [
      "I build client websites from zero and design the brand identities that go with them. At GFS Group LLC, a US logistics company, I work in the IT department: websites for T-Logistics, GFS Group and DAVR GROUP, a brand kit for DAVR GROUP, redesign concepts for group companies, and ad creatives for Meta lead campaigns.",
      "Outside GFS I take freelance and startup work: brand and site design for Fragrise, a brand for CleanPro, and two startups, Hirara and 8iz, built in collaboration. My own products are Resepio, Xarajat, My AI Studio, AI Agent Laboratory and ConvertBoost AI.",
    ],
  },
  email: "azizbektursunov.me@gmail.com",
  telegram: "https://t.me/azizbektursunovv",
  instagram: "https://instagram.com/azizbek___tursunov",
  linkedin: "https://www.linkedin.com/in/azizbek-tursunov",
  cvPath: "/Azizbek_Tursunov_CV.pdf",
  languages: [
    { name: "Uzbek", level: "C2 (native)" },
    { name: "English", level: "B2" },
    { name: "Russian", level: "A2" },
  ],
  education: [
    { school: "Renessans Ta'lim Universiteti", detail: "", years: "2024 – present" },
    {
      school: "PDP University Foundation",
      detail: "Pearson BTEC L3–4",
      years: "2022 – 2024",
      roles: [{ title: "PDPU Proctor & Volunteer", years: "2023 – 2025" }],
    },
  ],
  tools: [
    { group: "Dev", items: ["Next.js", "React", "TypeScript", "JavaScript", "Tailwind CSS", "three.js", "GSAP", "Motion", "Vite", "MUI", "Playwright"] },
    { group: "Backend & cloud", items: ["Node.js", "PostgreSQL", "SQLite", "Redis", "Cloudflare Workers", "Vercel", "Railway", "Fly.io", "Docker", "GitHub", "Telegram Bot API"] },
    { group: "Design & motion", items: ["Figma", "Adobe", "Remotion", "Higgsfield", "Google Flow", "Seedance"] },
    { group: "AI & growth", items: ["Claude API", "Claude Code", "Gemini API", "OpenRouter", "Meta Ads Manager"] },
  ],
  clientMarks: [
    { name: "DAVR GROUP", src: "/work/davr-group/mark-mono.svg", width: 555, height: 192 },
    { name: "Fragrise", src: "/work/fragrise/mark-mono.svg", width: 1442, height: 359 },
    // No 8iz logo exists on disk: the UI renders the name as text.
    { name: "8iz" },
    { name: "CleanPro", src: "/work/cleanpro/logo-graphite.svg", width: 645, height: 112 },
    { name: "T-Logistics" },
    { name: "GFS Group", src: "/work/gfs-group/mark-mono.png", width: 480, height: 183 },
  ],
};
