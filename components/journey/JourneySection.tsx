import { mono } from "@/app/fonts-gate";
import Journey, { type JourneyProject } from "./Journey";
import { journeyCopy, journeyStops, journeyTape } from "@/data/journey";
import { getProject } from "@/data/projects";
import { roomFor } from "@/data/room";
import { profile } from "@/data/profile";
import type { Locale } from "@/data/types";
import { asset } from "@/lib/asset";
import { projectTitle, tr } from "@/lib/localize";
import { readRenderer, SOFTWARE } from "./quality";

/*
 * Runs while the page is still being parsed and settles which of the two pages
 * this is: the walk, or the light version. Machines that draw WebGL on the
 * processor get the light one, as do those where an earlier try was hopeless.
 * Client-side navigation is covered in Journey itself.
 * It also notes a "Yes", or a click at the intro, that comes before React is up: on a slow line both are there long before the scripts.
 * And for the light version on an upright phone it asks at once for the picture that fills its first screen (Still.tsx).
 */
const PROBE = `(function(){var d=document.documentElement,n=(${readRenderer.toString()})(),q=/[?&]3d=(\\w+)/.exec(location.search),s="";d.dataset.gpu=n||"";try{s=sessionStorage.getItem("walk")||""}catch(e){}if(n===null||(q?q[1]==="0":s==="off"||${SOFTWARE}.test(n))){if(innerWidth/innerHeight<=.625){var l=document.createElement("link");l.rel="preload";l.as="image";l.setAttribute("fetchpriority","high");l.href="${asset("/journey/still/valley-p.webp")}";document.head.appendChild(l)}return}d.classList.add("webgl");d.setAttribute("data-journey","gate");addEventListener("click",function(e){if(d.hasAttribute("data-hydrated")||!e.target.closest)return;if(e.target.closest("[data-yes]"))d.dataset.yes="";if(e.target.closest("[data-intro]"))d.dataset.skip=""})})()`;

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
  const contact = { email: profile.email, links: [{ label: "Telegram", href: profile.telegram }, { label: "LinkedIn", href: profile.linkedin }, { label: "Instagram", href: profile.instagram }] };
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: PROBE }} />
      <div className={`contents ${mono.variable}`}>
        <Journey copy={copy} stops={stops} room={roomFor(locale)} tape={tr(journeyTape, locale)} name={profile.name} contact={contact} />
      </div>
    </>
  );
}
