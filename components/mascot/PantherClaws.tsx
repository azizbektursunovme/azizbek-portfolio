"use client";

import { useEffect, useRef, useState } from "react";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

interface ClawMark {
  xPct: number;
  mobileXPct: number;
  y: number;
  mobileY: number;
  rot: number;
  at: number;
  kind: "slash" | "paw";
  crimson?: boolean;
}

export type ClawTrailVariant = "entry" | "left" | "right" | "finale";

const TRAILS: Record<ClawTrailVariant, ClawMark[]> = {
  // Below Hero -> Selected work hairline: fresh claw slash + bold panther tracks.
  entry: [
    { xPct: 90, mobileXPct: 86, y: 18, mobileY: 14, rot: -18, at: 0.14, kind: "slash", crimson: true },
    { xPct: 84, mobileXPct: 75, y: 48, mobileY: 40, rot: 168, at: 0.45, kind: "paw", crimson: true },
    { xPct: 88, mobileXPct: 84, y: 78, mobileY: 64, rot: 154, at: 0.74, kind: "paw" },
  ],
  // Between Selected work and Websites: left-margin panther tracks.
  left: [
    { xPct: 10, mobileXPct: 14, y: -24, mobileY: -18, rot: 192, at: 0.18, kind: "paw" },
    { xPct: 14.5, mobileXPct: 22, y: 12, mobileY: 10, rot: 174, at: 0.5, kind: "paw" },
    { xPct: 11, mobileXPct: 15, y: 46, mobileY: 36, rot: 188, at: 0.8, kind: "paw" },
  ],
  // Between Branding and Ads: razor triple claw slash on the right gutter.
  right: [
    { xPct: 88, mobileXPct: 84, y: -14, mobileY: -12, rot: -26, at: 0.25, kind: "slash", crimson: true },
    { xPct: 83, mobileXPct: 75, y: 24, mobileY: 18, rot: 176, at: 0.65, kind: "paw" },
  ],
  // Between About and Contact: final tracks leading down to the Footer Panther.
  finale: [
    { xPct: 78, mobileXPct: 72, y: -26, mobileY: -18, rot: 148, at: 0.16, kind: "paw" },
    { xPct: 83, mobileXPct: 80, y: 12, mobileY: 8, rot: 164, at: 0.48, kind: "paw", crimson: true },
    { xPct: 87, mobileXPct: 86, y: 46, mobileY: 34, rot: -16, at: 0.78, kind: "slash", crimson: true },
  ],
};

/** Hand-inked raw comic triple claw slash with optional crimson flecks. */
function ClawSlashSvg({ crimson }: { crimson?: boolean }) {
  return (
    <svg viewBox="0 0 64 56" fill="none" aria-hidden="true" className="h-full w-full overflow-visible">
      <path
        d="M8 10C22 18 35 28 50 44C40 31 27 19 11 7L8 10Z"
        fill="currentColor"
      />
      <path
        d="M17 4C32 14 46 26 60 44C49 28 36 14 21 2L17 4Z"
        fill="currentColor"
      />
      <path
        d="M4 22C16 29 28 38 41 52C31 40 20 30 7 19L4 22Z"
        fill="currentColor"
      />
      {crimson ? (
        <g fill="#dc2626" className="dark:fill-[#e5352b]">
          <circle cx="54" cy="46" r="2.2" />
          <circle cx="47" cy="51" r="1.4" />
          <circle cx="38" cy="21" r="1.7" />
        </g>
      ) : null}
    </svg>
  );
}

/** Bold comic-ink big-cat paw print with sharp claw tips. */
function PantherPawSvg({ crimson }: { crimson?: boolean }) {
  return (
    <svg viewBox="0 0 46 48" fill="none" aria-hidden="true" className="h-full w-full overflow-visible">
      {/* Four muscular toe pads + crisp comic claw tips */}
      <ellipse cx="9.5" cy="21" rx="3.8" ry="5.4" transform="rotate(-24 9.5 21)" stroke="currentColor" strokeWidth="2.1" fill="var(--color-paper)" />
      <path d="M7.5 14.5L5.2 9.5L9.4 13.5Z" fill="currentColor" />
      <ellipse cx="18" cy="13" rx="4" ry="5.8" transform="rotate(-7 18 13)" stroke="currentColor" strokeWidth="2.1" fill="var(--color-paper)" />
      <path d="M17.2 6.2L16.8 1.2L19.4 6.1Z" fill="currentColor" />
      <ellipse cx="27.5" cy="13.2" rx="4" ry="5.8" transform="rotate(8 27.5 13.2)" stroke="currentColor" strokeWidth="2.1" fill="var(--color-paper)" />
      <path d="M28.2 6.4L29.6 1.5L26.2 6.3Z" fill="currentColor" />
      <ellipse cx="36" cy="21.5" rx="3.8" ry="5.3" transform="rotate(24 36 21.5)" stroke="currentColor" strokeWidth="2.1" fill="var(--color-paper)" />
      <path d="M38 15L40.8 10.2L36.4 14.2Z" fill="currentColor" />
      {/* Trilobed panther metacarpal pad */}
      <path
        d="M23 23.5c-5.2 0-10.2 4.1-10.8 9.2-.4 3.4 1.8 6.3 5.2 6.4 1.9.1 3.6-.9 5.6-.9s3.7 1 5.6.9c3.4-.1 5.6-3 5.2-6.4-.6-5.1-5.6-9.2-10.8-9.2Z"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="var(--color-paper)"
      />
      {crimson ? <circle cx="23" cy="31.5" r="2.2" fill="#dc2626" className="dark:fill-[#e5352b]" opacity="0.85" /> : null}
    </svg>
  );
}

/**
 * Scroll-synced comic-ink claw slashes & panther tracks in the quiet margins
 * between sections. Appears step-by-step on scroll, reverses cleanly on scroll up,
 * and stays static under reduced motion.
 */
export default function PantherClaws({ variant }: { variant: ClawTrailVariant }) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqCompact = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setReduced(mqMotion.matches);
      setCompact(mqCompact.matches);
    };
    sync();
    mqMotion.addEventListener("change", sync);
    mqCompact.addEventListener("change", sync);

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
      const next = clamp((vh * 0.85 - rect.top) / (vh * 0.42), 0, 1);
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
      mqCompact.removeEventListener("change", sync);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const marks = TRAILS[variant];

  return (
    <div
      ref={anchorRef}
      data-testid={`claw-trail-${variant}`}
      aria-hidden="true"
      className="pointer-events-none relative z-10 h-0 w-full select-none overflow-x-clip"
    >
      <div className="relative mx-auto h-0 w-full max-w-page px-4 sm:px-6 lg:px-10">
        {marks.map((m, i) => {
          const stepProg = reduced ? 1 : smooth((progress - m.at) / 0.16);
          const pressScale = reduced
            ? 1
            : 0.72 + stepProg * 0.28 + Math.sin(stepProg * Math.PI) * 0.14;
          const opacity = stepProg * (m.kind === "slash" ? 0.56 : 0.42);
          const leftPct = compact ? m.mobileXPct : m.xPct;
          const topPx = compact ? m.mobileY : m.y;

          return (
            <span
              key={i}
              data-testid="claw-mark"
              data-visible={stepProg > 0.5 ? "true" : "false"}
              className={
                m.kind === "slash"
                  ? "absolute block h-9 w-10 text-ink sm:h-11 sm:w-12"
                  : "absolute block h-6 w-6 text-ink sm:h-7 sm:w-7 md:h-8 md:w-8"
              }
              style={{
                left: `${leftPct}%`,
                top: `${topPx}px`,
                opacity,
                transform: `translate(-50%, -50%) rotate(${m.rot}deg) scale(${pressScale})`,
                willChange: "transform, opacity",
              }}
            >
              {m.kind === "slash" ? <ClawSlashSvg crimson={m.crimson} /> : <PantherPawSvg crimson={m.crimson} />}
            </span>
          );
        })}
      </div>
    </div>
  );
}
