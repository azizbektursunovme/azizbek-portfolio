"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import type { Engine, EngineEvents, LabelState } from "./engine";
import type { journeyCopy } from "@/data/journey";
import { cn } from "@/lib/cn";
import { classify, forced, pickTier, QUALITY, renderer, walks, type Tier } from "./quality";
import css from "./journey.module.css";

export interface JourneyProject {
  slug: string;
  image: string;
  small: string;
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
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
/** Where each world begins on the track, 0..1. */
const STARTS = LENGTHS.map((_, i) => LENGTHS.slice(0, i).reduce((a, b) => a + b, 0) / TOTAL);

/** Remembered for the visit when 3D turned out hopeless here, so later pages open straight on the hero. */
const giveUp = () => { try { sessionStorage.setItem("walk", "off"); } catch {} };
const gaveUp = () => { try { return sessionStorage.getItem("walk") === "off"; } catch { return false; } };

const NOOP: EngineEvents = { onReady() {}, onWorld() {}, onFound() {}, onOpen() {}, onProgress() {}, onLabels() {}, onWait() {}, onSlow() {}, onLost() {}, onFail() {} };

/** A walk left for a case study is kept for two minutes, so Back returns to it at once. Phones let go of it to free memory. */
let kept: { engine: Engine; key: string; timer: number } | undefined;
function letGo() {
  if (!kept) return;
  clearTimeout(kept.timer);
  kept.engine.dispose();
  kept = undefined;
}

/**
 * The 3D walk. Scroll position is the walk; every project is a real button that
 * follows its object on screen, so keyboard and screen-reader visitors get the
 * same work. Three.js loads only here and only in the browser.
 */
export default function Journey({ copy, stops, tape, name }: { copy: Record<keyof typeof journeyCopy, string>; stops: StopProps[]; tape: string[]; name: string }) {
  const root = useRef<HTMLElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const tags = useRef(new Map<string, HTMLButtonElement>());
  const bar = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const lost = useRef(0);
  const seen = useRef<string[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [world, setWorld] = useState(0);
  const [coda, setCoda] = useState(false);
  const [walked, setWalked] = useState(false);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [found, setFound] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(null);
  /** World the visitor asked for while it is still being built. */
  const [waiting, setWaiting] = useState<number | null>(null);
  const [slow, setSlow] = useState<"no" | "yes" | "ignored">("no");

  const start = useCallback(() => setPhase((p) => (p === "idle" ? "loading" : p)), []);

  /** Ends the 3D for good and leaves the visitor where the page below begins. */
  const off = useCallback(() => {
    const r = root.current?.getBoundingClientRect();
    const top = r && r.height > 0 ? (r.bottom > STAGE_END ? 0 : window.scrollY - r.height) : null;
    engine.current?.dispose();
    engine.current = null;
    setOpen(null);
    setPhase("off");
    if (top !== null) requestAnimationFrame(() => window.scrollTo({ top, behavior: "instant" }));
  }, []);

  /** Where the page is scrolled to, as a share of the walk. */
  const progress = useCallback(() => {
    const r = root.current!.getBoundingClientRect();
    return -r.top / Math.max(1, r.height - window.innerHeight);
  }, []);

  // Build the worlds only once the stage is on screen, so a visit to #contact
  // never pays for them. Motion-sensitive visitors start it themselves.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (!walks(classify(renderer()), window.location.search, gaveUp())) return setPhase("off");
    document.documentElement.classList.add("webgl");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && start());
    io.observe(el);
    return () => io.disconnect();
  }, [start]);

  useEffect(() => {
    if (phase !== "loading" || engine.current) return;
    const box = holder.current;
    if (!box) return;
    let dead = false;
    const want = forced(window.location.search);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nav = navigator as Navigator & { deviceMemory?: number };
    let tier: Tier = want.tier ?? pickTier({ renderer: renderer() ?? "", touch: window.matchMedia("(pointer: coarse)").matches, width: window.innerWidth, cores: nav.hardwareConcurrency, memory: nav.deviceMemory });
    // A lost context usually means the graphics memory ran out: come back lighter.
    if (lost.current) tier = "low";
    const narrow = window.innerWidth / window.innerHeight < 0.8;
    const key = JSON.stringify([tape, name, narrow]);
    const sizes = new Map<string, { w: number; h: number; at: string }>();
    const events: EngineEvents = {
      onReady: () => setPhase("ready"),
      onWorld: setWorld,
      onFound: (slug) => {
        seen.current.push(slug);
        setFound((f) => ({ ...f, [slug]: true }));
      },
      onOpen: setOpen,
      onProgress: (w, t) => {
        bar.current?.style.setProperty("--walk", ((w + t) / stops.length).toFixed(4));
        setCoda(t > 0.85);
      },
      onLabels: (list: LabelState[]) => {
        for (const l of list) {
          const b = tags.current.get(l.slug);
          if (!b) continue;
          const show = String(l.show);
          let size = sizes.get(l.slug);
          if (b.dataset.show !== show) {
            b.dataset.show = show;
            b.tabIndex = l.show ? 0 : -1;
            size = undefined;
          }
          if (!l.show) continue;
          // Measured when it appears and when its text changes, not on every frame.
          if (!size || b.dataset.text !== size.at) sizes.set(l.slug, (size = { w: b.offsetWidth, h: b.offsetHeight, at: b.dataset.text ?? "" }));
          // Keep the whole label on screen, below the site header.
          const half = size.w / 2 + 8;
          const x = Math.min(Math.max(l.x, half), window.innerWidth - half);
          const y = Math.max(l.y, 76 + size.h);
          b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
        }
      },
      onWait: (w) => setWaiting(w ? Math.min(stops.length - 1, STARTS.findLastIndex((s) => s <= progress())) : null),
      onSlow: (hopeless) => {
        if (!hopeless) return setSlow((v) => (v === "no" ? "yes" : v));
        giveUp();
        off();
      },
      onLost: () => {
        engine.current?.dispose();
        engine.current = null;
        setOpen(null);
        if (++lost.current > 1) return off();
        setPhase("loading");
      },
      onFail: (err) => {
        console.error(err);
        off();
      },
    };

    if (kept && kept.key === key && !lost.current) {
      const e = kept.engine;
      clearTimeout(kept.timer);
      kept = undefined;
      engine.current = e;
      e.listen(events);
      box.append(e.el);
      e.opened.forEach((s) => events.onFound(s));
      setPhase("ready");
      return;
    }
    letGo();

    const canvas = document.createElement("canvas");
    canvas.className = css.canvas;
    box.replaceChildren(canvas);
    (async () => {
      try {
        const [{ Engine }, { createVoxelWorld }] = await Promise.all([import("./engine"), import("./voxelWorld")]);
        if (dead) return;
        type Three<T> = [T, T, T];
        const source = (i: number) => stops[i].projects.map((p) => ({ slug: p.slug, image: p.image, small: p.small, aspect: 1.6 })) as Three<{ slug: string; image: string; small: string; aspect: number }>;
        const glow = stops[0].projects.map((p) => p.glow) as Three<string>;
        const q = QUALITY[tier];
        const e = new Engine(
          canvas,
          [
            { length: LENGTHS[0], build: () => createVoxelWorld(source(0), glow, q, narrow) },
            {
              length: LENGTHS[1],
              build: function* () {
                let m!: typeof import("./cityWorld");
                yield import("./cityWorld").then((x) => (m = x));
                return yield* m.createCityWorld(source(1), name, q, true);
              },
            },
            {
              length: LENGTHS[2],
              build: function* () {
                let m!: typeof import("./signalWorld");
                // The tape in this world is printed in the site's own typeface.
                yield Promise.all([
                  import("./signalWorld").then((x) => (m = x)),
                  document.fonts.load(`900 40px ${getComputedStyle(document.body).fontFamily}`, tape.join("")).catch(() => []),
                ]);
                return yield* m.createSignalWorld(source(2), tape, q, narrow);
              },
            },
          ],
          events,
          q,
          { insist: want.on, still, key, opened: seen.current },
        );
        engine.current = e;
        await e.start(progress());
      } catch (err) {
        if (dead) return;
        console.warn(err);
        giveUp();
        off();
      }
    })();
    return () => {
      dead = true;
    };
  }, [phase, stops, tape, name, off, progress]);

  useEffect(
    () => () => {
      const e = engine.current;
      engine.current = null;
      if (!e) return;
      if (e.q.tier === "low" || !e.settled) return e.dispose();
      e.close();
      e.setPaused(true);
      e.el.remove();
      letGo();
      e.listen({ ...NOOP, onLost: letGo, onFail: letGo });
      kept = { engine: e, key: e.key, timer: window.setTimeout(letGo, 120_000) };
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
      const p = progress();
      e.setProgress(p);
      if (p > 0.012) setWalked(true);
      e.setPaused(el.getBoundingClientRect().bottom < -40 || document.hidden);
    };
    const size = () => { e.measure(); read(); };
    const move = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse") e.setPointer((ev.clientX / window.innerWidth) * 2 - 1, 1 - (ev.clientY / window.innerHeight) * 2);
    };
    const key = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey || el.getBoundingClientRect().bottom < STAGE_END) return;
      if (ev.code === "KeyW" || ev.code === "KeyS") window.scrollBy({ top: ev.code === "KeyW" ? 170 : -170, behavior: "smooth" });
    };
    size();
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
  }, [phase, progress]);

  /** The small keys on the left: hop straight to a world. */
  const hop = useCallback((i: number) => {
    const el = root.current;
    if (!el) return;
    // A step inside, past the point where the head is held still for the crossing.
    const p = i ? STARTS[i] + 0.02 : 0;
    window.scrollTo({ top: el.offsetTop + (el.offsetHeight - window.innerHeight) * p, behavior: "instant" });
    engine.current?.setProgress(p);
    engine.current?.warp();
  }, []);

  /** Leaving the walk is a jump: gliding over the whole track would mean drawing all of it. */
  const skip = useCallback((ev: MouseEvent) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    engine.current?.setPaused(true);
    const html = document.documentElement;
    html.style.scrollBehavior = "auto";
    setTimeout(() => (html.style.scrollBehavior = ""), 60);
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
  const fps = live && /[?&]fps\b/.test(window.location.search);

  return (
    <section ref={root} aria-label={copy.region} data-testid="journey" data-phase={phase} className={css.track}>
      <div className={css.stage}>
        <div
          ref={holder}
          aria-hidden="true"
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
        {fps ? <Meter engine={engine} /> : null}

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
                data-text={done ? "open" : `${n}`}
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
              <button key={s.id} type="button" className={css.key} aria-label={s.name} aria-current={i === (waiting ?? world) ? "step" : undefined} aria-busy={waiting === i || undefined} onClick={() => hop(i)}>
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
        </div>

        {/* Outside the overlay, so it can be used while the worlds are still loading. */}
        {open ? null : <a href="#intro" className={css.skip} onClick={skip}>{copy.skip}</a>}

        {slow === "yes" && live && !open ? (
          <div role="status" className={css.heavy}>
            <p>{copy.heavy}</p>
            <div className={css.actions}>
              <a href="#intro" className={css.solid} onClick={skip}>{copy.skip}</a>
              <button type="button" className={css.line} onClick={() => setSlow("ignored")}>{copy.close}</button>
            </div>
          </div>
        ) : null}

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

/** ?fps shows what this device really manages: frame times, resolution, tier. For checking on real hardware. */
function Meter({ engine }: { engine: React.RefObject<Engine | null> }) {
  const out = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const s = engine.current?.stats();
      if (!s || !out.current) return;
      const f = (ms: number) => (ms ? (1000 / ms).toFixed(0) : "–");
      out.current.textContent = `${f(s.p50)} fps · 95%: ${s.p95.toFixed(0)} ms\n${s.tier} · −${s.level} · ${s.width}×${s.height}\n${s.calls} draws · ${(s.tris / 1000).toFixed(0)}k tri${s.building ? " · building" : ""}\n${renderer()}`;
    }, 500);
    return () => clearInterval(id);
  }, [engine]);
  return <pre ref={out} className={css.meter} aria-hidden="true" />;
}
