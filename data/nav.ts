import { profile } from "./profile";
import type { Localized } from "./types";

/** A name that reads the same in every language. */
const same = (s: string): Localized => ({ en: s });

/**
 * Header navigation and the footer's first column: ways to reach the owner, in
 * order. The home page is the walk, so there are no sections to link to.
 * Socials with an empty URL are left out.
 */
export const navItems = [
  { id: "telegram", href: profile.telegram, label: same("Telegram"), external: true },
  { id: "instagram", href: profile.instagram, label: same("Instagram"), external: true },
  { id: "linkedin", href: profile.linkedin, label: same("LinkedIn"), external: true },
  { id: "email", href: `mailto:${profile.email}`, label: { en: "Email" } as Localized, external: false },
].filter((n) => n.href.trim() !== "");

/** Small UI strings used by the layout shell. */
export const shellCopy = {
  downloadCv: { en: "Download CV" } as Localized,
  /** Header bar button, where space is tight: the arrow icon already says "download". */
  downloadCvShort: { en: "Download CV" } as Localized,
  openMenu: { en: "Open menu" } as Localized,
  closeMenu: { en: "Close menu" } as Localized,
  /** Visible text on the mobile menu button. */
  menu: { en: "Menu" } as Localized,
  close: { en: "Close" } as Localized,
  skipToContent: { en: "Skip to content" } as Localized,
  backToTop: { en: "Back to top" } as Localized,
  elsewhere: { en: "Elsewhere" } as Localized,
  /** Screen-reader suffix on links with target="_blank". */
  newTab: { en: "(opens in a new tab)" } as Localized,
  mainNav: { en: "Main" } as Localized,
  /** Sound button on the walk; the label names the action. */
  soundOff: { en: "Turn sound off" } as Localized,
  soundOn: { en: "Turn sound on" } as Localized,
  /** Theme toggle labels: they name the action, not the current state. */
  themeToLight: { en: "Switch to light theme" } as Localized,
  themeToDark: { en: "Switch to dark theme" } as Localized,
};
