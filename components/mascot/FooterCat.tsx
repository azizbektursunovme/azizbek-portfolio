"use client";

import { createElement, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { shellCopy } from "@/data/nav";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";

/**
 * Footer cat mascot powered by the ZIP bundle (`public/mascot/mushuk.js` + `mushuk.webp`).
 * Mounted inside the home page's `#site-footer` container so it peeks from the
 * right side of the Ledger hairline, catches the copper spark and bursts it into
 * three sparks on arrival, click, Enter, or `portfolio:email-copied`.
 */
export default function FooterCat({ lang }: { lang: Locale }) {
  const pathname = usePathname();
  const isHome = pathname === `/${lang}` || pathname === `/${lang}/`;
  if (!isHome) return null;

  const style = {
    "--portfolio-cat-width": "clamp(140px, 17.5vw, 232px)",
    "--portfolio-cat-inset": "clamp(12px, 3.6vw, 44px)",
  } as CSSProperties;

  return (
    <>
      <Script src="/mascot/mushuk.js" strategy="afterInteractive" />
      {createElement("portfolio-cat", {
        key: lang,
        "data-testid": "footer-cat",
        "play-label": tr(shellCopy.catReplay, lang),
        style,
      })}
    </>
  );
}
