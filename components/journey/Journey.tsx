"use client";

import { Children, Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import type { Engine, EngineEvents, Flown, LabelState } from "./engine";
import type { journeyCopy } from "@/data/journey";
import { corridor } from "@/data/corridor";
import type { RoomData, RoomLink } from "@/data/room";
import { cn } from "@/lib/cn";
import { holdPage } from "@/lib/hold";
import Gate, { type GateState } from "./Gate";
import Intro from "./intro/Intro";
import { classify, forced, pickTier, QUALITY, renderer, walks, type Tier } from "./quality";
import { music } from "@/components/music";
import { cue, sound, type Place } from "./sound";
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
interface Contact { email: string; links: { label: string; href: string }[] }
type Phase = "idle" | "loading" | "ready" | "off";

/** Each world's share of the scroll track. The sky is not on it. */
const LENGTHS = [1, 1.15, 1.25, 0.25 + 0.3 * corridor.length, 0.35];
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
/** Where each world begins on the track, 0..1. */
const STARTS = LENGTHS.map((_, i) => LENGTHS.slice(0, i).reduce((a, b) => a + b, 0) / TOTAL);
/** The world at such a share of the track. */
const worldAt = (p: number) => STARTS.filter((s) => s <= Math.max(0, p)).length - 1;

const PLACES: Place[] = ["valley", "city", "signal", "corridor", "room", "sky"], WIRE = 3, ROOM = 4, SKY = 5;

/** Things in the workshop go by this name in the engine. */
const inRoom = (slug: string) => slug.startsWith("room-");

/** Remembered for the visit when 3D turned out hopeless here, so later pages open on the light version. */
const giveUp = () => { try { sessionStorage.setItem("walk", "off"); } catch {} };
/** This device got the lightest version in the end: for a week it begins with that one, then it may try again. */
const lighter = {
  set() { try { localStorage.setItem("walk-lite", String(Date.now())); } catch {} },
  get() { try { return Date.now() - Number(localStorage.getItem("walk-lite")) < 7 * 864e5; } catch { return false; } },
};
const gaveUp = () => { try { return sessionStorage.getItem("walk") === "off"; } catch { return false; } };
/**
 * How often the browser has killed this tab in the middle of the walk, for want
 * of memory as a rule. Nothing else tells of it: the number stands one higher
 * for as long as the walk is up and seen, and whoever leaves in the ordinary
 * way sets it right again.
 */
const falls = {
  get() {
    // A duplicated tab brings the number along although the first one is alive.
    const from = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (from?.type === "back_forward" && !(document as Document & { wasDiscarded?: boolean }).wasDiscarded) return 0;
    try { return Number(sessionStorage.getItem("walk-up")) || 0; } catch { return 0; }
  },
  set(n: number) { try { if (n) sessionStorage.setItem("walk-up", String(n)); else sessionStorage.removeItem("walk-up"); } catch {} },
};

/** A piece of the walk's code. On a shaky line one try is not enough. */
const piece = async <T,>(load: () => Promise<T>): Promise<T> => {
  for (let n = 1; ; n++) {
    try { return await load(); } catch (err) {
      if (n > 2) throw err;
      await new Promise((r) => setTimeout(r, 1200 * n));
    }
  }
};

/** Said yes on this visit: coming back from a case goes straight on. A reload asks again. */
let inside = false;

/** Skipped on this visit: coming back from a case shows the light version again. A reload brings the walk back. */
let skipped = false;

/** Projects out of their hiding places on this visit; a phone that comes back from a case builds its worlds anew. In the corridor nothing hides them. */
const out: string[] = corridor.map((p) => p.slug);

const NOOP: EngineEvents = { onReady() {}, onBuilt() {}, onWorld() {}, onFound() {}, onTouch() {}, onOpen() {}, onProgress() {}, onLabels() {}, onRoam() {}, onSeat() {}, onFly() {}, onWait() {}, onSlow() {}, onLost() {}, onFail() {} };

/** A walk left for a case study is kept for two minutes, so Back returns to it at once. Phones let go of it to free memory. */
let kept: { engine: Engine; key: string; timer: number } | undefined;
/** When Back or Forward was last pressed, and where on the walk the page stood when it was left (0..1). */
let popped = -1e9, stood: number | null = null;
const returned = () => performance.now() - popped < 5000;
/** Brought down to the lightest version on this visit, and told so, and what the visitor said to that. */
let spared = false, told = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (popped = performance.now()));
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
export default function Journey({ copy, stops, room, tape, name, contact }: { copy: Record<keyof typeof journeyCopy, string>; stops: StopProps[]; room: RoomData; tape: string[]; name: string; contact: Contact }) {
  const root = useRef<HTMLElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const tags = useRef(new Map<string, HTMLButtonElement>());
  const bar = useRef<HTMLSpanElement>(null);
  /** What no label may lie under, and where it is: measured when it comes and when the window changes. */
  const keys = useRef<HTMLElement>(null), board = useRef<HTMLButtonElement>(null), stick = useRef<HTMLDivElement>(null);
  const taken = useRef<{ el: HTMLElement | null; box?: DOMRect }[]>([]);
  const card = useRef<HTMLDivElement>(null);
  /** When a finger last pressed one of the walk's buttons. */
  const lifted = useRef(-1000);
  /** Lost graphics contexts close together, and when the last one was. */
  const lost = useRef(0), lostAt = useRef(0);
  /** What `falls` said when this page began. */
  const fell = useRef<number | null>(null);
  /** The world last heard, to tell a crossing from the first arrival. */
  const at = useRef(-1);
  const [phase, setPhase] = useState<Phase>("idle");
  /** Counted up when the walk has to be built once more. */
  const [again, setAgain] = useState(0);
  const [gate, setGate] = useState<GateState>(() => (inside ? "open" : "shut"));
  /** The spider in front of the entrance has the screen. */
  const [intro, setIntro] = useState(!inside);
  /** Until then nothing is built: the graphics chip has one queue, and every program compiled for a world would hold the spider up. */
  const quiet = useRef<{ over: Promise<void>; end: () => void }>(null);
  if (!quiet.current) { let end = () => {}; const over = new Promise<void>((r) => (end = r)); quiet.current = { over, end }; if (inside) end(); }
  useEffect(() => { if (!intro || gate !== "shut") quiet.current?.end(); }, [intro, gate]);
  const introduced = useCallback(() => setIntro(false), []);
  const [tier, setTier] = useState<Tier | null>(null);
  const [world, setWorld] = useState(0);
  const [coda, setCoda] = useState(false);
  const [walked, setWalked] = useState(false);
  /** Still outside, in front of the question. */
  const outside = gate === "shut" || gate === "asked";
  /** At the far end of the last world. */
  const end = world === SKY || (coda && world === ROOM);
  /** Leaving by aeroplane. */
  const [flight, setFlight] = useState<Flown>("no");
  const letter = useRef<HTMLDivElement>(null);
  const go = useRef(() => {});
  const [hits, setHits] = useState<Record<string, number>>({});
  const [found, setFound] = useState<Record<string, boolean>>(() => Object.fromEntries(out.map((s) => [s, true])));
  const [open, setOpen] = useState<string | null>(null);
  /** Which of the things an open device holds is up. */
  const [sample, setSample] = useState(0);
  /** In the workshop, steering by themselves. */
  const [roam, setRoam] = useState(false);
  const [seated, setSeated] = useState(false);
  /** What of it they have tried already: the hints for these are gone. */
  const [tried, setTried] = useState({ turn: false, walk: false, open: false });
  const press = useRef<{ id: number; x: number; y: number; far: number; label: boolean; axis: "" | "x" | "y"; across: number } | null>(null);
  /** The sites just out of the picture, and the buttons that turn to them. */
  const beyond = useRef<{ [side: string]: string | undefined }>({});
  const arrows = useRef<{ [side: string]: HTMLButtonElement | null }>({});
  const [swept, setSwept] = useState(false);
  /** World the visitor asked for while it is still being built. */
  const [waiting, setWaiting] = useState<number | null>(null);
  const [slow, setSlow] = useState<"no" | "yes" | "ignored">("no");

  const start = useCallback(() => setPhase((p) => (p === "idle" ? "loading" : p)), []);

  /** Takes the walk down, with everything the page knew about where it stood. */
  const clear = useCallback(() => {
    engine.current?.dispose();
    engine.current = null;
    setOpen(null);
    setFlight("no");
    setRoam(false);
    setSeated(false);
    setWaiting(null);
  }, []);
  /** Ends the 3D for good and shows the light version from its top. */
  const off = useCallback(() => {
    // Also for the way back from a case: what has failed here need not fail again in front of them.
    skipped = true;
    clear();
    setPhase("off");
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
  }, [clear]);
  /** And puts it up again, in the version that suits. */
  const rebuild = useCallback(() => {
    clear();
    setPhase("loading");
    setAgain((n) => n + 1);
  }, [clear]);

  /** Where the page is scrolled to, as a share of the walk. */
  const progress = useCallback(() => {
    // On the way to another page a frame or a scroll event may still come after the walk has left this one.
    const r = root.current?.getBoundingClientRect();
    return r ? -r.top / Math.max(1, r.height - window.innerHeight) : 0;
  }, []);

  /** Until when the page is kept where it was, after the window has changed its shape. */
  const turned = useRef(0);
  /** Puts the page at such a share of the walk. */
  const put = useCallback((p: number) => {
    const el = root.current;
    if (!el) return;
    turned.current = 0;
    window.scrollTo({ top: el.offsetTop + (el.offsetHeight - window.innerHeight) * p, behavior: "instant" });
    engine.current?.setProgress(p);
  }, []);

  /** Out through the star door: back to the far end of the corridor. */
  const leave = useCallback(() => {
    put(STARTS[ROOM] - 0.14 / TOTAL);
    engine.current?.warp();
  }, [put]);

  // Which page this is gets settled before the first paint. Motion-sensitive
  // visitors start the walk themselves.
  useLayoutEffect(() => {
    if (skipped || !walks(classify(renderer()), window.location.search, gaveUp())) return setPhase("off");
    document.documentElement.classList.add("webgl");
    if (inside || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) start();
  }, [start]);

  /** The answer at the entrance. Given early, it opens by itself once the world is there. */
  const yes = useCallback(() => {
    // Inside the click or key press: only here may a page begin to sound.
    sound.wake();
    start();
    setGate((g) => (g === "shut" ? "asked" : g));
  }, [start]);
  useEffect(() => {
    if (gate !== "asked" || phase !== "ready") return;
    inside = true;
    engine.current?.enter();
    cue("yes");
    setGate("opening");
  }, [gate, phase]);
  useEffect(() => {
    if (gate !== "opening") return;
    const id = setTimeout(() => setGate("open"), 1300);
    return () => clearTimeout(id);
  }, [gate]);

  useEffect(() => {
    if (phase !== "loading" || engine.current) return;
    const box = holder.current;
    if (!box) return;
    // A context lost in the background would be lost there again: wait until somebody looks.
    if (lost.current && document.hidden) {
      const seen = () => setAgain((n) => n + 1);
      document.addEventListener("visibilitychange", seen, { once: true });
      return () => document.removeEventListener("visibilitychange", seen);
    }
    let dead = false;
    // Back returns to where they were, whatever the browser makes of the scroll position, and whenever it does.
    let back = returned() ? stood : null;
    if (back !== null) put(back);
    const want = forced(window.location.search);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nav = navigator as Navigator & { deviceMemory?: number };
    let tier: Tier = want.tier ?? pickTier({ renderer: renderer() ?? "", touch: window.matchMedia("(pointer: coarse)").matches, width: window.innerWidth, cores: nav.hardwareConcurrency, memory: nav.deviceMemory });
    // A lost context usually means the graphics memory ran out: come back lighter.
    if (lost.current) tier = tier === "lite" ? "lite" : "low";
    // What this device could not carry before it need not try again. One step down is enough: it may have had a bad day.
    if (!want.tier && spared) tier = "lite";
    else if (!want.tier && lighter.get()) tier = tier === "high" ? "mid" : tier === "mid" ? "low" : "lite";
    // The browser killed the tab over this walk: one step lighter each time, and the third time none at all.
    const before = want.on ? 0 : (fell.current ??= falls.get());
    if (before > 2) { giveUp(); return off(); }
    if (before) tier = before > 1 || tier === "low" || tier === "lite" ? "lite" : "low";
    /** One more try with the lightest version. False when this already is it, or when the visitor picked a version. */
    const lighten = () => {
      if (tier === "lite" || want.on) return false;
      spared = true;
      lighter.set();
      rebuild();
      return true;
    };
    setTier(tier);
    /** An upright phone, as it is held when a world is built. */
    const narrow = () => window.innerWidth / window.innerHeight < 0.8;
    const key = JSON.stringify([tape, name, narrow()]);
    const sizes = new Map<string, { w: number; h: number; at: string }>();
    let first: string | undefined;
    /** Worlds built so far. */
    let up = 0;
    /** Boxes of the names already placed in this frame. */
    const spots: number[][] = [];
    const events: EngineEvents = {
      onReady: () => {
        setPhase("ready");
        sound.prepare();
        // A few kilobytes each, but asked for late they would stand in line behind photographs.
        for (const further of [() => import("./signalWorld"), () => import("./corridorWorld"), () => import("./roomWorld"), () => import("./jetWorld")]) void further().catch(() => {});
      },
      onWorld: (w) => {
        if (at.current >= 0 && at.current !== w && w !== SKY) cue("cross");
        at.current = w;
        setWorld(w);
      },
      onFound: (slug) => {
        if (!out.includes(slug)) out.push(slug);
        setFound((f) => ({ ...f, [slug]: true }));
      },
      onBuilt: (slugs) => {
        if (++up > 1) music.behind(false);
        setHits((h) => {
          const left = Object.entries(h).filter(([slug]) => !slugs.includes(slug));
          return left.length === Object.keys(h).length ? h : Object.fromEntries(left);
        });
      },
      onOpen: (slug, i) => {
        // A finger still turning the head has nothing to do with the card that opens under it.
        press.current = null;
        setSample(i);
        setOpen(slug);
        if (inRoom(slug)) setTried((t) => ({ ...t, open: true }));
      },
      onProgress: (w, t) => {
        bar.current?.style.setProperty("--walk", ((w + t) / stops.length).toFixed(4));
        setCoda(t > 0.85);
      },
      onLabels: (list: LabelState[]) => {
        // Another world: the labels of the one before go with it.
        if (list[0]?.slug !== first) {
          first = list[0]?.slug;
          const here = new Set(list.map((l) => l.slug));
          for (const [slug, b] of tags.current) if (!here.has(slug)) { b.dataset.show = "false"; b.tabIndex = -1; }
        }
        // The world keys are buttons too: no label may lie under them.
        const boxes = [keys, board, stick].map((ref, i) => {
          // The keys are hidden above the clouds on phones, and have no box there.
          if (taken.current[i]?.el !== ref.current || (!i && !taken.current[i]?.box?.width)) taken.current[i] = { el: ref.current, box: ref.current?.getBoundingClientRect() };
          return taken.current[i]?.box;
        });
        const k = boxes[0], side = k && k.left < window.innerWidth / 2;
        spots.length = 0;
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
          if (inRoom(l.slug)) continue;
          // Keep the whole label on screen, below the site header.
          const half = size.w / 2 + 8;
          let y = Math.max(l.y, 76 + size.h);
          // Held beside the keys as well, and let go of little by little as it rises past them: it may not leap from under a pointer.
          const by = k?.width ? Math.min(1, Math.max(0, (Math.min(y - k.top, k.bottom - y + size.h) + 46) / 40)) : 0;
          const x = Math.min(Math.max(l.x, half + (k && side ? by * (k.right + 4) : 0)), window.innerWidth - half - (k && !side ? by * (window.innerWidth - k.left + 4) : 0));
          // Where they would lie on one another the later one stands above: a tap has to hit what it is meant for.
          for (const o of spots) if (x - half < o[2] && x + half > o[0] && y - size.h < o[3] && y > o[1]) y = Math.max(o[1] - 4, 76 + size.h);
          spots.push([x - half, y - size.h, x + half, y]);
          b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
        }
        // The nearest site on either side that a turn of the head would bring into view.
        for (const side of [-1, 1]) {
          const near = list.filter((l) => l.aside === side && !inRoom(l.slug)).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
          beyond.current[side] = near?.slug;
          const b = arrows.current[side], show = String(!!near);
          if (b && b.dataset.show !== show) { b.dataset.show = show; b.tabIndex = near ? 0 : -1; }
        }
        spots.length = 0;
        for (const o of boxes) if (o?.width) spots.push([o.left - 6, o.top - 6, o.right + 6, o.bottom + 6]);
        const W = window.innerWidth;
        const seen = list.filter((l) => l.show && inRoom(l.slug)).sort((a, b) => Number(b.hover) - Number(a.hover) || Math.abs(a.x - W / 2) - Math.abs(b.x - W / 2));
        for (const l of seen) {
          // Every thing keeps its dot; its name shows where there is room for it.
          const b = tags.current.get(l.slug)!, s = sizes.get(l.slug)!;
          const box = [l.x - s.w / 2 - 6, l.y - s.h - 6, l.x + s.w / 2 + 6, l.y + 6];
          const clear = box[0] > 0 && box[2] < W && box[1] > 70 && !spots.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
          if (clear || l.hover) spots.push(box);
          b.dataset.name = String(clear || l.hover);
          b.style.transform = `translate3d(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px,0) translate(-50%,-100%)`;
        }
      },
      onRoam: setRoam,
      onSeat: setSeated,
      onFly: setFlight,
      onTouch: (slug) => { if (slug === "room-door") leave(); if (slug === "room-gate") go.current(); },
      onWait: (w) => setWaiting(w ? (engine.current?.flying && at.current !== SKY ? SKY : worldAt(progress())) : null),
      onSlow: (hopeless) => {
        if (lighten()) return;
        if (!hopeless) return told ? undefined : setSlow((v) => (v === "no" ? "yes" : v));
        giveUp();
        off();
      },
      onLost: () => {
        // Twice within a minute, in plain sight: this device cannot hold it. A phone that takes the context away
        // whenever its owner is in another app is no such case.
        const now = Date.now();
        lost.current = !document.hidden && now - lostAt.current < 60_000 ? lost.current + 1 : 1;
        lostAt.current = now;
        if (lost.current > 1) return off();
        rebuild();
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
      if (back !== null) {
        turned.current = performance.now() + 500;
        return;
      }
      requestAnimationFrame(() => {
        if (engine.current !== e) return;
        // Next.js may have drawn this page before anyone here heard of the button (when the first page was another one).
        if (returned() && stood !== null) return put(stood);
        // Whoever opens the page anew starts at its top, and is not raced there through every world.
        const p = progress();
        if (Math.abs(p - e.stats().at / TOTAL) > 0.04) { e.setProgress(p); e.warp(); }
      });
      return;
    }
    letGo();
    music.behind(true);

    const canvas = document.createElement("canvas");
    canvas.className = css.canvas;
    box.replaceChildren(canvas);
    (async () => {
      try {
        const [{ Engine }, { createVoxelWorld }] = await piece(() => Promise.all([import("./engine"), import("./voxelWorld")]));
        await quiet.current?.over;
        if (dead) return;
        type Three<T> = [T, T, T];
        const source = (i: number) => stops[i].projects.map((p) => ({ slug: p.slug, image: p.image, small: p.small, aspect: 1.6 })) as Three<{ slug: string; image: string; small: string; aspect: number }>;
        const glow = stops[0].projects.map((p) => p.glow) as Three<string>;
        const q = QUALITY[tier];
        const e = new Engine(
          canvas,
          [
            { length: LENGTHS[0], build: () => createVoxelWorld(source(0), glow, q, narrow()) },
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
                return yield* m.createSignalWorld(source(2), tape, q, narrow(), true);
              },
            },
            {
              length: LENGTHS[WIRE],
              light: true,
              build: function* () {
                let m!: typeof import("./corridorWorld");
                yield import("./corridorWorld").then((x) => (m = x));
                return yield* m.createCorridorWorld(stops[WIRE].projects.map((p) => ({ slug: p.slug, image: p.image, small: p.small, glow: p.glow, aspect: 1.6 })), q, narrow(), still, true);
              },
            },
            {
              length: LENGTHS[ROOM],
              build: function* () {
                let m!: typeof import("./roomWorld");
                const fonts = { sans: getComputedStyle(document.body).fontFamily };
                yield Promise.all([
                  import("./roomWorld").then((x) => (m = x)),
                  // The monitor, the phone and the sketchbook are set in the site's own typeface.
                  document.fonts.load(`900 40px ${fonts.sans}`, room.text.name + room.text.title).catch(() => []),
                ]);
                const samples = Object.fromEntries(room.items.map((i) => [i.id, i.samples.map((s) => s.show)])) as Parameters<typeof m.createRoomWorld>[0]["samples"];
                return yield* m.createRoomWorld({ samples, text: room.text }, fonts, q, still);
              },
            },
            {
              length: 0,
              build: function* () {
                let m!: typeof import("./jetWorld");
                yield import("./jetWorld").then((x) => (m = x));
                return yield* m.createJetWorld(q, narrow(), still);
              },
            },
          ],
          events,
          q,
          { insist: want.on, still, hold: !inside, key, opened: out },
        );
        engine.current = e;
        if (back === null && stood !== null) {
          await new Promise(requestAnimationFrame);
          if (dead) return;
          if (returned()) put((back = stood));
        }
        await e.start(back ?? progress());
      } catch (err) {
        if (dead) return;
        console.warn(err);
        if (/too slow/.test(String(err)) && lighten()) return;
        // A file that got lost on the way says nothing about this device: the next page may try again.
        if ((err as Error | undefined)?.name !== "ChunkLoadError") giveUp();
        off();
      }
    })();
    return () => {
      dead = true;
    };
  }, [phase, again, stops, room, tape, name, off, rebuild, progress, leave, put]);

  useEffect(
    () => () => {
      const e = engine.current;
      engine.current = null;
      if (!e) return;
      stood = e.stats().at / TOTAL;
      if (e.q.tier === "low" || !e.settled || e.flying) return e.dispose();
      e.close();
      e.setPaused(true);
      e.el.remove();
      letGo();
      e.listen({ ...NOOP, onLost: letGo, onFail: letGo });
      kept = { engine: e, key: e.key, timer: window.setTimeout(letGo, 120_000) };
    },
    [],
  );

  // The mark that a killed tab leaves behind (see `falls`).
  useEffect(() => {
    if ((phase !== "loading" && phase !== "ready") || forced(window.location.search).on) return;
    const so = (fell.current ??= falls.get());
    const mark = () => falls.set(document.hidden ? so : so + 1), left = () => falls.set(so);
    mark();
    document.addEventListener("visibilitychange", mark);
    window.addEventListener("pagehide", left);
    window.addEventListener("pageshow", mark);
    return () => {
      left();
      document.removeEventListener("visibilitychange", mark);
      window.removeEventListener("pagehide", left);
      window.removeEventListener("pageshow", mark);
    };
  }, [phase]);

  // What one hears: the air of the place, silence outside the walk and in the background.
  useEffect(() => {
    if (phase === "off") {
      music.soft(false);
      music.behind(false);
      return sound.leave();
    }
    // Not over the loading screen either: which world it will be is known when it is there.
    if (outside || phase !== "ready") return sound.at(null);
    // On the way to the clouds and up there the flight has a track of its own.
    sound.at(world === SKY && flight !== "there" ? null : PLACES[world]);
    music.soft(flight === "gate" || flight === "up");
  }, [phase, outside, world, flight]);
  useEffect(() => () => { music.soft(false); music.behind(false); }, []);
  useEffect(() => {
    const seen = () => sound.rest(document.hidden);
    const key = (e: KeyboardEvent) => {
      if (e.code !== "KeyM" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      sound.set(!sound.get());
    };
    // Coming back from another page there is no entrance to press.
    const first = () => { if (inside && root.current) sound.wake(); };
    seen();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", first);
    // For a finger only this one counts as a press that may begin to sound.
    window.addEventListener("click", first);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", first);
      window.removeEventListener("click", first);
      sound.leave();
    };
  }, []);

  // On the walk the header wears its own style, and the light version and the
  // footer are gone; at the far end the header gives the name (app/globals.css).
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (phase === "off") return;
    html.setAttribute("data-journey", outside ? "gate" : end ? "end" : "");
    return () => html.removeAttribute("data-journey");
  }, [phase, end, outside]);

  /** In the workshop: no more scrolling, the visitor steers from here on. The camera glides the rest of the way in. */
  const steer = useCallback(() => {
    put(1);
    cue("switch");
    // The button goes away with this; the keys must not stay with it.
    (document.activeElement as HTMLElement | null)?.blur();
  }, [put]);

  // Scroll, size, visibility and pointer all feed the engine.
  useEffect(() => {
    if (phase !== "ready" || outside) return;
    const e = engine.current;
    const el = root.current;
    if (!e || !el) return;
    // In a window of another shape the track has another length, and the same scroll offset is another place on it. So the
    // place is kept instead, also against what the browser itself tries to put right in the moments after a phone is turned.
    let place = progress(), tall = el.offsetHeight, high = window.innerHeight;
    const read = () => {
      if (!root.current) return;
      const p = progress(), kept = turned.current;
      // A phone's address bar coming back leaves the end of the track a little further down. Whoever walks about in the workshop stays in it.
      const bar = window.innerHeight !== high && place > 0.9995;
      high = window.innerHeight;
      if (bar || el.offsetHeight !== tall || performance.now() < kept) {
        if (Math.abs(p - place) > 0.0004) { put(place); turned.current = kept; }
      } else {
        // From far down the way to its very top in one go, say by the name in the header: nobody wants to see it all again backwards.
        const home = p < 0.0005 && place > 0.2;
        e.setProgress((place = p));
        if (home) { if (e.flying) e.land(); else e.warp(); }
      }
      if (p > 0.012) setWalked(true);
      e.setPaused(document.hidden);
    };
    const size = () => {
      if (el.offsetHeight !== tall) { tall = el.offsetHeight; turned.current = performance.now() + 500; }
      taken.current.length = 0;
      e.measure();
      read();
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse") e.setPointer((ev.clientX / window.innerWidth) * 2 - 1, 1 - (ev.clientY / window.innerHeight) * 2);
    };
    const key = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey || root.current?.dataset.roam) return;
      // In the workshop the first step on the keys takes over by itself.
      if (at.current === SKY) return;
      if (at.current === ROOM && /^Key[WASD]$/.test(ev.code)) return steer();
      if (root.current?.querySelector("[role=dialog]")) return;
      if (at.current < ROOM && (ev.code === "ArrowLeft" || ev.code === "ArrowRight")) {
        e.sweep(ev.code === "ArrowLeft" ? 90 : -90);
        e.endDrag();
        return setSwept(true);
      }
      if (ev.code === "KeyW" || ev.code === "KeyS") window.scrollBy({ top: ev.code === "KeyW" ? 170 : -170, behavior: "smooth" });
    };
    // Two fingers to the side on a trackpad.
    const wheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || at.current >= ROOM || Math.abs(ev.deltaX) <= Math.abs(ev.deltaY) || root.current?.querySelector("[role=dialog]")) return;
      e.sweep(-ev.deltaX * (ev.deltaMode ? 30 : 1));
      e.endDrag();
      setSwept(true);
    };
    size();
    window.addEventListener("wheel", wheel, { passive: true });
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", size);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", read);
    };
  }, [phase, outside, progress, put, steer]);

  // In the workshop the wheel and the keys walk instead of scrolling the page.
  useEffect(() => {
    const e = engine.current, el = root.current;
    if (!roam || !e || !el) return;
    const walked = () => setTried((t) => (t.walk ? t : { ...t, walk: true }));
    const wheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || (ev.target as HTMLElement).closest("[role=dialog]")) return;
      if (!e.wheel(ev.deltaY * (ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? 400 : 1))) return;
      ev.preventDefault();
      if (Math.abs(ev.deltaY) > 30) walked();
    };
    const key = (ev: KeyboardEvent) => {
      const down = ev.type === "keydown";
      if (down && (ev.metaKey || ev.ctrlKey || ev.altKey)) return;
      if (!e.walkKey(ev.code, down)) return;
      ev.preventDefault();
      if (/^(Key[WASD]|Arrow(Up|Down))$/.test(ev.code)) walked();
      else setTried((t) => (t.turn ? t : { ...t, turn: true }));
    };
    const stop = () => e.letGo();
    // While Cmd is down a Mac tells of no other key being let go.
    const meta = (ev: KeyboardEvent) => { if (ev.key === "Meta") stop(); };
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("keyup", meta);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("keyup", meta);
      window.removeEventListener("blur", stop);
    };
  }, [roam]);

  /** The small keys on the left: hop straight to a world. */
  const hop = useCallback((i: number) => {
    const e = engine.current;
    // A step inside, past the point where the head is held still for the crossing. In the workshop there is nothing to
    // scroll past: the visitor stands in it and walks.
    put(i >= ROOM ? 1 : i ? STARTS[i] + 0.02 : 0);
    if (i === SKY) e?.fly();
    else if (e?.flying) e.land();
    else e?.warp();
    // Asked for another world while waiting for one: the mark goes along.
    setWaiting((w) => (w === null ? w : i));
  }, [put]);
  /** Off to the aeroplane, by the button in the room or by the gate itself. */
  const depart = useCallback(() => {
    setOpen(null);
    setTried({ turn: true, walk: true, open: true });
    hop(SKY);
  }, [hop]);
  useEffect(() => { go.current = depart; }, [depart]);
  // In the air there is nothing to scroll; Escape goes back down. Going back also puts the page where it belongs:
  // focus or a zoom may have moved it a little, and a few pixels up the workshop is not yet reached.
  useEffect(() => {
    if (flight === "no") return;
    const release = holdPage();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") hop(ROOM); };
    window.addEventListener("keydown", key);
    if (flight === "there") letter.current?.focus({ preventScroll: true });
    return () => {
      release();
      window.removeEventListener("keydown", key);
    };
  }, [flight, hop]);
  /** A tap on the picture itself, not on a label. */
  const poke = useCallback((x: number, y: number) => {
    const e = engine.current;
    if (!e) return;
    // The canvas itself: the box around it has no height of its own.
    const box = e.el.getBoundingClientRect();
    const slug = e.click(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
    if (slug && !inRoom(slug)) setHits((h) => ({ ...h, [slug]: Math.min(3, (h[slug] ?? 0) + 1) }));
    else if (!slug && root.current?.dataset.roam) setTried((t) => (t.walk ? t : { ...t, walk: true }));
  }, []);

  /** Swaps the walk for the light version in place; the link's own address does the same in a new tab. */
  const skip = useCallback((ev: MouseEvent) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    off();
    requestAnimationFrame(() => document.getElementById("intro")?.focus({ preventScroll: true }));
  }, [off]);

  const close = useCallback(() => {
    engine.current?.close();
    setOpen((slug) => {
      if (slug) requestAnimationFrame(() => tags.current.get(slug)?.focus({ preventScroll: true }));
      return null;
    });
  }, []);

  const tap = useCallback((slug: string) => {
    setHits((h) => ({ ...h, [slug]: Math.min(3, (h[slug] ?? 0) + 1) }));
    engine.current?.hit(slug);
  }, []);

  const item = open && inRoom(open) ? room.items.find((i) => `room-${i.id}` === open) : undefined;
  const count = item?.samples.length ?? 0;
  /** From the open site to the one beside it in the same world, round and round. */
  const beside = useCallback((by: number) => {
    const e = engine.current, here = stops.find((s) => s.projects.some((p) => p.slug === open))?.projects;
    if (!e || !here || here.length < 2) return;
    const to = here[(here.findIndex((p) => p.slug === open) + by + here.length) % here.length].slug, p = e.stand(to);
    // The page goes along, so that closing it leaves the visitor in front of what they were looking at.
    if (p !== null) {
      put(p);
      e.jump();
    }
    e.open(to);
  }, [stops, open, put]);
  /** Turns the open device to its next or previous sample. */
  const leaf = useCallback((by: number) => {
    setSample((s) => {
      const n = (s + by + count) % count;
      engine.current?.show(n);
      return n;
    });
  }, [count]);

  // While a project is open the page holds still; Escape steps back.
  useEffect(() => {
    if (!open) return;
    const release = holdPage();
    // The card is all there is until it is closed.
    const header = document.querySelector("header");
    // A card may open under the menu, if the visitor was on the way to it. The button that closes the menu is up there.
    if (!header?.querySelector("[aria-expanded=true]")) header?.setAttribute("inert", "");
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      const page = { ArrowDown: 0.25, ArrowUp: -0.25, PageDown: 0.9, PageUp: -0.9 }[e.key];
      if (page && !(e.target as HTMLElement).closest?.("a, button")) { e.preventDefault(); engine.current?.browse(page); }
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const by = e.key === "ArrowRight" ? 1 : -1;
      if (count > 1) leaf(by);
      else if (!count) beside(by);
    };
    // The page itself holds still, so the wheel scrolls the site on the screen. Over the card it scrolls the card.
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest?.("[role=dialog]")) return;
      engine.current?.browse((e.deltaMode ? e.deltaY * 30 : e.deltaY) / (window.innerHeight * 0.9));
    };
    window.addEventListener("keydown", key);
    window.addEventListener("wheel", wheel, { passive: true });
    return () => {
      release();
      header?.removeAttribute("inert");
      window.removeEventListener("keydown", key);
      window.removeEventListener("wheel", wheel);
    };
  }, [open, close, count, leaf, beside]);
  useEffect(() => {
    if (open) card.current?.focus({ preventScroll: true });
  }, [open]);

  // The button that was pressed goes away with the entrance, or with the flight; the keyboard goes on from the walk itself.
  useEffect(() => {
    if (gate === "open" && flight === "no" && (document.activeElement === document.body || !document.activeElement)) root.current?.focus({ preventScroll: true });
  }, [gate, flight]);

  // Pressed before the page was awake (JourneySection.tsx).
  useEffect(() => { if ("yes" in document.documentElement.dataset) { delete document.documentElement.dataset.yes; yes(); setTimeout(music.begin, 0); } }, [yes]);

  if (phase === "off") return null;

  const current = stops[world];
  const project = open ? stops.flatMap((s) => s.projects).find((p) => p.slug === open) : undefined;
  const neighbours = project ? stops.find((s) => s.projects.includes(project))!.projects : [];
  /**
   * For buttons used while walking. A phone's browser makes no click of a tap that stops a page still gliding, nor of
   * one beside a finger that holds the stick: it had to be tapped twice. The lifted finger itself counts there.
   */
  const button = (act: () => void) => ({
    onPointerUp: (ev: ReactPointerEvent<HTMLButtonElement>) => {
      if (ev.pointerType !== "touch") return;
      const b = ev.currentTarget.getBoundingClientRect(), near = 12;
      if (ev.clientX < b.left - near || ev.clientX > b.right + near || ev.clientY < b.top - near || ev.clientY > b.bottom + near) return;
      lifted.current = ev.timeStamp;
      act();
    },
    // The click that follows most taps has been answered already.
    onClick: (ev: MouseEvent) => { if (ev.timeStamp - lifted.current > 700) act(); },
  });
  const live = phase === "ready" && !outside;
  const fps = live && /[?&]fps\b/.test(window.location.search);

  return (
    <section ref={root} tabIndex={-1} aria-label={copy.region} data-testid="journey" data-phase={phase} data-gate={gate} data-roam={roam || undefined} data-fly={flight === "no" ? undefined : flight} className={css.track} style={{ "--walk-long": TOTAL } as React.CSSProperties}>
      <h1 className="sr-only">{name}</h1>
      <div
        className={css.stage}
        data-reading={open ? "" : undefined}
        onPointerDown={(ev) => {
          const on = ev.target as HTMLElement;
          // The end of a drag can get lost, over the header for instance.
          if (ev.isPrimary) press.current = null;
          if (!live || flight !== "no" || (!roam && !open && world >= ROOM) || press.current || ev.button || on.closest("nav, a, [role=dialog], [role=status], [data-stick], [data-aside]")) return;
          press.current = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, far: 0, label: !!on.closest("button"), axis: "", across: 0 };
        }}
        onPointerMove={(ev) => {
          const p = press.current;
          if (!p || p.id !== ev.pointerId) return;
          if (ev.pointerType === "mouse" && !ev.buttons) { press.current = null; return; }
          const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
          p.far += Math.hypot(dx, dy);
          // A hand is never quite still: a few pixels are still a tap.
          if (p.far < 6) return;
          // One way or the other: the first pixels decide, and it stays at that.
          if (!p.axis) p.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
          // Walking, up and down belongs to the page.
          if (!open && !roam && p.axis === "y") return;
          // From here on it is a drag, also when it began on a label: that must not open.
          if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) ev.currentTarget.setPointerCapture(ev.pointerId);
          // An opened site is scrolled like a page: the finger takes it along. Sideways leads to the next one.
          if (open) {
            if (p.axis === "x") p.across += dx;
            else engine.current?.browse(-dy / (window.innerHeight * (window.innerWidth > window.innerHeight ? 0.6 : 0.27)));
          } else if (roam) engine.current?.drag(dx, dy);
          else {
            engine.current?.sweep(dx);
            if (p.far > 40 && !swept) setSwept(true);
          }
          p.x = ev.clientX;
          p.y = ev.clientY;
          if (roam && !open && p.far > 90 && !tried.turn) setTried((t) => ({ ...t, turn: true }));
        }}
        onPointerUp={(ev) => {
          const p = press.current;
          if (!p || p.id !== ev.pointerId) return;
          press.current = null;
          engine.current?.endDrag();
          if (open && Math.abs(p.across) > 45) { if (count > 1) leaf(p.across < 0 ? 1 : -1); else if (!count) beside(p.across < 0 ? 1 : -1); }
          if (p.far < 6 && !p.label && !open && roam) poke(ev.clientX, ev.clientY);
        }}
        onPointerCancel={() => { press.current = null; engine.current?.endDrag(); }}
      >
        <div
          ref={holder}
          aria-hidden="true"
          onClick={(ev) => { if (!open && !roam) poke(ev.clientX, ev.clientY); }}
        />
        {fps ? <Meter engine={engine} /> : null}

        {/* Only when the picture has to be built again: after a lost graphics context, or back on a small device. */}
        <div className={cn(css.veil, (live || gate !== "open") && css.veilGone)} aria-hidden={live || gate !== "open"}>
          <span className={css.cube} aria-hidden="true">
            <i /><i /><i />
          </span>
          <p className={css.loading} role="status">{live || gate !== "open" ? "" : copy.loading}</p>
        </div>

        <div className={cn(css.hud, live && css.hudOn, open && css.hudDim)} inert={!live}>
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
                aria-label={done ? `${p.title}. ${copy.open}` : `${s.action}: ${3 - n} ${copy.hits}`}
                onClick={() => tap(p.slug)}
              >
                <span className={css.tagBody} key={done ? "open" : `hit${n}`}>
                  {done ? (
                    <b>{copy.open}</b>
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

          {[...room.items.map((i) => ({ ...i, says: i.holds })), ...room.toys.map((i) => ({ ...i, says: i.action }))].map((i) => (
            <button
              key={i.id}
              type="button"
              ref={(b) => { if (b) tags.current.set(`room-${i.id}`, b); else tags.current.delete(`room-${i.id}`); }}
              data-thing={i.id}
              className={css.spot}
              data-show="false"
              tabIndex={-1}
              aria-label={`${i.name}: ${i.says}`}
              onClick={() => engine.current?.hit(`room-${i.id}`)}
            >
              <span className={css.spotName}><b>{i.name}</b><em>{i.says}</em></span>
              <i aria-hidden="true" />
            </button>
          ))}

          {([[-1, copy.left, "‹"], [1, copy.right, "›"]] as const).map(([side, says, sign]) => (
            <button
              key={side}
              type="button"
              ref={(b) => { arrows.current[side] = b; }}
              className={css.aside}
              data-aside={side}
              data-show="false"
              tabIndex={-1}
              aria-label={says}
              {...button(() => { const slug = beyond.current[side]; if (slug) { engine.current?.face(slug); setSwept(true); } })}
            >
              <span aria-hidden="true">{sign}</span>
            </button>
          ))}
          {world < ROOM && walked && !swept && !open ? (
            <ul className={css.guide}><li><span className={css.byMouse}>{copy.sweepMouse}</span><span className={css.byTouch}>{copy.sweepTouch}</span></li></ul>
          ) : null}

          <nav ref={keys} aria-label={copy.worlds} className={css.keys}>
            {stops.map((s, i) => (
              <button key={s.id} type="button" className={css.key} aria-label={s.name} aria-current={i === (waiting ?? world) ? "step" : undefined} aria-busy={waiting === i || undefined} {...button(() => hop(i))}>
                <b aria-hidden="true">{i + 1}</b>
                <span aria-hidden="true">{s.name}</span>
              </button>
            ))}
          </nav>
          <div className={css.place} key={current.id}>
            <p className={css.placeName}>{current.name}</p>
            <p className={css.placeLine} key={String(coda)}>{coda && current.coda ? current.coda : current.line}</p>
          </div>
          {roam && seated && !open ? (
            <button type="button" className={css.rise} onClick={() => engine.current?.rise()}><b>{copy.rise}</b><span>{copy.seated}</span></button>
          ) : null}
          {roam && !seated ? (
            <ul className={css.guide}>
              {([["turn", copy.turnMouse, copy.turnTouch], ["walk", copy.walkMouse, copy.walkTouch], ["open", copy.openThing, copy.openTouch]] as const).map(([k, mouse, touch]) => (
                <li key={k} data-done={tried[k] || undefined}><span className={css.byMouse}>{mouse}</span><span className={css.byTouch}>{touch}</span></li>
              ))}
            </ul>
          ) : null}
          {world === ROOM && !roam && !open && flight === "no" ? (
            <button type="button" className={css.steer} onClick={steer}>
              <b>{copy.steer}</b>
              <span className={css.byMouse}>{copy.steerMouse}</span><span className={css.byTouch}>{copy.steerTouch}</span>
            </button>
          ) : null}
          {roam && !open ? (
            <button ref={board} type="button" className={css.fly} onClick={depart}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" /></svg>
              <span><b>{copy.fly}</b> <em>{copy.flyHint}</em></span>
            </button>
          ) : null}
          {roam && !open ? <Stick box={stick} label={copy.stick} onPush={(x, y) => { engine.current?.stick(x, y); if (x || y) setTried((t) => (t.walk ? t : { ...t, walk: true })); }} /> : null}
          <p className={cn(css.scroll, walked && css.scrollGone)} aria-hidden={walked}>
            <i aria-hidden="true" />
            <span className={css.byMouse}>{copy.scroll}</span><span className={css.byTouch}>{copy.swipe}</span>
          </p>
          <span ref={bar} className={css.bar} aria-hidden="true" />
        </div>

        {/* Before the gate, so that the Tab key goes on into it from the button that ended the intro. */}
        {intro && gate === "shut" ? <Intro copy={{ question: copy.introAsk, skip: copy.introSkip }} onEnd={introduced} /> : null}
        {gate === "open" ? null : (
          <Gate
            state={gate}
            copy={{ title: copy.ready, hint: copy.yesHint, yes: copy.yes, wait: copy.wait, granted: copy.granted, calm: copy.calm, soundOn: copy.soundOn, soundOff: copy.soundOff }}
            worlds={stops.map((s) => s.name)}
            found={`${stops.reduce((n, s) => n + s.projects.length, 0)} projects · ${room.items.length} things to open`}
            gpu={renderer}
            tier={tier}
            wait={intro}
            onYes={yes}
          />
        )}

        {/* Outside the overlay, so it can be used while the worlds are still loading. */}
        {flight === "gate" || flight === "up" ? <button type="button" className={css.skip} onClick={() => engine.current?.hurry()}>{copy.skipFlight}</button> : null}
        {flight === "there" ? (
          <div ref={letter} role="region" aria-labelledby="journey-letter" tabIndex={-1} className={css.letter}>
            <h2 id="journey-letter">{copy.openTo}</h2>
            <p>{copy.openLine}</p>
            <div className={css.ticket}>
              <div>
                <small>{copy.email}</small>
                <strong>{contact.email}</strong>
                <div className={css.ways}>
                  <a href={`mailto:${contact.email}`}>{copy.write}</a>
                  {contact.links.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>)}
                </div>
              </div>
              <dl aria-hidden="true">
                <div><dt>{copy.toLabel}</dt><dd>{copy.to}</dd></div>
                <div><dt>{copy.seatLabel}</dt><dd>1A</dd></div>
              </dl>
            </div>
            <div className={css.back}>
              <button type="button" onClick={() => hop(ROOM)} aria-busy={waiting === ROOM || undefined}>{waiting === ROOM ? copy.loading : copy.land}</button>
              <button type="button" onClick={() => hop(0)} aria-busy={waiting === 0 || undefined}>{waiting === 0 ? copy.loading : copy.again}</button>
            </div>
          </div>
        ) : null}

        {slow === "yes" && live && !open && flight === "no" ? (
          <div role="status" className={css.heavy}>
            <p>{copy.heavy}</p>
            <div className={css.actions}>
              <a href="?3d=0" className={css.solid} onClick={skip}>{copy.skip}</a>
              <button type="button" className={css.line} onClick={() => { told = true; setSlow("ignored"); }}>{copy.close}</button>
            </div>
          </div>
        ) : null}

        {project ? (
          <div ref={card} role="dialog" aria-modal="true" aria-label={project.title} tabIndex={-1} className={cn(css.card, css.sheet)}>
            {/* Only the text scrolls when it is long; the ways on and out are always in view, and always in the same place. */}
            <Faces shown={neighbours.findIndex((p) => p.slug === project.slug)}>
              {neighbours.map((p) => (
                <Fragment key={p.slug}>
                  <div className={css.held}>
                    <p className={css.role}>{p.role}</p>
                    <h2>{p.title}</h2>
                    <p className={css.summary}>{p.summary}</p>
                    {p.soon ? <p className={css.soon}>{copy.soon}</p> : null}
                  </div>
                  <p className={css.read}><span className={css.byMouse}>{copy.asideMouse}</span><span className={css.byTouch}>{copy.asideTouch}</span></p>
                  <div className={css.actions}>
                    {p.caseHref ? <Link prefetch={false} href={p.caseHref} className={css.solid}>{copy.caseStudy}</Link> : null}
                    {p.liveHref ? (
                      <a href={p.liveHref} target="_blank" rel="noopener noreferrer" className={p.caseHref ? css.line : css.solid}>{copy.live}</a>
                    ) : null}
                  </div>
                </Fragment>
              ))}
            </Faces>
            <div className={css.pager}>
              <button type="button" className={css.turn} aria-label={copy.prev} onClick={() => beside(-1)}>←</button>
              <Count at={neighbours.findIndex((p) => p.slug === project.slug) + 1} of={neighbours.length} />
              <button type="button" className={css.turn} aria-label={copy.next} onClick={() => beside(1)}>→</button>
              <button type="button" className={css.line} onClick={close}>{copy.close}</button>
            </div>
          </div>
        ) : null}

        {item ? (
          <div ref={card} role="dialog" aria-modal="true" aria-label={item.samples[Math.min(sample, count - 1)].title} tabIndex={-1} className={cn(css.card, css.sheet)}>
            <Faces shown={Math.min(sample, count - 1)}>
              {item.samples.map((x, i) => (
                <Held key={i} item={item} sample={x} soon={copy.soon}>
                  {x.show.fit === "page" ? <p className={css.read}><span className={css.byMouse}>{copy.readMouse}</span><span className={css.byTouch}>{copy.readTouch}</span></p> : null}
                </Held>
              ))}
            </Faces>
            <div className={css.pager}>
              {count > 1 ? (
                <>
                  <button type="button" className={css.turn} aria-label={copy.prev} onClick={() => leaf(-1)}>←</button>
                  <Count at={sample + 1} of={count} />
                  <button type="button" className={css.turn} aria-label={copy.next} onClick={() => leaf(1)}>→</button>
                </>
              ) : null}
              <button type="button" className={css.line} aria-label={copy.back} onClick={close}><span className={css.long}>{copy.back}</span><span className={css.short}>{copy.backShort}</span></button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** For thumbs: held and pushed, it walks; the other hand is free to look around. Shown on touch screens only (stylesheet). */
function Stick({ box, label, onPush }: { box: React.RefObject<HTMLDivElement | null>; label: string; onPush: (x: number, y: number) => void }) {
  const knob = useRef<HTMLElement>(null), id = useRef(-1), push = useRef(onPush);
  useEffect(() => { push.current = onPush; });
  // It may vanish under the thumb, when something opens.
  useEffect(() => () => push.current(0, 0), []);
  const move = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const b = ev.currentTarget.getBoundingClientRect(), r = b.width / 2;
    let x = (ev.clientX - b.left - r) / (r * 0.62), y = (ev.clientY - b.top - r) / (r * 0.62);
    const h = Math.max(1, Math.hypot(x, y));
    x /= h;
    y /= h;
    if (knob.current) knob.current.style.transform = `translate(${(x * r * 0.62).toFixed(1)}px, ${(y * r * 0.62).toFixed(1)}px)`;
    push.current(x, -y);
  };
  const stop = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (ev.pointerId !== id.current) return;
    id.current = -1;
    if (knob.current) knob.current.style.transform = "";
    push.current(0, 0);
  };
  return (
    <div
      ref={box}
      className={css.stick}
      data-stick
      role="img"
      aria-label={label}
      onPointerDown={(ev) => { if (id.current >= 0) return; id.current = ev.pointerId; ev.currentTarget.setPointerCapture(ev.pointerId); move(ev); }}
      onPointerMove={(ev) => { if (ev.pointerId === id.current) move(ev); }}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      <i ref={knob} />
    </div>
  );
}

/** One sample from a thing in the workshop: what it is, the facts, where it leads. Only the text scrolls when it is long; the ways on are always in view. */
/** "7 / 13", always as wide as its last page needs: the arrow behind it stays where it is. */
function Count({ at, of }: { at: number; of: number }) {
  return <span className={css.count}><i aria-hidden="true">{of} / {of}</i><span aria-live="polite">{at} / {of}</span></span>;
}

/**
 * Everything that can be leafed through in one card, one behind the other in the same place and only one of them seen: so
 * the card is as tall as the tallest of them all along, and what one presses next stays under the pointer.
 */
function Faces({ shown, children }: { shown: number; children: React.ReactNode }) {
  return (
    <div className={css.faces}>
      {Children.map(children, (face, i) => <div className={css.face} data-on={i === shown || undefined} aria-hidden={i !== shown || undefined} inert={i !== shown || undefined}>{face}</div>)}
    </div>
  );
}

function Held({ item, sample, soon, children }: { item: RoomData["items"][number]; sample: RoomData["items"][number]["samples"][number]; soon: string; children: React.ReactNode }) {
  const link = (l: RoomLink, i: number) => {
    const look = i ? css.line : css.solid;
    if (l.kind === "case") return <Link key={l.href} prefetch={false} href={l.href} className={look}>{l.label}</Link>;
    if (l.kind === "file") return <a key={l.href} href={l.href} download className={look}>{l.label}</a>;
    return <a key={l.href} href={l.href} {...(l.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noopener noreferrer" })} className={look}>{l.label}</a>;
  };
  return (
    <>
      <div className={css.held}>
        <p className={css.role}>{item.name}{sample.role ? ` · ${sample.role}` : ""}</p>
        <h2>{sample.title}</h2>
        {sample.text?.map((p) => <p key={p} className={css.summary}>{p}</p>)}
        {sample.facts ? (
          <dl className={css.facts}>
            {sample.facts.map((f) => <div key={f.title + f.when}><dt>{f.title}</dt><dd>{f.text}</dd>{f.when ? <dd>{f.when}</dd> : null}</div>)}
          </dl>
        ) : null}
        {sample.soon ? <p className={css.soon}>{soon}</p> : null}
      </div>
      {children}
      {sample.links?.length ? <div className={css.actions}>{sample.links.map(link)}</div> : null}
    </>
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
