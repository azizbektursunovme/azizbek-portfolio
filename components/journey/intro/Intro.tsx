"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { asset } from "@/lib/asset";
import { MARK } from "@/lib/mark";
import css from "./intro.module.css";

/** The sites it catches, in the order they come. */
const CAUGHT = ["workers", "zandn", "8iz"].map((s) => `/journey/intro/${s}.webp`);

/**
 * Before the entrance: the pointer of the logo turns out to have legs (spider.ts). The server already sends it standing
 * there with its question. Any click, key or turn of the wheel ends it, and so does whatever this browser cannot do.
 */
export default function Intro({ copy, onEnd }: { copy: { question: string; skip: string }; onEnd: () => void }) {
  const root = useRef<HTMLDivElement>(null), holder = useRef<HTMLDivElement>(null), worker = useRef<Worker | null>(null);
  const [state, setState] = useState<"still" | "on" | "leaving">("still");

  useEffect(() => {
    if (document.documentElement.hasAttribute("data-skip") || !window.Worker || !window.OffscreenCanvas || !HTMLCanvasElement.prototype.transferControlToOffscreen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onEnd();
    // Made here: a canvas can be handed over only once.
    const canvas = document.createElement("canvas");
    let watch = 0;
    const begin = () => {
      const { clientWidth, clientHeight } = root.current!, off = canvas.transferControlToOffscreen();
      holder.current!.append(canvas);
      const w = (worker.current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }));
      w.onmessage = ({ data }) => { clearTimeout(watch); setState((s) => (data === "leaving" || s === "leaving" ? "leaving" : "on")); };
      w.onerror = onEnd;
      w.postMessage({ canvas: off, w: clientWidth, h: clientHeight, dpr: Math.min(2, devicePixelRatio || 1), pictures: CAUGHT.map((p) => new URL(asset(p), location.href).href) }, [off]);
      // Nothing drawn after this long: do without.
      watch = window.setTimeout(onEnd, 5000);
    };
    // A moment later: where the light version takes over, this is gone again by then (Journey.tsx).
    const soon = setTimeout(() => { try { begin(); } catch { onEnd(); } });
    return () => { clearTimeout(soon); clearTimeout(watch); worker.current?.terminate(); worker.current = null; canvas.remove(); };
  }, [onEnd]);

  const leave = useCallback(() => { worker.current?.postMessage("leave"); setState("leaving"); }, []);
  useEffect(() => {
    if (state !== "leaving") return;
    const id = setTimeout(onEnd, 1150);
    return () => clearTimeout(id);
  }, [state, onEnd]);
  useEffect(() => {
    const box = root.current!;
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || /^(Shift|Tab|Control|Alt|Meta)/.test(e.key)) return; e.preventDefault(); leave(); };
    const turn = (e: Event) => { e.preventDefault(); leave(); };
    window.addEventListener("keydown", key);
    window.addEventListener("resize", leave);
    box.addEventListener("wheel", turn, { passive: false });
    box.addEventListener("touchmove", turn, { passive: false });
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("resize", leave); box.removeEventListener("wheel", turn); box.removeEventListener("touchmove", turn); };
  }, [leave]);

  return (
    <div ref={root} className={css.intro} data-testid="intro" data-intro={state} onClick={leave}>
      <div className={css.stage}>
        <svg className={css.pointer} viewBox={`0 0 ${MARK.width} ${MARK.height}`} aria-hidden="true">
          <path d={MARK.whole} fill="#0d0c0b" stroke="#0d0c0b" strokeWidth="26" strokeLinejoin="round" />
          <path d={MARK.a} fill="#ececea" /><path d={MARK.t} fill="#e5322d" />
        </svg>
        <p className={css.question}>{copy.question}</p>
      </div>
      <div ref={holder} className={css.canvas} aria-hidden="true" />
      <button type="button" className={css.skip} onClick={(e) => { e.stopPropagation(); leave(); }}>{copy.skip}</button>
    </div>
  );
}
