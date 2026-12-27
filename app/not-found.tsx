import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { fontVariables } from "@/app/fonts";
import Container from "@/components/ui/Container";
import Mark from "@/components/ui/Mark";
import NotFoundView from "@/components/NotFoundView";
import ThemeToggle from "@/components/ThemeToggle";
import { profile } from "@/data/profile";
import { DEFAULT_THEME, THEME_COLOR, THEME_SCRIPT } from "@/lib/theme";

/*
 * 404 for every path there is nothing at, below /en as well. It is written out
 * when the site is built, so it arrives complete, also without JavaScript.
 * The root layout only passes children through, so this page brings its
 * own <html> and <body>.
 */
export const metadata: Metadata = { title: `Page not found — ${profile.name}` };
export const viewport: Viewport = { themeColor: THEME_COLOR[DEFAULT_THEME] };

export default function RootNotFound() {
  return (
    // Same theme treatment as app/[lang]/layout: light by default, a stored dark choice applied before paint.
    <html lang="en" className={fontVariables} data-theme={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="bg-paper font-sans text-ink">
        <header className="border-b border-rule">
          <Container className="flex h-16 items-center justify-between gap-4">
            <Link href="/en" className="flex items-center gap-2.5 font-heavy text-[1.25rem] leading-none text-ink">
              <Mark className="h-7 w-auto" />
              {profile.name}
            </Link>
            <ThemeToggle lang="en" />
          </Container>
        </header>
        <main id="main">
          <NotFoundView locale="en" />
        </main>
      </body>
    </html>
  );
}
