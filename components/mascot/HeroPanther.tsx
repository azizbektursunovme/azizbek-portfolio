"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const range = (v: number, start: number, end: number) => smooth((v - start) / (end - start));

type ThemeMode = "dark" | "light";

const FRAME_KEYS = ["1-open", "2-bite", "3-chew", "4-smug"] as const;

// Deterministic ballistic crimson ink droplets launched right from the fang contact point.
const DROPLETS = [
  { vx: -185, vy: -82, g: 240, r: 6.5, delay: 0.27, stretch: 1.9 },
  { vx: -245, vy: -36, g: 210, r: 4.5, delay: 0.275, stretch: 2.3 },
  { vx: -145, vy: -116, g: 280, r: 5.0, delay: 0.28, stretch: 1.7 },
  { vx: -275, vy: 18, g: 195, r: 3.8, delay: 0.285, stretch: 2.5 },
  { vx: -125, vy: 54, g: 260, r: 5.8, delay: 0.28, stretch: 1.6 },
  { vx: -215, vy: 72, g: 250, r: 4.2, delay: 0.29, stretch: 2.0 },
  { vx: -165, vy: -16, g: 220, r: 7.2, delay: 0.275, stretch: 1.5 },
  { vx: -92, vy: -135, g: 310, r: 3.6, delay: 0.295, stretch: 1.8 },
  // Secondary spray during violent chew shake
  { vx: -200, vy: -60, g: 250, r: 5.2, delay: 0.47, stretch: 2.1 },
  { vx: -155, vy: 32, g: 240, r: 4.4, delay: 0.48, stretch: 1.8 },
  { vx: -235, vy: -12, g: 220, r: 3.6, delay: 0.49, stretch: 2.4 },
  { vx: -115, vy: -92, g: 270, r: 4.0, delay: 0.5, stretch: 1.6 },
];

/** Organic comic ink splatter stain left behind right after "No " once the word is eaten. */
function SplatterStain({ scale, opacity }: { scale: number; opacity: number }) {
  return (
    <svg
      viewBox="0 0 210 130"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none h-[0.76em] w-auto origin-left overflow-visible select-none"
      style={{
        opacity,
        transform: `scale(${scale})`,
      }}
    >
      <g fill="#dc2626" className="dark:fill-[#e5352b]">
        <path d="M58 62c11-9 29-14 40-5 7 6 3 16 14 19 8 2 18-3 22 4 4 8-8 15-16 16-9 1-14 11-24 10-10-1-10-12-20-13-11-1-24 7-29-2-5-8 4-21 13-29Z" />
        <path d="M98 54c16-14 34-24 54-32 4-1 7 2 3 5-17 11-33 21-49 34l-8-7Z" />
        <path d="M108 72c22-4 45-6 68-4 4 0 4 5 0 6-22 3-44 4-66 7l-2-9Z" />
        <path d="M52 72c-16 8-30 17-44 27-3 2-6-1-3-4 13-12 27-22 43-31l4 8Z" />
        <path d="M68 48c-12-13-22-25-30-38-2-3 2-6 5-3 10 12 21 24 33 35l-8 6Z" />
        <circle cx="164" cy="24" r="4.5" />
        <circle cx="182" cy="18" r="2.6" />
        <circle cx="192" cy="64" r="4.2" />
        <circle cx="174" cy="84" r="3.4" />
        <circle cx="144" cy="102" r="5.2" />
        <circle cx="158" cy="116" r="2.8" />
        <circle cx="118" cy="26" r="3.8" />
        <circle cx="28" cy="40" r="3.2" />
        <circle cx="16" cy="84" r="4.0" />
        <circle cx="42" cy="106" r="4.8" />
        <circle cx="30" cy="118" r="2.4" />
        <circle cx="88" cy="112" r="3.6" />
        <path d="M80 95c2 9 3 18 1 25-1 4-6 4-6 0-1-7 1-16 2-25h3Z" />
      </g>
    </svg>
  );
}

export interface HeroPantherProps {
  topBar: ReactNode;
  subRow: ReactNode;
  bottomStrip: ReactNode;
  line1: string;
  prefix: string;
  bittenLeft: string;
  bittenRight: string;
  scrollCue: string;
}

/**
 * Sticky scroll-scrubbed Hero stage inspired by ollivere.co:
 * - Anchors the comic-ink Panther directly to the bitten word's bounding box
 *   using exact measured fang coordinates (34.3% x, 41.2% y in the 880x675
 *   shared sprite crop), so the jaws clamp pixel-accurately onto the crack
 *   between "Tem" and "plates." across every desktop & mobile viewport and locale.
 * - Preloads only the 4 frames of the active theme (re-syncing on theme toggle).
 * - Never emits inline `opacity: 0` on SSR so `Hero` works cleanly without JS.
 */
export default function HeroPanther({
  topBar,
  subRow,
  bottomStrip,
  line1,
  prefix,
  bittenLeft,
  bittenRight,
  scrollCue,
}: HeroPantherProps) {
  const stickyRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [progress, setProgress] = useState(0);
  const [compact, setCompact] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    setMounted(true);

    const readTheme = (): ThemeMode =>
      document.documentElement.dataset.theme === "light" ? "light" : "dark";

    const preloadTheme = (mode: ThemeMode) => {
      for (const k of FRAME_KEYS) {
        const img = new window.Image();
        img.decoding = "async";
        img.src = `/mascot/panther/hero-${k}-${mode}.webp`;
      }
    };

    const initialTheme = readTheme();
    setTheme(initialTheme);
    preloadTheme(initialTheme);

    const mo = new MutationObserver(() => {
      const next = readTheme();
      setTheme((prev) => {
        if (prev !== next) preloadTheme(next);
        return next;
      });
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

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
        setProgress(0);
        return;
      }
      const stickyEl = stickyRef.current;
      const hero = stickyEl?.closest("section");
      if (!stickyEl || !hero) return;
      const rect = hero.getBoundingClientRect();
      const stickyTop = parseFloat(window.getComputedStyle(stickyEl).top) || 0;
      const stickySpan = Math.max(360, hero.offsetHeight - stickyEl.offsetHeight);
      const scrolled = Math.max(0, stickyTop - rect.top);
      const next = clamp(scrolled / stickySpan, 0, 1);
      setProgress((prev) => (Math.abs(prev - next) > 0.0015 ? next : prev));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      mo.disconnect();
      mqMotion.removeEventListener("change", sync);
      mqCompact.removeEventListener("change", sync);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const active = mounted && !reduced && progress > 0.006;
  const p = active ? progress : 0;

  const frameIndex: 1 | 2 | 3 | 4 =
    p < 0.27 ? 1 : p < 0.46 ? 2 : p < 0.68 ? 3 : 4;

  const phaseName =
    !active
      ? "idle"
      : p < 0.27
        ? "rise"
        : p < 0.46
          ? "bite"
          : p < 0.68
            ? "chew"
            : "swallow";

  const riseIn = range(p, 0.01, 0.26);
  const duckOut = range(p, 0.76, 0.99);

  const biteImpactT = clamp((p - 0.27) / 0.13, 0, 1);
  const biteShake =
    biteImpactT > 0 && biteImpactT < 1
      ? Math.sin(biteImpactT * Math.PI * 5) * (1 - biteImpactT)
      : 0;

  const chewT = clamp((p - 0.46) / 0.22, 0, 1);
  const chewEnvelope = chewT > 0 && chewT < 1 ? Math.sin(chewT * Math.PI) : 0;
  const chewShake = Math.sin(chewT * Math.PI * 4) * chewEnvelope;

  // Base alignment puts the exact fang contact point (34.3% x, 41.2% y) directly onto the
  // crack between bittenLeft and bittenRight! Entrance surges up-left; retreat ducks down-right.
  const baseX = -34.3;
  const baseY = -41.2;
  const pTx = baseX + (1 - riseIn) * 32 + duckOut * 22 + biteShake * 1.4;
  const pTy = baseY + (1 - riseIn) * 112 + duckOut * 124 + biteShake * 1.2 + Math.abs(chewShake) * 2.4;
  const pRot = (1 - riseIn) * 9 - riseIn * 1.5 + chewShake * 4.8 + duckOut * 10;
  const pScaleX = 0.92 + riseIn * 0.08 + chewEnvelope * 0.03;
  const pScaleY = 0.92 + riseIn * 0.08 - chewEnvelope * 0.03;

  const shiverT = clamp((p - 0.21) / 0.06, 0, 1);
  const shiver = shiverT > 0 && p < 0.27 ? Math.sin(shiverT * Math.PI * 6) * 2.2 : 0;
  const crack = range(p, 0.265, 0.34);
  const swallow = range(p, 0.48, 0.64);

  const leftX = crack * (compact ? 4 : 10) + swallow * (compact ? 28 : 72) + biteShake * 4 + shiver;
  const leftY = crack * (compact ? -8 : -16) + swallow * (compact ? 10 : 20) + chewShake * 5;
  const leftRot = crack * -17 + swallow * 12 + chewShake * 7;

  const rightX = crack * (compact ? -6 : -14) + swallow * (compact ? -14 : -30) + biteShake * -4 - shiver;
  const rightY = crack * (compact ? 7 : 12) + swallow * (compact ? 14 : 28) - chewShake * 6;
  const rightRot = crack * 9 + swallow * -18 - chewShake * 8;

  const wordScale = 1 - swallow * 0.68;
  const wordOpacity = 1 - range(p, 0.54, 0.65);

  const stainIn = range(p, 0.28, 0.39);
  const stainScale = 0.35 + stainIn * 0.65;
  const stainOpacity = stainIn;
  const cueOpacity = 1 - range(p, 0.01, 0.12);

  const frameKey = FRAME_KEYS[frameIndex - 1];

  return (
    <div
      ref={stickyRef}
      data-testid="hero-panther-stage"
      data-phase={phaseName}
      className="sticky top-16 flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden md:top-[4.5rem] md:h-[min(calc(100svh-4.5rem),56rem)]"
    >
      <div className="mx-auto flex w-full max-w-page flex-1 flex-col px-4 sm:px-6 lg:px-10">
        {/* Top identity bar (h1 Azizbek Tursunov + role + status) */}
        <div className="relative z-30">{topBar}</div>

        {/* Centerpiece bitten editorial statement + left-aligned tagline & CTAs */}
        <div className="relative flex flex-1 flex-col justify-center py-6 md:py-8">
          <p
            className="relative font-serif text-[clamp(3.05rem,13.2vw,4.5rem)] leading-[0.9] tracking-[-0.025em] text-ink sm:text-[clamp(4.4rem,9vw,8.75rem)]"
            style={
              active && Math.abs(biteShake) > 0.05
                ? { transform: `translate3d(${biteShake * 3}px, ${biteShake * 2}px, 0)` }
                : undefined
            }
          >
            <span className="relative z-10 block">{line1}</span>
            <span className="relative mt-[0.04em] flex flex-wrap items-baseline gap-x-[0.22em]">
              <span className="relative z-10 inline-block">{prefix}</span>

              <span className="relative inline-flex items-baseline">
                {/* Permanent crimson ink splatter stain revealed right where the word was bitten */}
                {active && stainOpacity > 0.01 ? (
                  <span className="pointer-events-none absolute -left-[0.08em] top-[0.04em] z-10 flex items-center">
                    <SplatterStain scale={stainScale} opacity={stainOpacity} />
                  </span>
                ) : null}

                {/* Giant raw comic-ink Panther anchored directly to the bitten word's crack! */}
                {active ? (
                  <span
                    data-testid="hero-panther-art"
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[44%] top-[54%] z-[22] block w-[320px] select-none sm:w-[520px] lg:w-[700px]"
                    style={{
                      transform: `translate3d(${pTx}%, ${pTy}%, 0) rotate(${pRot}deg) scale(${pScaleX}, ${pScaleY})`,
                      transformOrigin: "34.3% 41.2%",
                      willChange: "transform",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/mascot/panther/hero-${frameKey}-${theme}.webp`}
                      alt=""
                      width={880}
                      height={675}
                      decoding="sync"
                      className="block h-auto w-full"
                    />
                  </span>
                ) : null}

                {/* Ballistic crimson ink droplets erupting directly from the fang contact point */}
                {active && p >= 0.27 && p <= 0.82 ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[44%] top-[54%] z-[28] h-0 w-0 overflow-visible select-none"
                  >
                    {DROPLETS.map((d, i) => {
                      const dt = clamp((p - d.delay) / 0.24, 0, 1);
                      if (dt <= 0 || dt >= 1) return null;
                      const x = d.vx * dt * (compact ? 0.45 : 1);
                      const y = d.vy * dt * (compact ? 0.5 : 1) + 0.5 * d.g * dt * dt * (compact ? 0.5 : 1);
                      const angle = Math.atan2(d.vy + d.g * dt, d.vx) * (180 / Math.PI);
                      const alpha = dt < 0.15 ? dt / 0.15 : 1 - (dt - 0.15) / 0.85;
                      return (
                        <span
                          key={i}
                          className="absolute left-0 top-0 block rounded-full bg-[#dc2626] dark:bg-[#e5352b]"
                          style={{
                            width: `${d.r * d.stretch}px`,
                            height: `${d.r}px`,
                            opacity: alpha * 0.95,
                            transform: `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg)`,
                          }}
                        />
                      );
                    })}
                  </span>
                ) : null}

                {/* Bitten word: left half behind snout (z-10), right half cracked across lower jaw (z-26) */}
                <span
                  data-testid="hero-bitten-word"
                  className="relative inline-flex items-baseline"
                  style={active ? { opacity: wordOpacity } : undefined}
                >
                  <span
                    className="relative z-10 inline-block origin-bottom-right"
                    style={
                      active
                        ? {
                            transform: `translate3d(${leftX}px, ${leftY}px, 0) rotate(${leftRot}deg) scale(${wordScale})`,
                          }
                        : undefined
                    }
                  >
                    {bittenLeft}
                  </span>
                  <span
                    className="relative z-[26] inline-block origin-left"
                    style={
                      active
                        ? {
                            transform: `translate3d(${rightX}px, ${rightY}px, 0) rotate(${rightRot}deg) scale(${wordScale})`,
                          }
                        : undefined
                    }
                  >
                    {bittenRight}
                  </span>
                </span>
              </span>
            </span>
          </p>

          {/* Left-aligned tagline + CTA buttons + scroll cue (clear of the Panther on the right!) */}
          <div className="relative z-30 mt-5 flex flex-col items-start gap-4 md:mt-7">
            {subRow}
            {!reduced ? (
              <p
                aria-hidden="true"
                className="inline-flex items-center gap-2 font-mono text-label text-muted"
                style={active ? { opacity: cueOpacity } : undefined}
              >
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
                {scrollCue} ↓
              </p>
            ) : null}
          </div>
        </div>

        {/* Bottom client marks strip (z-30, stays cleanly within 900px desktop first viewport) */}
        <div className="relative z-30">{bottomStrip}</div>
      </div>
    </div>
  );
}
