import type { Discipline, Localized } from "./types";

/** UI strings for the Selected work bento. */
export const workCopy = {
  eyebrow: { en: "Selected work" } as Localized,
  title: {
    en: "Six projects across websites, brands and ads.",
  } as Localized,
  intro: {
    en: "Open any project for the brief, what I did and the result.",
  } as Localized,
};

/** Discipline tags on bento tiles and case pages. */
export const disciplineLabel: Record<Discipline, Localized> = {
  web: { en: "Websites" },
  brand: { en: "Branding" },
  ads: { en: "Ads" },
};

/** UI strings for the Websites and Branding sections. */
export const websitesCopy = {
  eyebrow: { en: "Websites" } as Localized,
  title: {
    en: "Every website I have built or designed.",
  } as Localized,
  intro: {
    en: "Client sites, a startup product and my own projects. Each card says what my part was.",
  } as Localized,
  visitSite: { en: "Visit site" } as Localized,
  launchingSoon: { en: "Launching soon" } as Localized,
  caseStudy: { en: "Case study" } as Localized,
  github: { en: "GitHub" } as Localized,
  stackLabel: { en: "Stack" } as Localized,
  redesignTitle: {
    en: "Redesign concepts for GFS Group companies",
  } as Localized,
  redesignNote: {
    en: "Concept pages, not live sites.",
  } as Localized,
};

export const brandingCopy = {
  eyebrow: { en: "Branding" } as Localized,
  title: {
    en: "Brand identities, from logo to livery.",
  } as Localized,
  intro: {
    en: "Logos, colour, type and the places they live. Open a brand for the full kit.",
  } as Localized,
};

export const adsCopy = {
  eyebrow: { en: "Ads & Content" } as Localized,
  title: {
    en: "Ads that recruit, and the tools behind them.",
  } as Localized,
  intro: {
    en: "Meta ads, Instagram creatives and AI video, made for GFS Group. Videos play while they are on screen.",
  } as Localized,
  madeAt: { en: "Made at GFS Group" } as Localized,
  creatives: { en: "Creatives" } as Localized,
  carousel: { en: "Carousel O1" } as Localized,
  /** `{n}` is the slide count. */
  slides: { en: "{n} slides" } as Localized,
  gfsTitle: {
    en: "GFS Group: owner-operator recruiting ad",
  } as Localized,
  gfsNote: {
    en: "A 9:16 ad video for the GFS Group owner-operator recruiting push.",
  } as Localized,
  workflowTitle: { en: "AI workflow" } as Localized,
  workflowNote: {
    en: "The tools I use to go from a brief to a finished ad.",
  } as Localized,
  archiveTitle: { en: "Earlier work" } as Localized,
  archiveNote: {
    en: "Graphic design from before the ads: social posts, banners and flyers.",
  } as Localized,
  play: { en: "Play video" } as Localized,
  pause: { en: "Pause video" } as Localized,
  close: { en: "Close" } as Localized,
  openImage: { en: "View larger" } as Localized,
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
