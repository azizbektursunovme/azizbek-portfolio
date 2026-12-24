import { profile } from "./profile";
import type { Localized } from "./types";

/** A name that reads the same in every language. */
const same = (s: string): Localized => ({ en: s, ru: s, uz: s });

/**
 * Header navigation and the footer's first column: ways to reach the owner, in
 * order. The home page is the walk, so there are no sections to link to.
 * Socials with an empty URL are left out.
 */
export const navItems = [
  { id: "telegram", href: profile.telegram, label: same("Telegram"), external: true },
  { id: "instagram", href: profile.instagram, label: same("Instagram"), external: true },
  { id: "linkedin", href: profile.linkedin, label: same("LinkedIn"), external: true },
  { id: "email", href: `mailto:${profile.email}`, label: { en: "Email", ru: "Эл. почта", uz: "Elektron pochta" } as Localized, external: false },
].filter((n) => n.href.trim() !== "");

/** Small UI strings used by the layout shell. */
export const shellCopy = {
  downloadCv: { en: "Download CV", ru: "Скачать резюме", uz: "Rezyumeni yuklab olish" } as Localized,
  /** Header bar button, where space is tight: the arrow icon already says "download". */
  downloadCvShort: { en: "Download CV", ru: "Резюме", uz: "Rezyume" } as Localized,
  openMenu: { en: "Open menu", ru: "Открыть меню", uz: "Menyuni ochish" } as Localized,
  closeMenu: { en: "Close menu", ru: "Закрыть меню", uz: "Menyuni yopish" } as Localized,
  /** Visible text on the mobile menu button. */
  menu: { en: "Menu", ru: "Меню", uz: "Menyu" } as Localized,
  close: { en: "Close", ru: "Закрыть", uz: "Yopish" } as Localized,
  skipToContent: { en: "Skip to content", ru: "Перейти к содержанию", uz: "Asosiy qismga oʻtish" } as Localized,
  backToTop: { en: "Back to top", ru: "Наверх", uz: "Yuqoriga" } as Localized,
  elsewhere: { en: "Elsewhere", ru: "Соцсети", uz: "Ijtimoiy tarmoqlar" } as Localized,
  /** Screen-reader suffix on links with target="_blank". */
  newTab: { en: "(opens in a new tab)", ru: "(откроется в новой вкладке)", uz: "(yangi oynada ochiladi)" } as Localized,
  mainNav: { en: "Main", ru: "Основное меню", uz: "Asosiy menyu" } as Localized,
  languageNav: { en: "Language", ru: "Язык", uz: "Til" } as Localized,
  /** Theme toggle labels: they name the action, not the current state. */
  themeToLight: { en: "Switch to light theme", ru: "Включить светлую тему", uz: "Yorugʻ rejimga oʻtish" } as Localized,
  themeToDark: { en: "Switch to dark theme", ru: "Включить тёмную тему", uz: "Tungi rejimga oʻtish" } as Localized,
};
