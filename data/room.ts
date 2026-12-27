import type { RoomSource, RoomThing, RoomToy } from "@/components/journey/roomWorld";
import { projectTitle, tr } from "@/lib/localize";
import { aboutCopy, contactCopy } from "./about";
import { experience } from "./experience";
import { heroCopy } from "./hero";
import { profile } from "./profile";
import { archive, getProject, redesignLinks } from "./projects";
import { caseCopy } from "./sections";
import type { Locale, Localized } from "./types";

/*
 * The workshop at the end of the 3D walk: what stands in it and what each
 * thing holds. Every sample is work, a fact or a link that is already on the
 * site (projects.ts, profile.ts, experience.ts); nothing is written up here.
 */
export interface RoomLink { label: string; href: string; kind: "case" | "live" | "file" | "out" }
export interface RoomSample {
  title: string;
  role?: string;
  text?: string[];
  /** Lines of a resume: where, what, when. */
  facts?: { title: string; text: string; when?: string }[];
  links?: RoomLink[];
  soon?: boolean;
  show: { image?: string; small?: string; video?: string; fit?: "page" | "whole"; back?: string };
}
export interface RoomItem { id: RoomThing; name: string; holds: string; glow: string; samples: RoomSample[] }
export interface RoomData {
  items: RoomItem[];
  toys: { id: RoomToy; name: string; action: string; glow: string }[];
  text: RoomSource["text"];
}

const L = (en: string): Localized => ({ en });

const names: Record<RoomThing, [Localized, Localized, string]> = {
  monitor: [L("Monitor"), L("Who I am, and websites"), "#8fe2d6"],
  laptop: [L("Laptop"), L("My AI Studio and other products"), "#bfe4ff"],
  tablet: [L("Tablet"), L("Brand identities"), "#ffb48f"],
  phone: [L("Phone"), L("Contacts, mobile sites"), "#f2c14e"],
  film: [L("Ring light"), L("Creative videos"), "#fff1dc"],
  cards: [L("Business cards"), L("CleanPro"), "#1dc9a5"],
  truck: [L("Model truck"), L("Trailer livery"), "#ff8a4c"],
  frames: [L("Framed posters"), L("Social media posts"), "#f2c14e"],
  rollup: [L("Roll-up stand"), L("Flyers"), "#a9d68a"],
  tv: [L("Television"), L("Banners and a stream screen"), "#ff6a5c"],
  coffee: [L("Coffee machine"), L("Product ad"), "#ffa14a"],
  guides: [L("Brand book"), L("Pages of two brand guides"), "#c9a2f2"],
  sketchbook: [L("Sketchbook"), L("Redesign concepts"), "#ffd27a"],
  clients: [L("Brand board"), heroCopy.marksLabel, "#efe6d4"],
  tools: [L("Tool board"), L("What I work with"), "#8fe2d6"],
  resume: [L("Resume"), L("Experience and study"), "#fbf3e2"],
};
const toyNames: Record<RoomToy, [Localized, Localized]> = {
  lamp: [L("Lamp"), L("Day or evening")],
  chair: [L("Chair"), L("Sit down")],
  tea: [L("Teapot"), L("Pour some tea")],
  plant: [L("Ficus"), L("Rustle the leaves")],
  china: [L("Lagan plates"), L("Set them spinning")],
  door: [L("Star door"), L("Back to the globe")],
  gate: [L("Gate 05"), L("Board the plane")],
};

const own = {
  concepts: L("Redesign concepts"),
  conceptsText: L("Redesign concepts for GFS Group companies. Each opens as a working page."),
  mobile: L("Mobile version"),
  trailer: L("Trailer livery"),
  cards: L("Business cards"),
  supplies: L("Bottle labels"),
  van: L("Van livery"),
  uniform: L("Uniform"),
  posts: L("Social media posts"),
  stream: L("Stream screen for a break between maps"),
  social: L("Social media post"),
  flyer: L("Tall flyer"),
  front: L("Front"),
  back: L("Back"),
  guidePage: L("Brand guide, page"),
};

export function roomFor(locale: Locale): RoomData {
  const t = (x: Localized) => tr(x, locale);

  /** The same picture as wide as a phone ever draws it (scripts/room-images.ts). */
  const lesser = (name: string) => `/journey/room/s/${name}.webp`;
  /** A project's facts and the links it may have: its case page, its live site, never the address of one that is not out yet. */
  const work = (slug: string, show: RoomSample["show"], o: { role?: string; text?: string } = {}): RoomSample => {
    const p = getProject(slug);
    if (!p) throw new Error(`Room: unknown project "${slug}"`);
    const links: RoomLink[] = [];
    if (p.caseStudy) links.push({ label: t(caseLabel), href: `/${locale}/work/${slug}`, kind: "case" });
    if (p.links.liveStatus === "live" && p.links.live) links.push({ label: t(caseCopy.visitSite), href: p.links.live, kind: "live" });
    return { title: projectTitle(p, locale), role: o.role ?? t(p.role), text: [o.text ?? t(p.summary)], links, soon: p.links.liveStatus === "soon", show };
  };
  const site = (slug: string, image = `/work/${slug}/desktop-full.webp`) => work(slug, { image, small: `/journey/s/${slug}.webp`, fit: "page" });
  const mobile = (slug: string) => work(slug, { image: `/work/${slug}/mobile-1.webp`, fit: "page" }, { role: t(own.mobile) });
  const old = (name: string): RoomSample => {
    const a = archive.find((x) => x.src.includes(`/${name}-thumb`));
    if (!a) throw new Error(`Room: unknown picture "${name}"`);
    return { title: t(a.label), role: a.year, text: [t(a.alt)], show: { image: a.full?.src ?? a.src, small: a.src } };
  };
  const guide = (slug: string, key: string, pages: number[]): RoomSample[] => pages.map((n) => {
    const s = work(slug, { image: `/journey/room/guide-${key}-${n}.webp` }, { role: `${t(own.guidePage)} ${n}` });
    return { ...s, links: [{ label: t(caseCopy.guide), href: `/work/${slug}/guide.pdf`, kind: "file" }, ...(s.links ?? []).filter((l) => l.kind === "case")] };
  });
  const film = (slug: string, file: string, text?: Localized) => work(slug, { image: `/work/${slug}/${file}.jpg`, video: `/work/${slug}/${file}.mp4`, fit: "whole", back: "#0b0b0d" }, { text: text && t(text) });

  const cv: RoomLink = { label: t(contactCopy.downloadCv), href: profile.cvPath, kind: "file" };
  const contacts: (RoomLink & { at: string })[] = [
    { label: "Telegram", href: profile.telegram, kind: "out", at: `@${profile.telegram.split("/").pop()}` },
    { label: "Instagram", href: profile.instagram, kind: "out", at: `@${profile.instagram.split("/").pop()}` },
    { label: "LinkedIn", href: profile.linkedin, kind: "out", at: `in/${profile.linkedin.split("/").pop()}` },
    { label: "Email", href: `mailto:${profile.email}`, kind: "out", at: profile.email },
  ].filter((c) => c.href.trim() !== "") as (RoomLink & { at: string })[];
  const ads = getProject("good-idea-cargo-ads")?.caseStudy?.ads?.creatives ?? [];
  const adText = (file: string) => ads.find((a) => a.src.endsWith(`${file}.mp4`))?.alt;

  const samples: Record<RoomThing, RoomSample[]> = {
    monitor: [
      { title: profile.name, role: t(profile.jobTitle), text: profile.bio[locale], links: [cv], show: { fit: "whole" } },
      site("t-logistics"), site("gfs-group"), site("davr-group"), site("fragrise"), site("hirara", "/journey/hirara.webp"), site("zandn"), site("8iz"),
    ],
    laptop: [
      // It opens with a password: a film of it stands in for the site.
      work("my-ai-studio", { image: "/work/my-ai-studio/tour.webp", video: "/work/my-ai-studio/tour.mp4", fit: "whole", back: "#0b0a0b" }),
      site("ai-agent-laboratory"), site("resepio"), site("xarajat"), site("convertboost-ai"), site("workers"), site("silk-road"),
    ],
    tablet: [
      work("cleanpro", { image: "/work/cleanpro/kit.webp", small: lesser("kit"), fit: "whole", back: "#ffffff" }),
      work("cleanpro", { image: "/work/cleanpro/cards.webp", fit: "whole", back: "#1dc9a5" }, { role: t(own.cards) }),
      work("cleanpro", { image: "/work/cleanpro/supplies.webp", fit: "whole", back: "#e4f6f1" }, { role: t(own.supplies) }),
      work("cleanpro", { image: "/work/cleanpro/van.webp", fit: "whole", back: "#e9f8f4" }, { role: t(own.van) }),
      work("cleanpro", { image: "/work/cleanpro/uniform.webp", fit: "whole", back: "#e9f8f4" }, { role: t(own.uniform) }),
      work("cleanpro", { image: "/work/cleanpro/posts.webp", fit: "whole", back: "#dfe9e6" }, { role: t(own.posts) }),
      work("davr-group", { image: "/journey/room/brand-davr.webp", fit: "whole", back: "#54287c" }),
      work("fragrise", { image: "/work/fragrise/app-og.webp", fit: "whole", back: "#0a0a0b" }),
    ],
    phone: [
      { title: t(contactCopy.title), text: [t(contactCopy.intro)], links: contacts.map(({ label, href, kind }) => ({ label, href, kind })), show: { fit: "whole" } },
      ...["t-logistics", "gfs-group", "davr-group", "fragrise", "hirara", "zandn", "8iz", "resepio", "xarajat", "ai-agent-laboratory", "convertboost-ai", "workers"].map(mobile),
    ],
    film: [film("good-idea-cargo-ads", "ad-a1-9x16", adText("ad-a1-9x16")), film("good-idea-cargo-ads", "ad-a2-9x16", adText("ad-a2-9x16")), film("gfs-ads", "ad-gfs-9x16")],
    cards: [work("cleanpro", { image: "/work/cleanpro/card-front.webp", small: lesser("card-front") }, { role: t(own.front) }), work("cleanpro", { image: "/work/cleanpro/card-back.webp", small: lesser("card-back") }, { role: t(own.back) })],
    truck: [work("davr-group", { image: "/journey/room/trailer-davr.webp" }, { role: t(own.trailer) })],
    frames: [
      ...["academy", "creative-post", "masterclass-post", "sushi-post", "insta-post", "banner-school", "consulting-post", "dr-azamat-post", "personal-blog"].map((n) => old(n)),
      work("fragrise", { image: "/work/fragrise/app-social.webp", small: lesser("app-social") }, { role: t(own.social) }),
    ],
    rollup: [
      old("flyer"),
      // The two sides carry Ijarachi's name.
      { title: "Ijarachi", role: t(own.flyer), text: [t(own.front)], show: { image: "/images-portfolio/flyer-front-full.webp", small: "/images-portfolio/flyer-front-thumb.webp" } },
      { title: "Ijarachi", role: t(own.flyer), text: [t(own.back)], show: { image: "/images-portfolio/flyer-back-full.webp", small: "/images-portfolio/flyer-back-thumb.webp" } },
    ],
    tv: [
      work("fragrise", { image: "/work/fragrise/app-stream.webp", fit: "whole", back: "#0a0a0b" }, { role: t(own.stream) }),
      ...["ijarachi-banner1", "ijarachi-banner2", "banner-school2"].map((n) => { const s = old(n); return { ...s, show: { ...s.show, fit: "whole" as const, back: n === "banner-school2" ? "#0b3b2c" : "#eef0f2" } }; }),
    ],
    coffee: [old("product-design")],
    guides: [...guide("cleanpro", "cleanpro", [2, 3, 7, 9, 11]), ...guide("davr-group", "davr", [1, 2, 4, 7])],
    sketchbook: [{ title: t(own.concepts), text: [t(own.conceptsText)], links: redesignLinks.map((r) => ({ label: r.name, href: r.url, kind: "out" })), show: {} }],
    clients: [{
      // With a word joiner behind the hyphen, or "T-Logistics" is broken over two lines.
      title: t(heroCopy.marksLabel), text: [profile.clientMarks.map((m) => m.name.replace("-", "-\u2060")).join(", ")],
      links: ["davr-group", "fragrise", "cleanpro", "8iz"].map((slug) => ({ label: getProject(slug)!.client, href: `/${locale}/work/${slug}`, kind: "case" })),
      show: { image: "/journey/room/clients.webp", small: lesser("clients") },
    }],
    tools: [{ title: t(aboutCopy.tools), facts: profile.tools.map((g) => ({ title: t(aboutCopy.toolGroups[g.group]), text: g.items.join(", ") })), show: {} }],
    resume: [{
      title: t(aboutCopy.experience), role: t(profile.status),
      facts: [
        ...experience.filter((e) => e.showOnSite).map((e) => ({ title: e.company, text: t(e.role), when: e.years })),
        ...profile.education.map((e) => ({ title: e.school, text: e.detail || t(aboutCopy.education), when: e.years })),
        { title: t(aboutCopy.languages), text: profile.languages.map((l) => `${l.name} ${l.level}`).join(", ") },
      ],
      links: [cv], show: { image: "/journey/room/cv.webp", small: lesser("cv") },
    }],
  };
  return {
    items: (Object.keys(names) as RoomThing[]).map((id) => ({ id, name: t(names[id][0]), holds: t(names[id][1]), glow: names[id][2], samples: samples[id] })),
    toys: (Object.keys(toyNames) as RoomToy[]).map((id) => ({ id, name: t(toyNames[id][0]), action: t(toyNames[id][1]), glow: "#ffd9a0" })),
    text: {
      name: profile.name, title: t(profile.jobTitle), line: t(profile.tagline), open: t(profile.openTo),
      contacts: contacts.map(({ label, at }) => ({ label, at })), concepts: { heading: t(own.concepts), names: redesignLinks.map((r) => r.name) },
      tools: { heading: t(aboutCopy.tools), groups: profile.tools.map((g) => ({ name: t(aboutCopy.toolGroups[g.group]), items: g.items })) },
    },
  };
}
const caseLabel = L("Read the case");
