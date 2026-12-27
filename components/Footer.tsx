import { ArrowUp, ArrowUpRight } from "lucide-react";
import Container from "@/components/ui/Container";
import Mark from "@/components/ui/Mark";
import { navItems, shellCopy } from "@/data/nav";
import { profile } from "@/data/profile";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";

/** Of the release: the pages are written out when the site is built. */
const YEAR = new Date().getFullYear();

function ColumnTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 font-medium text-label text-muted-inverse">{children}</h2>;
}

export default function Footer({ lang }: { lang: Locale }) {
  const linkClass =
    "inline-flex items-center gap-1.5 text-on-inverse/90 underline-offset-4 transition-colors hover:text-on-inverse hover:underline";

  return (
    // Inverse panel: an ink slab on the light page, an elevated dark surface under a hairline on the dark page.
    <footer id="site-footer" data-surface="ink" className="relative overflow-hidden bg-surface-inverse text-on-inverse dark:border-t dark:border-rule">
      {/* The logo, so large that only a part of it fits. */}
      <Mark className="pointer-events-none absolute -bottom-40 left-[34%] hidden h-[30rem] opacity-[0.16] md:block" />
      <Container className="relative pb-8 pt-14 md:pt-20">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-12 lg:gap-x-10">
          <div className="lg:col-span-3">
            <ColumnTitle>{tr(shellCopy.elsewhere, lang)}</ColumnTitle>
            <ul className="space-y-2.5">
              {navItems.map((item) => (
                <li key={item.id}>
                  <a href={item.href} {...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={linkClass}>
                    {tr(item.label, lang)}
                    {item.external ? (
                      <>
                        <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 text-muted-inverse" strokeWidth={1.8} />
                        <span className="sr-only">{tr(shellCopy.newTab, lang)}</span>
                      </>
                    ) : null}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-6 lg:col-start-7 lg:justify-self-end lg:text-right">
            <ColumnTitle>{tr(profile.jobTitle, lang)}</ColumnTitle>
            <p className="text-on-inverse/90">{tr(profile.status, lang)}</p>
            <p className="mt-2.5 inline-flex items-center gap-2 text-on-inverse/90 lg:justify-end">
              <span aria-hidden="true" className="h-2 w-2 bg-accent-inverse" />
              {tr(profile.openTo, lang)}
            </p>
            <p className="mt-6">
              <a
                href={profile.cvPath}
                download
                className="cut inline-flex h-11 items-center gap-2 bg-red px-5 text-[0.9375rem] font-semibold text-white hover:bg-on-inverse hover:text-surface-inverse"
              >
                {tr(shellCopy.downloadCv, lang)}
              </a>
            </p>
          </div>
        </div>

        <div className="mt-16 flex items-center justify-between gap-4 border-t border-rule-inverse pt-6 font-medium text-label text-muted-inverse">
          <p>© {YEAR} {profile.name}</p>
          <a href="#top" className="inline-flex items-center gap-1.5 transition-colors hover:text-on-inverse">
            {tr(shellCopy.backToTop, lang)}
            <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />
          </a>
        </div>
      </Container>
    </footer>
  );
}
