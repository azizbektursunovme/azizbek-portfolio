"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Engine, LabelState } from "./engine";
import type { journeyCopy } from "@/data/journey";
import { cn } from "@/lib/cn";
import css from "./journey.module.css";

export interface JourneyProject {
  slug: string;
  image: string;
  glow: string;
  title: string;
  role: string;
  summary: string;
  caseHref?: string;
  liveHref?: string;
  soon: boolean;
}
interface StopProps {
  id: string;
  name: string;
  action: string;
  line: string;
  coda?: string;
  projects: JourneyProject[];
}
type Phase = "idle" | "loading" | "ready" | "off";

/** The walk is over once its end is this close to the top: just past where #intro lands (5.5rem). */
const STAGE_END = 96;

/** Each world's share of the scroll track. */
const LENGTHS = [1, 1.15, 1.05];
const startOf = (i: number) => LENGTHS.slice(0, i).reduce((a, b) => a + b, 0) / LENGTHS.reduce((a, b) => a + b, 0);

function hasWebGL2() {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!gl;
}

/** Strong machines get full detail; phones and small GPUs get a lighter world. */
function detailLevel() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768) return 0.42;
  return (nav.deviceMemory ?? 8) >= 8 && (nav.hardwareConcurrency ?? 8) >= 8 ? 1 : 0.6;
}

/**
 * The 3D walk. Scroll position is the walk; every project is a real button that
 * follows its object on screen, so keyboard and screen-reader visitors get the
 * same work. Three.js loads only here and only in the browser.
 */
export default function Journey({ copy, stops, tape, name }: { copy: Record<keyof typeof journeyCopy, string>; stops: StopProps[]; tape: string[]; name: string }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const tags = useRef(new Map<string, HTMLButtonElement>());
  const bar = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [world, setWorld] = useState(0);
  const [coda, setCoda] = useState(false);
  const [walked, setWalked] = useState(false);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [found, setFound] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(null);

  const start = useCallback(() => setPhase((p) => (p === "idle" ? "loading" : p)), []);

  // Build the worlds only once the stage is on screen, so a visit to #contact
  // never pays for them. Motion-sensitive visitors start it themselves.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (!hasWebGL2()) return setPhase("off");
    document.documentElement.classList.add("webgl");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && start());
    io.observe(el);
    return () => io.disconnect();
  }, [start]);

  useEffect(() => {
    if (phase !== "loading" || engine.current) return;
    const el = canvas.current;
    if (!el) return;
    if (!hasWebGL2()) return setPhase("off");
    let dead = false;
    const detail = detailLevel();
    const narrow = window.innerWidth / window.innerHeight < 0.8;
    (async () => {
      try {
        const [{ Engine }, { createVoxelWorld }, { createCityWorld }, { createSignalWorld }] = await Promise.all([import("./engine"), import("./voxelWorld"), import("./cityWorld"), import("./signalWorld"),
          // The tape in the last world is printed in the site's own typeface.
          document.fonts.load(`900 40px ${getComputedStyle(document.body).fontFamily}`, tape.join("")).catch(() => []),
        ]);
        if (dead) return;
        const source = (i: number) => stops[i].projects.map((p) => ({ slug: p.slug, image: p.image, aspect: 1.6 })) as Parameters<typeof createCityWorld>[0];
        const glow = stops[0].projects.map((p) => p.glow) as [string, string, string];
        const e = new Engine(
          el,
          [
            { length: LENGTHS[0], build: () => createVoxelWorld(source(0), glow, detail, narrow) },
            { length: LENGTHS[1], build: () => createCityWorld(source(1), name, detail, true) },
            { length: LENGTHS[2], build: () => createSignalWorld(source(2), tape, detail, narrow) },
          ],
          {
            onReady: () => setPhase("ready"),
            onWorld: setWorld,
            onFound: (slug) => setFound((f) => ({ ...f, [slug]: true })),
            onOpen: setOpen,
            onProgress: (w, t) => {
              bar.current?.style.setProperty("--walk", String((w + t) / stops.length));
              setCoda(t > 0.85);
            },
            onLabels: (list: LabelState[]) => {
              for (const l of list) {
                const b = tags.current.get(l.slug);
                if (!b) continue;
                // Keep the whole label on screen, below the site header.
                const half = b.offsetWidth / 2 + 8;
                const x = Math.min(Math.max(l.x, half), window.innerWidth - half);
                const y = Math.max(l.y, 76 + b.offsetHeight);
                b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
                b.dataset.show = String(l.show);
                b.tabIndex = l.show ? 0 : -1;
              }
            },
          },
          detail,
        );
        engine.current = e;
        await e.start();
      } catch (err) {
        console.error(err);
        setPhase("off");
      }
    })();
    return () => {
      dead = true;
    };
  }, [phase, stops, tape, name]);

  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );

  // While the stage is under it, the header wears its walk style and holds the name back.
  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    if (phase === "off" || !el) return html.removeAttribute("data-journey");
    const read = () => html.toggleAttribute("data-journey", el.getBoundingClientRect().bottom > STAGE_END);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => {
      window.removeEventListener("scroll", read);
      html.removeAttribute("data-journey");
    };
  }, [phase]);

  // Scroll, size, visibility and pointer all feed the engine.
  useEffect(() => {
    if (phase !== "ready") return;
    const e = engine.current;
    const el = root.current;
    if (!e || !el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      const p = -r.top / Math.max(1, r.height - window.innerHeight);
      e.setProgress(p);
      if (p > 0.012) setWalked(true);
      e.setPaused(r.bottom < -40 || document.hidden);
    };
    const size = () => { e.resize(); read(); };
    const move = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse") e.setPointer((ev.clientX / window.innerWidth) * 2 - 1, 1 - (ev.clientY / window.innerHeight) * 2);
    };
    const key = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey || el.getBoundingClientRect().bottom < STAGE_END) return;
      if (ev.code === "KeyW" || ev.code === "KeyS") window.scrollBy({ top: ev.code === "KeyW" ? 170 : -170, behavior: "smooth" });
    };
    read();
    e.jump();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", size);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", read);
    };
  }, [phase]);

  /** The small keys on the left: hop straight to a world. */
  const hop = useCallback((i: number) => {
    const el = root.current;
    if (!el) return;
    // A step inside, past the point where the head is held still for the crossing.
    const p = i ? startOf(i) + 0.02 : 0;
    window.scrollTo({ top: el.offsetTop + (el.offsetHeight - window.innerHeight) * p, behavior: "instant" });
    engine.current?.setProgress(p);
    engine.current?.warp();
  }, []);

  const close = useCallback(() => {
    engine.current?.close();
    setOpen((slug) => {
      if (slug) requestAnimationFrame(() => tags.current.get(slug)?.focus({ preventScroll: true }));
      return null;
    });
  }, []);

  // While a project is open the page holds still; Escape steps back.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    card.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => {
      html.style.overflow = before;
      window.removeEventListener("keydown", key);
    };
  }, [open, close]);

  const tap = useCallback((slug: string) => {
    setHits((h) => ({ ...h, [slug]: Math.min(3, (h[slug] ?? 0) + 1) }));
    engine.current?.hit(slug);
  }, []);

  if (phase === "off") return null;

  const current = stops[world];
  const project = open ? stops.flatMap((s) => s.projects).find((p) => p.slug === open) : undefined;
  const live = phase === "ready";

  return (
    <section ref={root} aria-label={copy.region} data-testid="journey" data-phase={phase} className={css.track}>
      <div className={css.stage}>
        <canvas
          ref={canvas}
          aria-hidden="true"
          className={css.canvas}
          onClick={(ev) => {
            const e = engine.current;
            if (!e || open) return;
            const r = ev.currentTarget.getBoundingClientRect();
            const x = ((ev.clientX - r.left) / r.width) * 2 - 1;
            const y = 1 - ((ev.clientY - r.top) / r.height) * 2;
            const slug = e.click(x, y);
            if (slug) setHits((h) => ({ ...h, [slug]: Math.min(3, (h[slug] ?? 0) + 1) }));
          }}
        />

        <div className={cn(css.veil, live && css.veilGone)} aria-hidden={live}>
          <span className={css.cube} aria-hidden="true">
            <i /><i /><i />
          </span>
          {phase === "idle" ? (
            // Only shown under reduced motion (see the stylesheet).
            <div className={css.calm}>
              <p>{copy.calm}</p>
              <button type="button" className={css.solid} onClick={start}>{copy.start}</button>
            </div>
          ) : (
            <p className={css.loading} role="status">{live ? "" : copy.loading}</p>
          )}
        </div>

        <div className={cn(css.hud, live && css.hudOn, open && css.hudDim)}>
          {stops.flatMap((s) => s.projects.map((p) => ({ p, s }))).map(({ p, s }) => {
            const n = hits[p.slug] ?? 0;
            const done = found[p.slug];
            return (
              <button
                key={p.slug}
                type="button"
                ref={(b) => { if (b) tags.current.set(p.slug, b); else tags.current.delete(p.slug); }}
                className={css.tag}
                data-show="false"
                tabIndex={-1}
                style={{ "--glow": p.glow } as React.CSSProperties}
                aria-label={done ? `${p.title}. ${copy.open}` : `${s.action}: ${3 - n} ${copy.hits}`}
                onClick={() => tap(p.slug)}
              >
                <span className={css.tagBody} key={done ? "open" : `hit${n}`}>
                  {done ? (
                    <>
                      <b>{p.title}</b>
                      <em>{copy.open}</em>
                    </>
                  ) : (
                    <>
                      <b>{s.action}</b>
                      <span className={css.pips} aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} data-on={i < n} />)}</span>
                    </>
                  )}
                </span>
              </button>
            );
          })}

          <nav aria-label={copy.worlds} className={css.keys}>
            {stops.map((s, i) => (
              <button key={s.id} type="button" className={css.key} aria-label={s.name} aria-current={i === world ? "step" : undefined} onClick={() => hop(i)}>
                <b aria-hidden="true">{i + 1}</b>
                <span aria-hidden="true">{s.name}</span>
              </button>
            ))}
          </nav>
          <div className={css.place} key={current.id}>
            <p className={css.placeName}>{current.name}</p>
            <p className={css.placeLine} key={String(coda)}>{coda && current.coda ? current.coda : current.line}</p>
          </div>
          <p className={cn(css.scroll, walked && css.scrollGone)} aria-hidden={walked}>
            <span aria-hidden="true" />
            {copy.scroll}
          </p>
          <span ref={bar} className={css.bar} aria-hidden="true" />
          <a href="#intro" className={css.skip}>{copy.skip}</a>
        </div>

        {project ? (
          <div ref={card} role="dialog" aria-modal="true" aria-labelledby="journey-card-title" tabIndex={-1} className={css.card}>
            <p className={css.role}>{project.role}</p>
            <h2 id="journey-card-title">{project.title}</h2>
            <p className={css.summary}>{project.summary}</p>
            {project.soon ? <p className={css.soon}>{copy.soon}</p> : null}
            <div className={css.actions}>
              {project.caseHref ? <Link href={project.caseHref} className={css.solid}>{copy.caseStudy}</Link> : null}
              {project.liveHref ? (
                <a href={project.liveHref} target="_blank" rel="noopener noreferrer" className={project.caseHref ? css.line : css.solid}>{copy.live}</a>
              ) : null}
              <button type="button" className={css.line} onClick={close}>{copy.close}</button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
