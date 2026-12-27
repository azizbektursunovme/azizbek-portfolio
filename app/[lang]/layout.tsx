import type { Metadata, Viewport } from "next";
import "@/app/globals.css";
import { fontVariables } from "@/app/fonts";
import { resolveLocale } from "@/i18n/dictionaries";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Music from "@/components/Music";
import Hydrated from "@/components/Hydrated";
import { profile } from "@/data/profile";
import { shellCopy } from "@/data/nav";
import { tr } from "@/lib/localize";
import { seo } from "@/data/seo";
import { SITE_URL, languageAlternates, ogLocale } from "@/lib/site";
import { DEFAULT_THEME, THEME_COLOR, THEME_SCRIPT } from "@/lib/theme";

/**
 * Only en exists. /ru, /uz and other language-like codes (/de, /fr-CA) are
 * sent to /en by next.config.ts; any other path is a 404 (app/not-found.tsx).
 */
export const dynamicParams = false;

export async function generateStaticParams() {
  return [{ lang: "en" }];
}

interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}

// Dark is the default theme; ThemeToggle updates this meta when a visitor picks light.
export const viewport: Viewport = {
  themeColor: THEME_COLOR[DEFAULT_THEME],
};

export async function generateMetadata(props: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await props.params;
  const locale = resolveLocale(lang);
  const TITLE = `${profile.name} — ${tr(profile.jobTitle, locale)}`;
  const description = tr(seo.description, locale);

  return {
    metadataBase: new URL(SITE_URL),
    title: TITLE,
    description,
    keywords: tr(seo.keywords, locale),
    authors: [{ name: profile.name }],
    creator: profile.name,
    alternates: { canonical: `/${locale}`, languages: languageAlternates() },
    openGraph: {
      type: "website",
      locale: ogLocale[locale],
      url: `${SITE_URL}/${locale}`,
      title: TITLE,
      description,
      siteName: profile.name,
    },
    twitter: { card: "summary_large_image", title: TITLE, description },
  };
}

/*
 * `js` on <html> lets the walk take the page before React is running
 * (app/globals.css). It is taken back if the app never hydrated (Hydrated sets
 * data-hydrated), so nothing can stay hidden behind it. The clock starts when
 * everything has arrived or failed: on a slow line the scripts take their time.
 */
const JS_FLAG = `(function(){var d=document.documentElement;if(!("IntersectionObserver" in window))return;d.classList.add("js");function off(){if(d.hasAttribute("data-hydrated"))return;d.classList.remove("js","webgl");d.removeAttribute("data-journey")}addEventListener("load",function(){setTimeout(off,4000)});setTimeout(off,20000)})()`;

export default async function RootLayout(props: LayoutProps) {
  const { lang } = await props.params;
  const locale = resolveLocale(lang);

  return (
    <html
      lang={locale}
      className={fontVariables}
      // Dark by default, also without JavaScript. THEME_SCRIPT swaps in a stored light choice before paint.
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: JS_FLAG }} />
      </head>
      <body className="bg-paper font-sans text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-paper"
        >
          {tr(shellCopy.skipToContent, locale)}
        </a>
        <Header lang={locale} />
        <main id="main" className="relative w-full">
          {props.children}
        </main>
        <Footer lang={locale} />
        <Hydrated />
        <Music />
      </body>
    </html>
  );
}
