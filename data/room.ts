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

const L = (en: string, ru: string, uz: string): Localized => ({ en, ru, uz });

const names: Record<RoomThing, [Localized, Localized, string]> = {
  monitor: [L("Monitor", "Монитор", "Monitor"), L("Who I am, and websites", "Обо мне и сайты", "Men haqimda va saytlar"), "#8fe2d6"],
  laptop: [L("Laptop", "Ноутбук", "Noutbuk"), L("Web products", "Веб-продукты", "Veb mahsulotlar"), "#bfe4ff"],
  tablet: [L("Tablet", "Планшет", "Planshet"), L("Brand identities", "Фирменный стиль", "Brend uslublari"), "#ffb48f"],
  phone: [L("Phone", "Телефон", "Telefon"), L("Contacts, mobile sites", "Контакты и мобильные сайты", "Aloqa va mobil saytlar"), "#f2c14e"],
  film: [L("Ring light", "Кольцевой свет", "Halqa chiroq"), L("Ad videos", "Рекламные видео", "Reklama videolari"), "#fff1dc"],
  cards: [L("Business cards", "Визитки", "Vizitkalar"), L("CleanPro", "CleanPro", "CleanPro"), "#1dc9a5"],
  truck: [L("Model truck", "Модель тягача", "Yuk mashinasi modeli"), L("Trailer liveries", "Оформление прицепов", "Tirkama dizaynlari"), "#ff8a4c"],
  frames: [L("Framed posters", "Постеры в рамах", "Ramkadagi postlar"), L("Social media posts", "Посты для соцсетей", "Ijtimoiy tarmoq postlari"), "#f2c14e"],
  rollup: [L("Roll-up stand", "Ролл-ап", "Roll-ap stend"), L("Flyers", "Флаеры", "Flayerlar"), "#a9d68a"],
  tv: [L("Television", "Телевизор", "Televizor"), L("Banners and a stream screen", "Баннеры и экран трансляции", "Bannerlar va strim ekrani"), "#ff6a5c"],
  coffee: [L("Coffee machine", "Кофемашина", "Qahva mashinasi"), L("Product ad", "Реклама товара", "Mahsulot reklamasi"), "#ffa14a"],
  guides: [L("Brand book", "Брендбук", "Brendbuk"), L("Pages of two guides", "Страницы двух гайдов", "Ikki qoʻllanma sahifalari"), "#c9a2f2"],
  sketchbook: [L("Sketchbook", "Скетчбук", "Eskiz daftar"), L("Redesign concepts", "Концепции редизайна", "Redizayn konsepsiyalari"), "#ffd27a"],
  clients: [L("Brand board", "Доска брендов", "Brendlar taxtasi"), heroCopy.marksLabel, "#efe6d4"],
  tools: [L("Tool board", "Доска инструментов", "Vositalar taxtasi"), L("What I work with", "С чем я работаю", "Nimalar bilan ishlayman"), "#8fe2d6"],
  resume: [L("Resume", "Резюме", "Rezyume"), L("Experience and study", "Опыт и учёба", "Tajriba va ta’lim"), "#fbf3e2"],
};
const toyNames: Record<RoomToy, [Localized, Localized]> = {
  lamp: [L("Lamp", "Лампа", "Chiroq"), L("Day or evening", "День или вечер", "Kunduz yoki oqshom")],
  chair: [L("Chair", "Кресло", "Kreslo"), L("Give it a spin", "Покрутить", "Aylantiring")],
  tea: [L("Teapot", "Чайник", "Choynak"), L("Pour some tea", "Налить чаю", "Choy quying")],
  plant: [L("Ficus", "Фикус", "Fikus"), L("Rustle the leaves", "Пошелестеть", "Shitirlating")],
  china: [L("Lagan plates", "Блюда-ляганы", "Laganlar"), L("Set them spinning", "Раскрутить", "Aylantiring")],
  door: [L("Star door", "Дверь-звезда", "Yulduz eshik"), L("Back to the globe", "Назад к глобусу", "Globusga qaytish")],
};

const own = {
  concepts: L("Redesign concepts", "Концепции редизайна", "Redizayn konsepsiyalari"),
  conceptsText: L("Redesign concepts for GFS Group companies. Each opens as a working page.", "Концепции редизайна для компаний GFS Group. Каждая открывается как рабочая страница.", "GFS Group kompaniyalari uchun redizayn konsepsiyalari. Har biri ishlaydigan sahifa boʻlib ochiladi."),
  mobile: L("Mobile version", "Мобильная версия", "Mobil koʻrinishi"),
  trailer: L("Trailer livery", "Оформление прицепа", "Tirkama dizayni"),
  stream: L("Stream screen for a break between maps", "Экран трансляции на перерыве между картами", "Xaritalar orasidagi tanaffus uchun strim ekrani"),
  social: L("Social media post", "Пост для соцсетей", "Ijtimoiy tarmoq posti"),
  flyer: L("Tall flyer", "Вытянутый флаер", "Uzun flayer"),
  front: L("Front", "Лицевая сторона", "Old tomoni"),
  back: L("Back", "Оборотная сторона", "Orqa tomoni"),
  guidePage: L("Brand guide, page", "Брендбук, страница", "Brend qoʻllanmasi, sahifa"),
};

export function roomFor(locale: Locale): RoomData {
  const t = (x: Localized) => tr(x, locale);
  const years = (s: string) => s.replace(/present/i, t(aboutCopy.present)).replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (m) => t(aboutCopy.months[m]));
  const term = (s: string) => (aboutCopy.terms[s] ? t(aboutCopy.terms[s]) : s);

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
      site("jjr-transportation"), site("davr-group"), site("fragrise"), site("hirara", "/journey/hirara.webp"), site("8iz", "/journey/8iz.webp"),
    ],
    laptop: [site("convertboost-ai"), site("workers"), site("motionforge"), site("silk-road")],
    tablet: [
      work("jjr-transportation", { image: "/journey/room/brand-jjr.webp", fit: "whole", back: "#25282c" }),
      work("davr-group", { image: "/journey/room/brand-davr.webp", fit: "whole", back: "#54287c" }),
      work("fragrise", { image: "/work/fragrise/app-og.webp", fit: "whole", back: "#0a0a0b" }),
      work("good-idea-cargo-ads", { image: "/journey/room/brand-gic.webp", fit: "whole", back: "#ffffff" }),
    ],
    phone: [
      { title: t(contactCopy.title), text: [t(contactCopy.intro)], links: contacts.map(({ label, href, kind }) => ({ label, href, kind })), show: { fit: "whole" } },
      ...["jjr-transportation", "davr-group", "fragrise", "hirara", "8iz", "convertboost-ai", "workers"].map(mobile),
    ],
    film: [film("good-idea-cargo-ads", "ad-a1-9x16", adText("ad-a1-9x16")), film("good-idea-cargo-ads", "ad-a2-9x16", adText("ad-a2-9x16")), film("gfs-ads", "ad-gfs-9x16")],
    cards: [work("cleanpro", { image: "/work/cleanpro/business-card/front.png" }, { role: t(own.front) }), work("cleanpro", { image: "/work/cleanpro/business-card/back.png" }, { role: t(own.back) })],
    truck: [work("jjr-transportation", { image: "/journey/room/trailer-jjr.webp" }, { role: t(own.trailer) }), work("davr-group", { image: "/journey/room/trailer-davr.webp" }, { role: t(own.trailer) })],
    frames: [
      ...["academy", "creative-post", "masterclass-post", "sushi-post", "insta-post", "banner-school", "consulting-post", "dr-azamat-post", "personal-blog"].map((n) => old(n)),
      work("fragrise", { image: "/work/fragrise/app-social.webp" }, { role: t(own.social) }),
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
    guides: [...guide("jjr-transportation", "jjr", [1, 2, 4, 6]), ...guide("davr-group", "davr", [1, 2, 4, 7])],
    sketchbook: [{ title: t(own.concepts), text: [t(own.conceptsText)], links: redesignLinks.map((r) => ({ label: r.name, href: r.url, kind: "out" })), show: {} }],
    clients: [{
      title: t(heroCopy.marksLabel), text: [profile.clientMarks.map((m) => m.name).join(", ")],
      links: ["jjr-transportation", "davr-group", "fragrise", "good-idea-cargo-ads", "8iz"].map((slug) => ({ label: getProject(slug)!.client, href: `/${locale}/work/${slug}`, kind: "case" })),
      show: { image: "/journey/room/clients.webp" },
    }],
    tools: [{ title: t(aboutCopy.tools), facts: profile.tools.map((g) => ({ title: t(aboutCopy.toolGroups[g.group]), text: g.items.join(", ") })), show: {} }],
    resume: [{
      title: t(aboutCopy.experience), role: t(profile.status),
      facts: [
        ...experience.filter((e) => e.showOnSite).map((e) => ({ title: term(e.company), text: t(e.role), when: years(e.years) })),
        ...profile.education.map((e) => ({ title: e.school, text: e.detail || t(aboutCopy.education), when: years(e.years) })),
        { title: t(aboutCopy.languages), text: profile.languages.map((l) => `${term(l.name)} ${term(l.level)}`).join(", ") },
      ],
      links: [cv], show: { image: "/journey/room/cv.webp" },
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
const caseLabel = L("Read the case", "Читать кейс", "Loyiha haqida");
