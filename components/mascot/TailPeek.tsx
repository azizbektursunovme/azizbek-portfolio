"use client";

import { useEffect, useRef, useState } from "react";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/**
 * Act 2 fleeting moment at the `#websites` -> `#branding` section boundary:
 * the black cat's scratchboard-engraved tail rises briefly above the section
 * hairline as the visitor scrolls past, flicks in a gentle S-curve, and slips
 * cleanly back out of sight behind the border. Reverses smoothly on scroll up,
 * and shows a calm static tail tip when reduced motion is preferred.
 */
export default function TailPeek() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReduced(mqMotion.matches);
    syncMotion();
    mqMotion.addEventListener("change", syncMotion);

    let raf = 0;
    const measure = () => {
      raf = 0;
      if (mqMotion.matches) {
        setProgress(0.5);
        return;
      }
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Travels 0 -> 1 as the boundary glides from 92% down the viewport up to 14%.
      const next = clamp((vh * 0.92 - rect.top) / (vh * 0.78), 0, 1);
      setProgress((prev) => (Math.abs(prev - next) > 0.004 ? next : prev));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      mqMotion.removeEventListener("change", syncMotion);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Rise into view (0.12 -> 0.42), linger briefly with a gentle flick, then slip back down (0.58 -> 0.90).
  const rise = smooth((progress - 0.12) / 0.3);
  const hide = smooth((progress - 0.58) / 0.32);
  const visibility = reduced ? 0.62 : rise * (1 - hide);

  const translateY = reduced ? 36 : 104 - visibility * 96;
  const swishDeg = reduced ? 0 : Math.sin(progress * Math.PI * 2.2) * 11;

  return (
    <div
      ref={anchorRef}
      data-testid="tail-peek"
      data-visible={visibility > 0.25 ? "true" : "false"}
      aria-hidden="true"
      className="pointer-events-none relative z-10 h-0 w-full select-none overflow-x-clip"
    >
      <div className="relative mx-auto h-0 w-full max-w-page px-4 sm:px-6 lg:px-10">
        {/* Clipped strictly along its bottom edge so the tail emerges from & vanishes behind the section hairline */}
        <div className="absolute bottom-0 right-5 h-[92px] w-[54px] overflow-hidden sm:right-10 sm:h-[118px] sm:w-[66px] lg:right-16 lg:h-[138px] lg:w-[76px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/mascot/tail.webp"
            alt=""
            width={260}
            height={665}
            loading="eager"
            decoding="async"
            className="block h-auto w-full origin-[54%_96%]"
            style={{
              opacity: reduced ? 0.9 : clamp(visibility * 1.6, 0, 1),
              transform: `translate3d(0, ${translateY}%, 0) rotate(${swishDeg}deg)`,
              willChange: "transform, opacity",
            }}
          />
        </div>
      </div>
    </div>
  );
}
