import Journey, { type JourneyProject } from "./Journey";
import { journeyCopy, journeyStops, journeyTape } from "@/data/journey";
import { getProject } from "@/data/projects";
import { profile } from "@/data/profile";
import type { Locale } from "@/data/types";
import { projectTitle, tr } from "@/lib/localize";
import { readRenderer, SOFTWARE } from "./quality";

/*
 * Runs while the page is still being parsed: the tall track is only laid out
 * where the walk will really run, so nothing below it jumps, and with it the
 * header starts in its walk style. Machines that draw WebGL on the processor go
 * straight to the hero, as do those where an earlier try was hopeless.
 * Client-side navigation is covered in Journey itself.
 */
const PROBE = `(function(){var d=document.documentElement,n=(${readRenderer.toString()})(),q=/[?&]3d=(\\w+)/.exec(location.search),s="";d.dataset.gpu=n||"";try{s=sessionStorage.getItem("walk")||""}catch(e){}if(n===null||(q?q[1]==="0":s==="off"||${SOFTWARE}.test(n)))return;d.classList.add("webgl");location.hash||scrollY||d.setAttribute("data-journey","")})()`;

/** Server side of the 3D walk: resolves copy and project facts, ships no project data beyond these. */
export default function JourneySection({ locale }: { locale: Locale }) {
  const copy = Object.fromEntries(Object.entries(journeyCopy).map(([k, v]) => [k, tr(v, locale)])) as Record<keyof typeof journeyCopy, string>;
  const stops = journeyStops.map((s) => ({
    id: s.id,
    name: tr(s.name, locale),
    action: tr(s.action, locale),
    line: tr(s.line, locale),
    coda: s.coda && tr(s.coda, locale),
    projects: s.projects.map(({ slug, image, small, glow }): JourneyProject => {
      const p = getProject(slug);
      if (!p) throw new Error(`Journey: unknown project "${slug}"`);
      return {
        slug,
        image,
        small,
        glow,
        title: projectTitle(p, locale),
        role: tr(p.role, locale),
        summary: tr(p.summary, locale),
        caseHref: p.caseStudy ? `/${locale}/work/${slug}` : undefined,
        liveHref: p.links.liveStatus === "live" ? p.links.live : undefined,
        soon: p.links.liveStatus === "soon",
      };
    }),
  }));
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: PROBE }} />
      <Journey copy={copy} stops={stops} tape={tr(journeyTape, locale)} name={profile.name} />
    </>
  );
}
