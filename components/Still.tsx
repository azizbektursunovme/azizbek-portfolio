import Image, { getImageProps } from "next/image";
import Link from "next/link";
import Container from "@/components/ui/Container";
import { journeyCopy, journeyStops } from "@/data/journey";
import { navItems, shellCopy } from "@/data/nav";
import { profile } from "@/data/profile";
import { projects } from "@/data/projects";
import { caseCopy } from "@/data/sections";
import type { Locale, Project } from "@/data/types";
import { asset } from "@/lib/asset";
import { projectTitle, tr } from "@/lib/localize";

/*
 * The walk in pictures, for devices that cannot draw it: no WebGL, no graphics
 * chip, one far too slow, no JavaScript, a search engine. The same worlds
 * one below the other, each with the work that is found there. Plain HTML that
 * any browser opens. Every picture is lazy, the first one too: with the walk
 * running this page is hidden, and nothing of it is fetched.
 * Heights are given twice: browsers from before 2022 do not know `svh`.
 */
const link = "underline decoration-white/40 underline-offset-[0.3em] transition-colors hover:decoration-current";
/** As high as a thumb needs. */
const way = `inline-flex min-h-11 items-center ${link}`;
const out = { target: "_blank", rel: "noopener noreferrer" } as const;

/** Windows as narrow as an upright phone. */
const UPRIGHT = "(max-aspect-ratio: 5/8)";

function World({ id, first, children }: { id: string; first?: boolean; children: React.ReactNode }) {
  return (
    <section data-world={id} className="relative isolate flex min-h-screen flex-col supports-[height:1svh]:min-h-[100svh] justify-end overflow-hidden bg-[#0c1116]">
      {/* The picture is as tall as the screen; where the work goes on below it, it fades into the dark. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-screen supports-[height:1svh]:h-[100svh]">
        <picture>
          {/* Upright phones get the scene as the walk shows it on them: of the wide picture they would see a third. */}
          <source media={UPRIGHT} srcSet={asset(`/journey/still/${id}-p.webp`)} width={800} height={1600} />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- among the attributes */}
          <img {...getImageProps({ src: `/journey/still/${id}.webp`, alt: "", fill: true, loading: "lazy", fetchPriority: first ? "high" : undefined, sizes: "(max-aspect-ratio: 1/1) 160svh, 100vw", className: "object-cover" }).props} />
        </picture>
        <div className="absolute inset-0 bg-[linear-gradient(to_top,#0c1116,rgb(12_17_22/0.82)_34%,rgb(12_17_22/0.45)_58%,rgb(12_17_22/0)_84%)]" />
      </div>
      <Container className="pb-12 pt-[38vh] supports-[height:1svh]:pt-[38svh] md:pb-16">{children}</Container>
    </section>
  );
}

function Card({ project: p, locale }: { project: Project; locale: Locale }) {
  const live = p.links.liveStatus === "live" ? p.links.live : undefined, name = projectTitle(p, locale);
  const body = (
    <>
      <span className="relative block aspect-[16/10] overflow-hidden bg-[#1b1f24]">
        <Image src={p.cover.src} alt="" fill sizes="(min-width: 1024px) 24rem, (min-width: 640px) 45vw, 78vw" className="object-cover object-top transition-transform duration-500 ease-out-quint group-hover:scale-[1.03]" />
      </span>
      <span className="mt-3 block font-heavy text-[1.25rem] leading-tight">{name}</span>
      <span className="mt-0.5 block text-[0.9375rem] text-[#e6e6e3]">{tr(p.role, locale)}</span>
    </>
  );
  const away = <span className="sr-only">{tr(shellCopy.newTab, locale)}</span>, more = `mt-1 inline-flex min-h-10 items-center text-[0.9375rem] ${link}`;
  if (live) return (
    <>
      <a href={live} {...out} className="group block">{body}{away}</a>
      {p.caseStudy ? <Link href={`/${locale}/work/${p.slug}`} className={more}>{tr(journeyCopy.caseStudy, locale)}<span className="sr-only">: {name}</span></Link> : null}
    </>
  );
  if (p.caseStudy) return <Link href={`/${locale}/work/${p.slug}`} className="group block">{body}<span className={more}>{tr(journeyCopy.caseStudy, locale)}</span></Link>;
  // Behind a password: the walk shows a film of it, so this does too.
  return <a href={`/work/${p.slug}/tour.mp4`} {...out} className="group block">{body}<span className={more}>{tr(caseCopy.film, locale)}</span>{away}</a>;
}

export default function Still({ locale }: { locale: Locale }) {
  const shown = new Set(journeyStops.flatMap((s) => s.projects.map((p) => p.slug)));
  /** Whatever a card here can lead to. */
  const leads = (p: Project) => !!p.caseStudy || p.links.liveStatus === "live" || p.slug === "my-ai-studio";
  const rest = projects.filter((p) => !shown.has(p.slug) && leads(p));
  const ways = (
    <p className="flex flex-wrap gap-x-6 gap-y-1">
      {navItems.map((n) => <a key={n.id} href={n.href} {...(n.external ? out : {})} className={way}>{tr(n.label, locale)}{n.external ? <span className="sr-only">{tr(shellCopy.newTab, locale)}</span> : null}</a>)}
      <a href={profile.cvPath} download className={way}>{tr(shellCopy.downloadCv, locale)}</a>
    </p>
  );
  return (
    <div id="intro" data-testid="still" tabIndex={-1} className="text-white outline-none">
      {journeyStops.map((s, i) => {
        const here = s.id === "room" ? rest : s.projects.map((x) => projects.find((p) => p.slug === x.slug)!).filter(leads);
        return (
          <World key={s.id} id={s.id} first={i === 0}>
            {i === 0 ? (
              <div className="mb-16">
                <h1 id="still-name" className="font-heavy text-[clamp(2.6rem,1.6rem+4.4vw,5.5rem)] leading-[0.92] [overflow-wrap:anywhere]">{profile.name}</h1>
                <p className="mt-5 text-lead font-medium">{tr(profile.jobTitle, locale)}</p>
                <p className="mb-6 mt-2 max-w-[34ch] text-[#e6e6e3]">{tr(profile.tagline, locale)}</p>
                {ways}
              </div>
            ) : null}
            {s.id === "sky" ? (
              <>
                <h2 className="font-heavy text-[clamp(2rem,1.5rem+2.3vw,3.5rem)] leading-none">{tr(journeyCopy.openTo, locale)}</h2>
                <p className="mb-7 mt-4 max-w-[44ch] text-lead text-[#e6e6e3]">{tr(journeyCopy.openLine, locale)}</p>
                {ways}
              </>
            ) : (
              <>
                <h2 className="mb-6 font-heavy text-[clamp(1.625rem,1.3rem+1.3vw,2.5rem)] leading-none">{tr(s.name, locale)}</h2>
                <ul role="list" className={`-mx-6 flex snap-x snap-mandatory scroll-px-6 gap-x-4 overflow-x-auto px-6 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 sm:overflow-visible sm:p-0 ${here.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
                  {here.map((p) => <li key={p.slug} className="w-[78%] shrink-0 snap-start sm:w-auto"><Card project={p} locale={locale} /></li>)}
                </ul>
              </>
            )}
          </World>
        );
      })}
    </div>
  );
}
