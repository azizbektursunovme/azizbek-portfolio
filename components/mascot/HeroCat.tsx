"use client";

import { useEffect, useRef, useState } from "react";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const range = (v: number, start: number, end: number) => smooth((v - start) / (end - start));

const PRELOAD_SRCS = [
  "/mascot/hero-crouch.webp",
  "/mascot/hero-walk-1.webp",
  "/mascot/hero-walk-2.webp",
];

/**
 * Act 1 of the portfolio cat story (Hero).
 *
 * - Before scrolling (and on SSR / no-JS / reduced motion): the full-body engraved
 *   black cat sits calmly in the empty pocket beside the role title with its
 *   articulated tail gently swaying behind its hip and the decorative copper dot
 *   resting just ahead of its paws.
 * - As the user scrolls down: the cat notices the copper dot, crouches low, bats
 *   the dot forward with its paw (sparking a subtle copper ripple), and walks off
 *   in a two-stride feline cycle following the rolling dot down toward `#work`.
 * - Scrolling back up deterministically reverses every beat.
 *
 * SSR rule: never renders inline `opacity: 0` on server markup so `Hero` stays
 * visible without JS and satisfies `e2e/hero.spec.ts`.
 */
export default function HeroCat() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [progress, setProgress] = useState(0);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    setMounted(true);

    // Preload interactive pose frames silently so scroll transitions have zero flash.
    for (const src of PRELOAD_SRCS) {
      const img = new window.Image();
      img.decoding = "async";
      img.src = src;
    }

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
        setProgress(0);
        return;
      }
      const hero = stageRef.current?.closest("section");
      const heroH = hero ? hero.getBoundingClientRect().height : window.innerHeight;
      const travel = Math.max(300, Math.min(540, heroH * 0.68));
      const next = clamp(window.scrollY / travel, 0, 1);
      setProgress((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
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

  const interactive = mounted && !reduced;
  const p = interactive ? progress : 0;

  // Phase weights (pure functions of scroll progress p in [0, 1], fully reversible).
  const crouchIn = range(p, 0.03, 0.2);
  const walkIn = range(p, 0.34, 0.44);
  const exitFade = 1 - range(p, 0.84, 1);

  const sitAlpha = 1 - crouchIn;
  const crouchAlpha = crouchIn * (1 - walkIn);
  const walkAlpha = walkIn * exitFade;

  // Crouch anticipation + paw lunge right before batting the copper dot.
  const lunge = range(p, 0.2, 0.32) * (1 - range(p, 0.32, 0.42));
  const crouchX = (compact ? 6 : 10) * crouchIn + (compact ? 10 : 18) * lunge;
  const crouchY = (compact ? 4 : 6) * crouchIn;

  // Tail drops slightly as the cat crouches, then tucks into the walking sprite.
  const tailVisibleAlpha = 1 - walkIn;
  const tailCrouchRot = -14 * crouchIn - 10 * lunge;
  const tailCrouchY = (compact ? 10 : 16) * crouchIn;

  // Walking stride trajectory: follows the rolling dot rightward & downward toward #work.
  // On narrow phones (<768px) stay neatly inside the right margin so the cat never clips off-screen.
  const walkT = clamp((p - 0.35) / 0.65, 0, 1);
  const walkX = (compact ? 2 : 20) + walkT * (compact ? 12 : 210);
  const walkY = (compact ? 6 : 10) + walkT * (compact ? 18 : 26) + walkT * walkT * (compact ? 115 : 175);
  const walkTilt = walkT * (compact ? 10 : 11);
  const strideCycle = walkT * 5.2;
  const strideFrame = Math.floor(strideCycle) % 2;
  const stepBounce = Math.abs(Math.sin(strideCycle * Math.PI)) * (compact ? -3 : -4.5);

  // Decorative copper dot: rests beside the title, gets batted forward at p ~ 0.27, then rolls downward.
  const dotT = clamp((p - 0.26) / 0.74, 0, 1);
  const dotNotice = range(p, 0.05, 0.24) * (1 - range(p, 0.24, 0.34));
  const dotX = dotT * (compact ? 18 : 265);
  const dotY = -Math.sin(Math.min(dotT * 3.2, 1) * Math.PI) * (compact ? 6 : 13) + dotT * (compact ? 26 : 34) + dotT * dotT * (compact ? 145 : 235);
  const dotRot = dotT * 760;
  const dotAlpha = 1 - range(dotT, 0.86, 1);
  const dotScale = 1 + dotNotice * 0.22 - dotT * 0.16;

  // Subtle copper tap ring where the paw strikes the dot.
  const tapT = clamp((p - 0.26) / 0.2, 0, 1);
  const tapAlpha = tapT > 0 && tapT < 1 ? Math.sin(tapT * Math.PI) * 0.72 : 0;
  const tapScale = 0.7 + tapT * 2.1;

  const isScrolling = interactive && p > 0.008;

  return (
    <div
      ref={stageRef}
      data-testid="hero-cat"
      data-phase={p < 0.04 ? "sit" : p < 0.36 ? "crouch" : "walk"}
      aria-hidden="true"
      className="pointer-events-none relative ml-auto shrink-0 select-none self-end w-[112px] h-[96px] sm:w-[148px] sm:h-[120px] lg:w-[178px] lg:h-[134px]"
    >
      {/* Articulated engraved tail behind the seated/crouching hip */}
      <div
        className="absolute bottom-[10%] left-[4%] w-[26%] origin-[56%_92%]"
        style={
          isScrolling
            ? {
                opacity: tailVisibleAlpha,
                transform: `translate3d(${crouchX * 0.5}px, ${tailCrouchY}px, 0) rotate(${tailCrouchRot}deg)`,
              }
            : undefined
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mascot/tail.webp"
          alt=""
          width={260}
          height={665}
          loading="eager"
          decoding="async"
          className={
            isScrolling
              ? "block h-auto w-full"
              : "block h-auto w-full origin-[56%_92%] motion-safe:animate-cat-tail"
          }
        />
      </div>

      {/* Pose 1: Seated full-body cat (visible immediately on SSR / first paint) */}
      <div
        className="absolute bottom-0 left-[14%] w-[60%] origin-bottom"
        style={
          isScrolling
            ? {
                opacity: sitAlpha,
                transform: `translate3d(${crouchX * 0.35}px, ${crouchY}px, 0) scaleY(${1 - crouchIn * 0.14})`,
              }
            : undefined
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mascot/hero-sit.webp"
          alt=""
          width={480}
          height={666}
          loading="eager"
          decoding="async"
          className={
            isScrolling
              ? "block h-auto w-full"
              : "block h-auto w-full origin-bottom motion-safe:animate-cat-breath"
          }
        />
      </div>

      {/* Pose 2: Crouched / paw-batting cat (mounted client-side only during scroll) */}
      {isScrolling && crouchAlpha > 0.01 ? (
        <div
          className="absolute bottom-0 left-[4%] w-[86%] origin-bottom"
          style={{
            opacity: crouchAlpha,
            transform: `translate3d(${crouchX}px, ${crouchY}px, 0)`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/mascot/hero-crouch.webp"
            alt=""
            width={520}
            height={333}
            decoding="async"
            className="block h-auto w-full"
          />
        </div>
      ) : null}

      {/* Pose 3: Walking stride cat following the rolling copper dot */}
      {isScrolling && walkAlpha > 0.01 ? (
        <div
          className="absolute bottom-0 left-0 w-[94%] origin-bottom"
          style={{
            opacity: walkAlpha,
            transform: `translate3d(${walkX}px, ${walkY + stepBounce}px, 0) rotate(${walkTilt}deg)`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={strideFrame === 0 ? "/mascot/hero-walk-1.webp" : "/mascot/hero-walk-2.webp"}
            alt=""
            width={520}
            height={292}
            decoding="async"
            className="block h-auto w-full"
          />
        </div>
      ) : null}

      {/* Subtle copper ripple ring at the moment the paw taps the dot */}
      {isScrolling && tapAlpha > 0.01 ? (
        <span
          className="absolute bottom-[9px] right-[10%] h-3.5 w-3.5 rounded-full border border-accent"
          style={{
            opacity: tapAlpha,
            transform: `scale(${tapScale})`,
          }}
        />
      ) : null}

      {/* Decorative copper dot beside the headline that the cat bats & chases */}
      <span
        data-testid="hero-copper-dot"
        className={
          isScrolling
            ? "absolute bottom-[10px] right-[12%] block h-3 w-3 rounded-full shadow-[0_0_12px_rgba(232,119,95,0.45)]"
            : "absolute bottom-[10px] right-[12%] block h-3 w-3 rounded-full shadow-[0_0_12px_rgba(232,119,95,0.45)] motion-safe:animate-cat-dot"
        }
        style={{
          background: "radial-gradient(circle at 32% 30%, #f3cca2 0%, #e8775f 55%, #b84b31 100%)",
          ...(isScrolling
            ? {
                opacity: dotAlpha,
                transform: `translate3d(${dotX}px, ${dotY}px, 0) rotate(${dotRot}deg) scale(${dotScale})`,
              }
            : {}),
        }}
      />
    </div>
  );
}
