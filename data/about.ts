import type { Localized } from "./types";

/** Headings for the resume, the tool board and the contacts in the workshop. Content itself lives in profile.ts and experience.ts. */
export const aboutCopy = {
  experience: { en: "Experience" } as Localized,
  tools: { en: "Tools" } as Localized,
  education: { en: "Education" } as Localized,
  languages: { en: "Languages" } as Localized,
  toolGroups: {
    Dev: { en: "Dev" },
    "Backend & cloud": { en: "Backend & cloud" },
    "Design & motion": { en: "Design & motion" },
    "AI & growth": { en: "AI & growth" },
  } as Record<"Dev" | "Backend & cloud" | "Design & motion" | "AI & growth", Localized>,
};

export const contactCopy = {
  title: {
    en: "Let's talk about your next project.",
  } as Localized,
  intro: {
    en: "A website, a brand or a campaign. Write to me and I will reply.",
  } as Localized,
  downloadCv: { en: "Download CV" } as Localized,
};
