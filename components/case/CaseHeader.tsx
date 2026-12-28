import Link from "next/link";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUpRight } from "lucide-react";
import MarkDrawing from "@/components/ui/MarkDrawing";
import Tag from "@/components/ui/Tag";
import Whole from "@/components/ui/Whole";
import DevicePair from "@/components/case/DevicePair";
import { caseCopy as copy, disciplineLabel } from "@/data/sections";
import { shellCopy } from "@/data/nav";
import type { Locale, Media, Project } from "@/data/types";
import { projectTitle, tr } from "@/lib/localize";
import { cn } from "@/lib/cn";

/*
 * Top of a case page: back link, title, one-line summary, the meta ledger
 * (client, context, year, role, stack, links) and the cover.
 *
 * The page's one load moment reuses the hero keyframes (CSS only, behind
 * motion-safe): the title rises out of its baseline and the rule draws.
 *
 * Link rules: the live URL is only rendered when liveStatus is "live";
 * "soon" shows plain text and never the address.
 */

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

export const textLink =
  "inline-flex min-h-10 items-center gap-1.5 text-[0.9375rem] font-medium text-ink underline decoration-ink/25 decoration-1 underline-offset-[0.28em] transition-colors hover:decoration-ink";

function MetaItem({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("min-w-0 border-t border-rule py-4 lg:border-l lg:border-t-0 lg:py-5 lg:pl-5 lg:first:border-l-0 lg:first:pl-0", wide && "col-span-2 md:col-span-1")}>
      <dt className="font-medium text-label text-muted">{label}</dt>
      <dd className="mt-1.5 text-pretty text-[0.9375rem] leading-snug text-ink">{children}</dd>
    </div>
  );
}

export type Hero = { kind: "image"; media: Media } | { kind: "pair"; desktop: Media; mobile: Media };

/**
 * What the page opens with. A website cover that is also the first desktop
 * screenshot is shown with its phone screen beside it; any other cover is
 * shown on its own when it is a landscape image with enough pixels.
 * Portrait or small covers (ad posters, business cards) are left to their block.
 */
export function heroFor(project: Project): Hero | null {
  const c = project.cover;
  if (c.kind !== "image") return null;
  const web = project.caseStudy?.web;
  if (web && web.desktop[0]?.src === c.src && web.mobile[0]) {
    return { kind: "pair", desktop: web.desktop[0], mobile: web.mobile[0] };
  }
  if (c.width < 1200 || c.width / c.height < 1.2) return null;
  return { kind: "image", media: c };
}

/** Image sources the hero shows, so blocks further down skip them. */
export function heroSources(hero: Hero | null): string[] {
  if (!hero) return [];
  return hero.kind === "image" ? [hero.media.src] : [hero.desktop.src, hero.mobile.src];
}

export default function CaseHeader({ project, locale }: { project: Project; locale: Locale }) {
  const { liveStatus, live, github } = project.links;
  const guide = project.caseStudy?.brand?.guidePdf;
  const hero = heroFor(project);
  const title = projectTitle(project, locale);
  const long = title.length > 22;

  const links: ReactNode[] = [];
  if (liveStatus === "live" && live) {
    links.push(
      <a key="live" href={live} target="_blank" rel="noopener noreferrer" className={textLink}>
        {tr(copy.visitSite, locale)}
        <span className="sr-only"> {title} {tr(shellCopy.newTab, locale)}</span>
        <ArrowUpRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
      </a>,
    );
  }
  if (liveStatus === "soon") {
    links.push(
      <span key="soon" className="inline-flex min-h-10 items-center gap-2 font-medium text-label text-muted before:h-1.5 before:w-1.5 before:bg-accent">
        {tr(copy.launchingSoon, locale)}
      </span>,
    );
  }
  if (github) {
    links.push(
      <a key="gh" href={github} target="_blank" rel="noopener noreferrer" className={textLink}>
        {tr(copy.github, locale)}
        <span className="sr-only"> {tr(shellCopy.newTab, locale)}</span>
        <ArrowUpRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
      </a>,
    );
  }
  if (guide) {
    links.push(
      <a key="guide" href={guide} download className={textLink}>
        {tr(copy.guide, locale)}
        <ArrowDown aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
      </a>,
    );
  }

  return (
    <header className="relative pt-6 md:pt-10">
      {/* On a phone it runs off the edge of the screen: cut there, or the phone would make the whole page wider to show it. */}
      <div className="absolute -right-4 -top-3 overflow-hidden sm:right-0 lg:top-2">
        <MarkDrawing className="-mr-5 block w-44 sm:mr-0 sm:w-56 lg:w-[min(30vw,24.5rem)]" />
      </div>
      <Link
        href={`/${locale}`}
        className="group/back relative inline-flex min-h-10 items-center gap-2 text-[0.9375rem] font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft
          aria-hidden="true"
          className="h-4 w-4 transition-transform duration-200 ease-out-quint group-hover/back:-translate-x-0.5"
          strokeWidth={1.8}
        />
        {tr(copy.allWork, locale)}
      </Link>

      <ul role="list" className="relative mt-16 flex flex-wrap gap-1.5 sm:mt-20 lg:mt-12">
        {project.disciplines.map((d) => (
          <li key={d}>
            <Tag>{tr(disciplineLabel[d], locale)}</Tag>
          </li>
        ))}
      </ul>

      <h1 id="case-title" className="relative mt-5 overflow-hidden">
        <span
          className={cn(
            "block max-w-[16ch] text-balance pb-[0.18em] font-heavy text-ink motion-safe:animate-hero-rise",
            long ? "text-display" : "text-display-xl",
          )}
          style={delay(60)}
        >
          <Whole text={title} />
        </span>
      </h1>

      <p
        className="relative mt-5 max-w-[46ch] text-pretty text-lead text-muted motion-safe:animate-hero-fade md:mt-7"
        style={delay(260)}
      >
        {tr(project.summary, locale)}
      </p>

      <div aria-hidden="true" className="mt-10 h-px origin-left bg-ink motion-safe:animate-hero-rule md:mt-14" style={delay(200)} />

      <dl
        data-testid="case-meta"
        className="grid grid-cols-2 gap-x-6 motion-safe:animate-hero-fade md:grid-cols-3 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-x-5"
        style={delay(380)}
      >
        <MetaItem label={tr(copy.client, locale)}>{project.client}</MetaItem>
        {project.context ? <MetaItem label={tr(copy.context, locale)}>{tr(project.context, locale)}</MetaItem> : null}
        <MetaItem label={tr(copy.year, locale)}>{project.year}</MetaItem>
        <MetaItem label={tr(copy.role, locale)}>{tr(project.role, locale)}</MetaItem>
        {project.stack.length > 0 ? <MetaItem label={tr(copy.stack, locale)}>{project.stack.join(", ")}</MetaItem> : null}
        {links.length > 0 ? (
          <MetaItem label={tr(copy.links, locale)} wide>
            <span className="-my-2 flex flex-wrap gap-x-4">{links}</span>
          </MetaItem>
        ) : null}
      </dl>

      {hero?.kind === "pair" ? (
        <DevicePair
          desktop={hero.desktop}
          mobile={hero.mobile}
          locale={locale}
          priority
          className="mt-8 motion-safe:animate-hero-fade md:mt-12"
          style={delay(480)}
        />
      ) : null}
      {hero?.kind === "image" ? (
        <div
          className="relative mt-8 overflow-hidden rounded-tile bg-paper-deep motion-safe:animate-hero-fade after:pointer-events-none after:absolute after:inset-0 after:rounded-tile after:ring-1 after:ring-inset after:ring-ink/10 md:mt-12"
          style={delay(480)}
        >
          <Image quality={92}
            src={hero.media.src}
            alt={tr(hero.media.alt, locale)}
            width={hero.media.width}
            height={hero.media.height}
            priority
            sizes="(min-width: 1248px) 1168px, 100vw"
            className="h-auto w-full"
          />
        </div>
      ) : null}
    </header>
  );
}
