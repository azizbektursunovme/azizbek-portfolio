import type { CSSProperties } from "react";
import { ArrowDown } from "lucide-react";
import Button from "@/components/ui/Button";
import HeroPanther from "@/components/mascot/HeroPanther";
import { profile } from "@/data/profile";
import { heroCopy } from "@/data/hero";
import { shellCopy } from "@/data/nav";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";
import { cn } from "@/lib/cn";

/*
 * Home hero: sticky scroll-scrubbed editorial ledger + comic-ink Panther bite.
 *
 * At scrollY = 0 everything fits cleanly inside the first 1440x900 viewport
 * (name, role, statement, status, CTAs, and client marks). As the visitor
 * scrolls through the Hero track, the Panther erupts from bottom-right,
 * clamps onto "Templates." with crimson ink splatter, chews it away, and ducks
 * down — reversing smoothly on scroll up. Under reduced motion the track
 * collapses to a single static viewport.
 */

/** Optical sizes: each mark gets a height that makes it read at the same weight as its neighbours. */
const markHeight: Record<string, string> = {
  "JJR Transportation": "h-[0.8rem] sm:h-[1.05rem]",
  "DAVR GROUP": "h-8 sm:h-9",
  "Good Idea Cargo": "h-10 sm:h-11",
  Fragrise: "h-[1.375rem] sm:h-6",
  "GFS Group": "h-8 sm:h-[2.125rem]",
};

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

export default function Hero({ locale }: { locale: Locale }) {
  const title = tr(profile.jobTitle, locale);
  const labelId = "hero-marks-label";

  const topBar = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-ink/20 pb-3.5 pt-4 md:pb-4 md:pt-5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1
          id="hero-title"
          className="font-serif text-[clamp(1.75rem,3vw,2.75rem)] leading-none tracking-[-0.02em] text-ink"
        >
          {profile.name}
        </h1>
        <p className="flex items-center gap-2 font-mono text-label text-muted before:h-1.5 before:w-1.5 before:rounded-full before:bg-accent">
          {title}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.875rem] leading-snug">
        <p className="flex items-center gap-2 font-medium text-green">
          <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inset-0 rounded-full bg-green/40 motion-safe:animate-ping" />
            <span className="relative h-2 w-2 rounded-full bg-green" />
          </span>
          {tr(profile.openTo, locale)}
        </p>
        <p className="text-muted">{tr(profile.status, locale)}</p>
      </div>
    </div>
  );

  const subRow = (
    <div className="flex max-w-[38ch] flex-col gap-5">
      <p className="text-pretty text-lead text-muted">{tr(profile.tagline, locale)}</p>
      <div className="flex flex-wrap gap-3">
        <Button href="#work" variant="primary">
          {tr(heroCopy.seeWork, locale)}
        </Button>
        <Button
          href={profile.cvPath}
          variant="ghost"
          download
          icon={<ArrowDown className="h-4 w-4" strokeWidth={1.8} />}
          className="bg-paper/85 backdrop-blur-[2px]"
        >
          {tr(shellCopy.downloadCv, locale)}
        </Button>
      </div>
    </div>
  );

  const bottomStrip = (
    <div
      className="grid gap-y-4 border-t border-rule py-4 motion-safe:animate-hero-fade md:py-5 lg:grid-cols-12 lg:items-center lg:gap-x-10"
      style={delay(260)}
    >
      <p
        id={labelId}
        className="flex items-center gap-2 font-mono text-label text-muted before:h-1.5 before:w-1.5 before:rounded-full before:bg-accent lg:col-span-3"
      >
        {tr(heroCopy.marksLabel, locale)}
      </p>
      <ul
        role="list"
        aria-labelledby={labelId}
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 sm:gap-x-8 lg:col-span-9"
      >
        {profile.clientMarks.map((mark) => (
          <li key={mark.name} data-testid="client-mark" className="flex h-10 items-center">
            {mark.src ? (
              // Plain <img>: tiny monochrome marks, intrinsic size set so nothing shifts.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mark.src}
                alt={mark.name}
                width={mark.width}
                height={mark.height}
                loading="eager"
                decoding="async"
                className={cn("w-auto max-w-full dark:invert", markHeight[mark.name] ?? "h-8")}
              />
            ) : (
              <span className="font-sans text-[1.65rem] font-black leading-none tracking-[-0.06em] text-ink">
                {mark.name}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section
      id="intro"
      data-testid="hero"
      aria-labelledby="hero-title"
      className="relative min-h-[195svh] motion-reduce:min-h-[calc(100svh-4rem)] md:min-h-[215svh]"
    >
      <HeroPanther
        topBar={topBar}
        subRow={subRow}
        bottomStrip={bottomStrip}
        line1={tr(heroCopy.biteLine1, locale)}
        prefix={tr(heroCopy.bitePrefix, locale)}
        bittenLeft={tr(heroCopy.biteLeft, locale)}
        bittenRight={tr(heroCopy.biteRight, locale)}
        scrollCue={tr(heroCopy.scrollCue, locale)}
      />
    </section>
  );
}
