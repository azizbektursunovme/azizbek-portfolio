"use client";

import { useEffect, useRef, useState } from "react";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/**
 * Fleeting comic-ink Panther tail rising briefly over the Websites -> Branding
 * hairline on scroll, whipping in a sharp S-curve, and snapping back out of view.
 */
export default function PantherTailPeek() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mqMotion.matches);
    sync();
    mqMotion.addEventListener("change", sync);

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
      mqMotion.removeEventListener("change", sync);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const rise = smooth((progress - 0.12) / 0.28);
  const hide = smooth((progress - 0.58) / 0.3);
  const visibility = reduced ? 0.62 : rise * (1 - hide);

  const translateY = reduced ? 34 : 104 - visibility * 96;
  const swishDeg = reduced ? 0 : Math.sin(progress * Math.PI * 2.4) * 13;

  return (
    <div
      ref={anchorRef}
      data-testid="panther-tail-peek"
      data-visible={visibility > 0.25 ? "true" : "false"}
      aria-hidden="true"
      className="pointer-events-none relative z-10 h-0 w-full select-none overflow-x-clip"
    >
      <div className="relative mx-auto h-0 w-full max-w-page px-4 sm:px-6 lg:px-10">
        <div className="absolute bottom-0 right-5 h-[96px] w-[58px] overflow-hidden sm:right-10 sm:h-[124px] sm:w-[70px] lg:right-16 lg:h-[144px] lg:w-[82px]">
          <div
            className="h-full w-full origin-[54%_96%]"
            style={{
              opacity: reduced ? 0.95 : clamp(visibility * 1.6, 0, 1),
              transform: `translate3d(0, ${translateY}%, 0) rotate(${swishDeg}deg)`,
              willChange: "transform, opacity",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mascot/panther/tail-dark.webp"
              alt=""
              width={260}
              height={597}
              loading="eager"
              decoding="async"
              className="hidden h-auto w-full dark:block"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mascot/panther/tail-light.webp"
              alt=""
              width={260}
              height={597}
              loading="eager"
              decoding="async"
              className="block h-auto w-full dark:hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
