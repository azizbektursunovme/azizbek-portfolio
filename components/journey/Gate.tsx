"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { Tier } from "./quality";
import { sound } from "./sound";
import css from "./gate.module.css";

/*
 * The way in: a terminal that asks one question. Everything it prints is true:
 * the visitor's own graphics card and screen, and the worlds as they are
 * really being built behind it. While that keeps the main thread busy, only
 * `transform` and `opacity` move here, which the browser animates on its own.
 */
export type GateState = "shut" | "asked" | "opening" | "open";
export interface GateCopy { title: string; hint: string; yes: string; wait: string; granted: string; calm: string; soundOn: string; soundOff: string }

/** Rows of the build log, from the marks the engine leaves (engine.ts, `journey:…`). */
type Step = "queued" | "building" | "ready";

/** The part of a driver's name that people would recognise. */
export function card(renderer: string | null): string {
  if (!renderer) return "unknown";
  const angle = /^ANGLE \([^,]*, (.+?)(?: \(0x[\da-f]+\))?(?: Direct3D.*| OpenGL.*|, .*)?\)$/i.exec(renderer);
  const name = (angle?.[1] ?? renderer).replace(/^ANGLE (Metal Renderer: )?/i, "").replace(/\((?:R|TM|C)\)/gi, "").replace(/\s+/g, " ").trim();
  return name.length > 34 ? `${name.slice(0, 33).trimEnd()}…` : name;
}

/** Falling columns. Written out once, so the server and the browser agree on them. */
const RAIN = Array.from({ length: 16 }, (_, i) => {
  let s = "", n = i * 7919 + 101;
  for (let k = 0; k < 46; k++) { n = (n * 1103515245 + 12345) % 2147483648; s += "01<>/{}[]=+*#$%&;:azizbek"[n % 25]; }
  return s;
});

/** Nothing scrolls behind the closed gate. */
function hold(el: HTMLDivElement | null) {
  if (!el) return;
  const stop = (e: Event) => e.preventDefault();
  el.addEventListener("wheel", stop, { passive: false });
  el.addEventListener("touchmove", stop, { passive: false });
  return () => { el.removeEventListener("wheel", stop); el.removeEventListener("touchmove", stop); };
}

export default function Gate({ state, copy, worlds, found, gpu, tier, wait, onYes }: { state: GateState; copy: GateCopy; worlds: string[]; found: string; gpu: () => string | null; tier: Tier | null; wait: boolean; onYes: () => void }) {
  const [screen, setScreen] = useState<{ gpu: string; size: string } | null>(null);
  /** Only from here on: a visitor quicker than the scripts can still answer (JourneySection.tsx). */
  const [up, setUp] = useState(false);
  useEffect(() => setUp(true), []);
  const [steps, setSteps] = useState<Step[]>(() => worlds.map(() => "queued"));

  useEffect(() => {
    setScreen({ gpu: card(gpu()), size: `${window.innerWidth} × ${window.innerHeight}` });
    if (!("PerformanceObserver" in window)) return;
    const seen = new PerformanceObserver((list) => {
      for (const { name } of list.getEntries()) {
        const m = /^journey:(raise|warm):(\d)$/.exec(name);
        if (m) setSteps((all) => all.map((s, i) => (i === Number(m[2]) ? (m[1] === "warm" ? "ready" : "building") : s)));
      }
    });
    seen.observe({ type: "mark", buffered: true });
    return () => seen.disconnect();
  }, [gpu]);

  // Y answers as well, as it would in a terminal.
  useEffect(() => {
    if (wait || (state !== "shut" && state !== "asked")) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (state === "shut" && (e.code === "KeyY" || (e.key === "Enter" && e.target === document.body))) { e.preventDefault(); onYes(); }
      // The page behind stays where it is.
      else if (/^(Space|PageDown|PageUp|End|Home|Arrow(Up|Down))$/.test(e.code) && e.target === document.body) e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [state, wait, onYes]);

  const rows: [string, string, Step?][] = [
    ["gpu", screen?.gpu ?? "…"],
    ["screen", screen ? `${screen.size}${tier ? ` · ${tier} detail` : ""}` : "…"],
    ["found", found],
    ...worlds.map((w, i): [string, string, Step] => [`world ${i + 1}`, w, steps[i]]),
  ];

  const loud = useSyncExternalStore(sound.subscribe, sound.get, sound.server);

  return (
    <div ref={hold} className={css.gate} data-state={state} data-wait={wait || undefined} inert={wait && up} data-testid="gate">
      <i className={cn(css.half, css.top)} aria-hidden="true" />
      <i className={cn(css.half, css.bottom)} aria-hidden="true" />
      <i className={css.seam} aria-hidden="true" />
      <div className={css.inside}>
        <button type="button" className={css.sound} aria-label={loud ? copy.soundOff : copy.soundOn} onClick={() => sound.set(!loud)}>
          <span aria-hidden="true">sound</span> <b aria-hidden="true">{loud ? "on" : "off"}</b>
        </button>
        <div className={css.rain} aria-hidden="true">
          {RAIN.map((s, i) => <span key={i} style={{ "--i": i, "--long": `${11 + ((i * 7) % 9)}s`, "--since": `${(-1.4 * ((i * 5) % 13)).toFixed(1)}s` } as React.CSSProperties}>{s}</span>)}
        </div>
        <div className={css.body}>
          <p className={css.line} style={{ "--n": 0, "--w": 32 } as React.CSSProperties}><b>guest@azizbektursunov.uz</b>:~$ ./walk</p>
          <dl className={css.log}>
            {rows.map(([k, v, s], i) => (
              <div key={k} className={css.row} style={{ "--n": i + 1 } as React.CSSProperties} data-step={s}>
                <dt>{k}</dt>
                <dd>{v}{s ? <em>{s}</em> : null}</dd>
              </div>
            ))}
          </dl>
          <h2 className={css.title}><span data-text={copy.title}>{copy.title}<i className={css.caret} aria-hidden="true" /></span></h2>
          <p className={css.calm}>{copy.calm}</p>
          <div className={css.answer}>
            <button type="button" data-yes className={css.yes} onClick={onYes} aria-disabled={state !== "shut"}>
              <kbd aria-hidden="true">Y</kbd>
              <span>{state === "shut" ? copy.yes : state === "asked" ? copy.wait : copy.granted}</span>
            </button>
            <p className={css.hint} role="status">{state === "shut" ? copy.hint : ""}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
