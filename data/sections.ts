import type { Discipline, Localized } from "./types";

/** Discipline tags on case pages. */
export const disciplineLabel: Record<Discipline, Localized> = {
  web: { en: "Websites" },
  brand: { en: "Branding" },
  ads: { en: "Ads" },
};

/** UI strings for videos in a phone frame. */
export const adsCopy = {
  play: { en: "Play video" } as Localized,
  pause: { en: "Pause video" } as Localized,
};

/** UI strings for the case study pages (/[lang]/work/[slug]) and the 404 page. */
export const caseCopy = {
  caseStudy: { en: "Case study" } as Localized,
  allWork: { en: "All work" } as Localized,
  client: { en: "Client" } as Localized,
  context: { en: "Context" } as Localized,
  year: { en: "Year" } as Localized,
  role: { en: "Role" } as Localized,
  stack: { en: "Stack" } as Localized,
  links: { en: "Links" } as Localized,
  visitSite: { en: "Visit site" } as Localized,
  launchingSoon: { en: "Launching soon" } as Localized,
  github: { en: "GitHub" } as Localized,
  guide: { en: "Brand guide (PDF)" } as Localized,
  downloadGuide: {
    en: "Download the brand guide (PDF)",
  } as Localized,
  guideNote: { en: "The full brand guide, as a PDF." } as Localized,
  brief: { en: "Brief" } as Localized,
  whatIDid: { en: "What I did" } as Localized,
  decisions: { en: "Key decisions" } as Localized,
  result: { en: "Result" } as Localized,
  film: { en: "Watch the tour" } as Localized,
  webBlock: { en: "Website" } as Localized,
  webTitle: { en: "Desktop and mobile" } as Localized,
  mobile: { en: "Mobile" } as Localized,
  brandBlock: { en: "Brand kit" } as Localized,
  brandTitle: { en: "Logo, colour and type" } as Localized,
  brandTitleNoType: { en: "Logo and colour" } as Localized,
  logos: { en: "Logos" } as Localized,
  palette: { en: "Palette" } as Localized,
  type: { en: "Type" } as Localized,
  applications: { en: "In use" } as Localized,
  adsBlock: { en: "Ads" } as Localized,
  adsTitle: { en: "The campaign" } as Localized,
  objective: { en: "Objective" } as Localized,
  creatives: { en: "Creatives" } as Localized,
  tools: { en: "Tools" } as Localized,
  moreProjects: { en: "More projects" } as Localized,
  previous: { en: "Previous project" } as Localized,
  next: { en: "Next project" } as Localized,
  notFoundTitle: {
    en: "There is no page at this address.",
  } as Localized,
  notFoundBody: {
    en: "The link may be from the old version of this site, or the address has a typo. All the work is on the home page.",
  } as Localized,
  notFoundHome: { en: "Go to the home page" } as Localized,
  notFoundCases: { en: "Or open a case study" } as Localized,
};
