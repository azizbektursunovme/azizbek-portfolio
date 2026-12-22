import Journey, { type JourneyProject } from "./Journey";
import { journeyCopy, journeyStops, journeyTape } from "@/data/journey";
import { getProject } from "@/data/projects";
import { profile } from "@/data/profile";
import type { Locale } from "@/data/types";
import { projectTitle, tr } from "@/lib/localize";

/*
 * Runs while the page is still being parsed: without WebGL2 the tall track is
 * never shown, so nothing below it jumps, and with it the header starts in its
 * walk style. Client-side navigation is covered in Journey itself.
 */
const PROBE = `(function(){try{var g=document.createElement("canvas").getContext("webgl2");if(g){var d=document.documentElement;d.classList.add("webgl");location.hash||scrollY||d.setAttribute("data-journey","");var x=g.getExtension("WEBGL_lose_context");x&&x.loseContext()}}catch(e){}})()`;

/** Server side of the 3D walk: resolves copy and project facts, ships no project data beyond these. */
export default function JourneySection({ locale }: { locale: Locale }) {
  const copy = Object.fromEntries(Object.entries(journeyCopy).map(([k, v]) => [k, tr(v, locale)])) as Record<keyof typeof journeyCopy, string>;
  const stops = journeyStops.map((s) => ({
    id: s.id,
    name: tr(s.name, locale),
    action: tr(s.action, locale),
    line: tr(s.line, locale),
    coda: s.coda && tr(s.coda, locale),
    projects: s.projects.map(({ slug, image, glow }): JourneyProject => {
      const p = getProject(slug);
      if (!p) throw new Error(`Journey: unknown project "${slug}"`);
      return {
        slug,
        image,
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
