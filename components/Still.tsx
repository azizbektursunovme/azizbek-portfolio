import Image from "next/image";
import Link from "next/link";
import Container from "@/components/ui/Container";
import { heroCopy } from "@/data/hero";
import { navItems, shellCopy } from "@/data/nav";
import { profile } from "@/data/profile";
import { projects } from "@/data/projects";
import type { Locale } from "@/data/types";
import { projectTitle, tr } from "@/lib/localize";

/*
 * One screen for the few who cannot have the walk: no WebGL, no JavaScript, a
 * device too slow for it, a search engine. A picture of the first world, who
 * this is, the work as plain links and the ways to write. Nothing more.
 */
export default function Still({ locale }: { locale: Locale }) {
  const out = { target: "_blank", rel: "noopener noreferrer" } as const;
  const link = "underline decoration-[#fbf3e2]/35 underline-offset-[0.3em] transition-colors hover:decoration-current";
  return (
    <section id="intro" data-testid="still" tabIndex={-1} aria-labelledby="still-name" className="relative isolate flex min-h-[calc(100svh-4rem)] flex-col justify-end overflow-hidden bg-[#0c1620] text-[#fbf3e2] outline-none md:min-h-[calc(100svh-4.5rem)]">
      <Image src="/journey/still.webp" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(8_13_18/0.94),rgb(8_13_18/0.72)_45%,rgb(8_13_18/0.12))]" />
      <Container className="grid gap-x-16 gap-y-10 pb-10 pt-[24svh] md:pb-14 lg:grid-cols-[1.1fr_1fr] lg:items-end">
        <div>
          <h1 id="still-name" className="font-serif text-[clamp(3.25rem,2rem+5.6vw,6.5rem)] leading-[0.92] tracking-[-0.02em]">{profile.name}</h1>
          <p className="mt-5 text-lead font-medium">{tr(profile.jobTitle, locale)}</p>
          <p className="mt-2 max-w-[34ch] text-[#e2d8c4]">{tr(profile.tagline, locale)}</p>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
            {navItems.map((n) => <a key={n.id} href={n.href} {...(n.external ? out : {})} className={link}>{tr(n.label, locale)}</a>)}
            <a href={profile.cvPath} download className={link}>{tr(shellCopy.downloadCv, locale)}</a>
          </p>
        </div>
        <nav aria-label={tr(heroCopy.work, locale)}>
          <ul role="list" className="flex flex-wrap gap-x-6 gap-y-3 font-serif text-[1.375rem] leading-tight">
            {projects.map((p) => {
              const name = projectTitle(p, locale), live = p.links.liveStatus === "live" ? p.links.live : undefined;
              if (p.caseStudy) return <li key={p.slug}><Link href={`/${locale}/work/${p.slug}`} className={link}>{name}</Link></li>;
              return live ? <li key={p.slug}><a href={live} {...out} className={link}>{name}</a></li> : null;
            })}
          </ul>
        </nav>
      </Container>
    </section>
  );
}
