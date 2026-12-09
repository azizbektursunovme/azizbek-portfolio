"use client";

import { useEffect, useRef, useState } from "react";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

interface PawStep {
  /** Horizontal offset as percentage inside the page container (0..100). */
  xPct: number;
  /** Compact mobile horizontal offset percentage (keeps prints tucked near edge). */
  mobileXPct: number;
  /** Vertical offset relative to the section boundary hairline (px). */
  y: number;
  /** Mobile vertical offset (px). */
  mobileY: number;
  /** Rotation in degrees (pointing along the cat's travel direction). */
  rot: number;
  /** Scroll progress threshold [0..1] when this foot touches down. */
  at: number;
  /** Slightly dusted with copper pigment from the rolled dot on entry/finale trails. */
  copperHint?: boolean;
}

export type PawTrailVariant = "entry" | "left" | "right" | "finale";

const TRAILS: Record<PawTrailVariant, PawStep[]> = {
  // Between Hero and Selected Work: cat steps cleanly into #work's top whitespace margin (never touching Hero marks).
  entry: [
    { xPct: 90, mobileXPct: 86, y: 14, mobileY: 12, rot: 162, at: 0.14, copperHint: true },
    { xPct: 85.5, mobileXPct: 77, y: 46, mobileY: 38, rot: 176, at: 0.44, copperHint: true },
    { xPct: 89, mobileXPct: 84, y: 78, mobileY: 64, rot: 158, at: 0.74 },
  ],
  // Between Selected Work and Websites: quiet diagonal prints on the left gutter.
  left: [
    { xPct: 11, mobileXPct: 14, y: -32, mobileY: -22, rot: 194, at: 0.18 },
    { xPct: 15, mobileXPct: 22, y: 6, mobileY: 6, rot: 172, at: 0.5 },
    { xPct: 11.5, mobileXPct: 15, y: 44, mobileY: 34, rot: 188, at: 0.8 },
  ],
  // Between Branding and Ads & Content: two subtle prints along the right margin.
  right: [
    { xPct: 87, mobileXPct: 84, y: -22, mobileY: -16, rot: 168, at: 0.25 },
    { xPct: 83, mobileXPct: 76, y: 20, mobileY: 16, rot: 184, at: 0.65 },
  ],
  // Between About and Contact: cat approaches the bottom-right footer ledge.
  finale: [
    { xPct: 78, mobileXPct: 72, y: -30, mobileY: -20, rot: 148, at: 0.16 },
    { xPct: 83, mobileXPct: 80, y: 8, mobileY: 6, rot: 164, at: 0.48, copperHint: true },
    { xPct: 86.5, mobileXPct: 86, y: 46, mobileY: 34, rot: 154, at: 0.78, copperHint: true },
  ],
};

/**
 * Engraved feline paw print SVG: trilobed metacarpal pad + four asymmetrical
 * oval toe pads, rendered cleanly in the page ink colour with subtle hatching.
 */
function PawSvg({ copperHint }: { copperHint?: boolean }) {
  return (
    <svg
      viewBox="0 0 40 44"
      fill="none"
      aria-hidden="true"
      className="h-full w-full overflow-visible"
    >
      {/* Four asymmetrical feline toe pads */}
      <ellipse cx="9.2" cy="17.8" rx="3.4" ry="4.9" transform="rotate(-22 9.2 17.8)" fill="currentColor" />
      <ellipse cx="16.4" cy="10.4" rx="3.5" ry="5.3" transform="rotate(-7 16.4 10.4)" fill="currentColor" />
      <ellipse cx="24.4" cy="10.6" rx="3.5" ry="5.3" transform="rotate(8 24.4 10.6)" fill="currentColor" />
      <ellipse cx="31.2" cy="18.2" rx="3.3" ry="4.8" transform="rotate(24 31.2 18.2)" fill="currentColor" />
      {/* Trilobed feline main metacarpal pad */}
      <path
        d="M20 19.6c-4.4 0-8.8 3.6-9.4 8.2-.4 3.1 1.5 5.6 4.4 5.7 1.7.1 3.2-.8 5-.8s3.3.9 5 .8c2.9-.1 4.8-2.6 4.4-5.7-.6-4.6-5-8.2-9.4-8.2Z"
        fill="currentColor"
      />
      {/* Delicate scratchboard ivory inner etch lines */}
      <path
        d="M15.4 26.8c1.4-1.2 3-1.8 4.6-1.8 1.6 0 3.2.6 4.6 1.8"
        stroke="var(--color-paper)"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.45"
      />
      {copperHint ? (
        <circle cx="20" cy="27.2" r="2.1" fill="var(--color-accent)" opacity="0.45" />
      ) : null}
    </svg>
  );
}

/**
 * Scroll-driven feline paw prints placed strictly in the quiet padding band
 * between home sections. Each print stamps down sequentially as the visitor
 * scrolls past, reverses on scroll up, and stays calmly static under reduced motion.
 */
export default function PawTrail({ variant }: { variant: PawTrailVariant }) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqCompact = window.matchMedia("(max-width: 767px)");
    const syncMedia = () => {
      setReduced(mqMotion.matches);
      setCompact(mqCompact.matches);
    };
    syncMedia();
    mqMotion.addEventListener("change", syncMedia);
    mqCompact.addEventListener("change", syncMedia);

    let raf = 0;
    const measure = () => {
      raf = 0;
      if (mqMotion.matches) {
        setProgress(1);
        return;
      }
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Starts stamping as the boundary enters the lower-middle viewport, completes smoothly as it rises.
      const next = clamp((vh * 0.84 - rect.top) / (vh * 0.42), 0, 1);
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
      mqMotion.removeEventListener("change", syncMedia);
      mqCompact.removeEventListener("change", syncMedia);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const steps = TRAILS[variant];

  return (
    <div
      ref={anchorRef}
      data-testid={`paw-trail-${variant}`}
      aria-hidden="true"
      className="pointer-events-none relative z-10 h-0 w-full select-none overflow-x-clip"
    >
      <div className="relative mx-auto h-0 w-full max-w-page px-4 sm:px-6 lg:px-10">
        {steps.map((step, i) => {
          const stepProg = reduced ? 1 : smooth((progress - step.at) / 0.16);
          // Crisp "paw touches ground" settle: pops slightly larger then presses cleanly to 1.0.
          const pressScale = reduced
            ? 1
            : 0.72 + stepProg * 0.28 + Math.sin(stepProg * Math.PI) * 0.12;
          const opacity = stepProg * 0.34;
          const leftPct = compact ? step.mobileXPct : step.xPct;
          const topPx = compact ? step.mobileY : step.y;

          return (
            <span
              key={i}
              data-testid="paw-print"
              data-visible={stepProg > 0.5 ? "true" : "false"}
              className="absolute block h-6 w-6 text-ink sm:h-7 sm:w-7 md:h-8 md:w-8"
              style={{
                left: `${leftPct}%`,
                top: `${topPx}px`,
                opacity,
                transform: `translate(-50%, -50%) rotate(${step.rot}deg) scale(${pressScale})`,
                willChange: "transform, opacity",
              }}
            >
              <PawSvg copperHint={step.copperHint} />
            </span>
          );
        })}
      </div>
    </div>
  );
}
