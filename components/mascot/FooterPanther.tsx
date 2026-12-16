"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { shellCopy } from "@/data/nav";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

// Bold crimson comic-ink splatter burst emitted on click / Enter / Copy email.
const FOOTER_BURST = [
  { dx: -68, dy: -52, w: 14, h: 7, rot: -142 },
  { dx: -44, dy: -82, w: 11, h: 6, rot: -116 },
  { dx: -12, dy: -94, w: 12, h: 6, rot: -96 },
  { dx: 24, dy: -90, w: 13, h: 6.5, rot: -74 },
  { dx: 58, dy: -70, w: 14, h: 7, rot: -48 },
  { dx: 82, dy: -36, w: 10, h: 5, rot: -24 },
  { dx: -84, dy: -20, w: 11, h: 5.5, rot: -164 },
  { dx: 42, dy: -38, w: 7, h: 7, rot: 0 },
  { dx: -36, dy: -40, w: 8, h: 8, rot: 0 },
  { dx: 6, dy: -60, w: 9, h: 9, rot: 0 },
];

/**
 * Raw comic-ink Footer Panther peeking over `#site-footer`'s top hairline:
 * - Uses an untransformed static anchor for reliable IntersectionObserver + scroll
 *   reveal across BOTH desktop (1440px) and mobile (390px).
 * - Claws physically hook over the footer border while live cursor-tracking pupils
 *   glide cleanly inside the cleared eye sockets with periodic natural blinks.
 * - Hovering Contact links perks the panther higher; clicking it or copying email
 *   (`portfolio:email-copied`) triggers an energetic lunge + bold crimson burst.
 */
export default function FooterPanther({ lang }: { lang: Locale }) {
  const pathname = usePathname();
  const isHome = pathname === `/${lang}` || pathname === `/${lang}/`;

  const anchorRef = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState(1);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);
  const [perked, setPerked] = useState(false);
  const [burstT, setBurstT] = useState(0);
  const [reduced, setReduced] = useState(false);

  const burstStartRef = useRef<number>(-Infinity);
  const queuedRef = useRef(false);
  const visibleRef = useRef(false);
  const revealRef = useRef(1);

  useEffect(() => {
    if (!isHome) return;

    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => {
      setReduced(mqMotion.matches);
      if (mqMotion.matches) {
        revealRef.current = 1;
        setReveal(1);
      }
    };
    syncMotion();
    mqMotion.addEventListener("change", syncMotion);

    const targetGaze = { x: 0, y: 0 };
    const currentGaze = { x: 0, y: 0 };
    let targetReveal = 1;
    let raf = 0;
    let lastBlink = performance.now();

    const triggerBurst = () => {
      if (!visibleRef.current || revealRef.current < 0.65) {
        queuedRef.current = true;
      } else {
        queuedRef.current = false;
        burstStartRef.current = performance.now();
      }
      schedule();
    };

    const measure = () => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const inView = rect.top < vh + 120 && rect.bottom > -240;
      visibleRef.current = inView;
      // Smooth reveal as the footer border enters the lower viewport; always 1 once reached.
      const depth = Math.min(160, vh * 0.22);
      targetReveal = mqMotion.matches ? 1 : clamp((vh + 50 - rect.top) / depth, 0, 1);
      schedule();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (mqMotion.matches) return;
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      if (rect.top > vh + 240 || rect.bottom < -300) return;
      visibleRef.current = true;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top - rect.width * 0.32;
      const dx = (e.clientX - cx) / Math.max(220, rect.width * 1.6);
      const dy = (e.clientY - cy) / Math.max(180, rect.width * 1.2);
      const dist = Math.hypot(dx, dy);
      const scale = dist > 1 ? 1 / dist : 1;
      targetGaze.x = clamp(dx * scale, -1, 1);
      targetGaze.y = clamp(dy * scale, -1, 1);
      schedule();
    };

    const onPointerOut = (e: PointerEvent) => {
      if (e.relatedTarget === null) {
        targetGaze.x = 0;
        targetGaze.y = 0;
        schedule();
      }
    };

    const contactEl = document.getElementById("contact");
    const onContactOver = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("a, button")) setPerked(true);
    };
    const onContactOut = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("a, button")) setPerked(false);
    };

    const onEmailCopied = () => triggerBurst();
    const onReplay = () => triggerBurst();

    const step = (now: number) => {
      raf = 0;
      if (document.hidden) return;

      const isReduced = mqMotion.matches;
      const nextReveal = isReduced ? 1 : revealRef.current + (targetReveal - revealRef.current) * 0.22;
      revealRef.current = Math.abs(targetReveal - nextReveal) < 0.005 ? targetReveal : nextReveal;
      setReveal(revealRef.current);

      if (queuedRef.current && visibleRef.current && revealRef.current > 0.78) {
        queuedRef.current = false;
        burstStartRef.current = now;
      }

      if (!isReduced) {
        currentGaze.x += (targetGaze.x - currentGaze.x) * 0.24;
        currentGaze.y += (targetGaze.y - currentGaze.y) * 0.24;
        setGaze({ x: currentGaze.x, y: currentGaze.y });

        const sinceBlink = now - lastBlink;
        if (sinceBlink > 4500 && sinceBlink < 4650) {
          setBlinking(true);
        } else if (sinceBlink >= 4650) {
          setBlinking(false);
          lastBlink = now;
        }
      }

      const elapsedBurst = (now - burstStartRef.current) / 880;
      const burstActive = elapsedBurst >= 0 && elapsedBurst < 1;
      setBurstT(burstActive ? elapsedBurst : 0);

      const gazeMoving = Math.hypot(targetGaze.x - currentGaze.x, targetGaze.y - currentGaze.y) > 0.006;
      const revealMoving = Math.abs(targetReveal - revealRef.current) > 0.005;

      if (visibleRef.current && (!isReduced || burstActive)) {
        if (burstActive || gazeMoving || revealMoving || !isReduced) {
          raf = window.requestAnimationFrame(step);
        }
      }
    };

    const schedule = () => {
      if (!raf && !document.hidden) {
        raf = window.requestAnimationFrame(step);
      }
    };

    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    document.addEventListener("portfolio:email-copied", onEmailCopied);
    document.addEventListener("portfolio:panther-replay", onReplay);
    contactEl?.addEventListener("pointerover", onContactOver);
    contactEl?.addEventListener("pointerout", onContactOut);

    measure();

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      mqMotion.removeEventListener("change", syncMotion);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("portfolio:email-copied", onEmailCopied);
      document.removeEventListener("portfolio:panther-replay", onReplay);
      contactEl?.removeEventListener("pointerover", onContactOver);
      contactEl?.removeEventListener("pointerout", onContactOut);
    };
  }, [isHome]);

  if (!isHome) return null;

  const pose = reduced ? 1 : smooth(reveal);
  const lunge = burstT > 0 && !reduced ? Math.sin(clamp(burstT / 0.42, 0, 1) * Math.PI) * 18 : 0;
  const perkShift = perked && !reduced ? 9 : 0;
  const headShake = burstT > 0 && burstT < 0.48 && !reduced ? Math.sin(burstT * Math.PI * 10) * 3.5 : 0;

  // Untransformed anchor sits at top-0 of #site-footer's Container; inner panther emerges smoothly upward.
  const hideOffsetPx = (1 - pose) * 120;

  // Responsive, clearly visible pupil glide strictly inside the cleared sclera sockets.
  const pxShift = reduced ? 0 : gaze.x * 2.35;
  const pyShift = reduced ? 0 : gaze.y * 1.4;

  return (
    <div
      ref={anchorRef}
      className="pointer-events-none absolute right-3 top-0 z-20 h-1 w-[clamp(165px,21vw,286px)] select-none sm:right-6 lg:right-10"
    >
      <div
        data-testid="footer-panther"
        className="relative w-full"
        style={{
          aspectRatio: "640 / 411",
          transform: `translate3d(0, calc(-84.65% + ${hideOffsetPx - perkShift - lunge}px), 0) rotate(${headShake}deg)`,
          clipPath: `inset(-160px -100px ${Math.max(0, Math.round(hideOffsetPx))}px -100px)`,
          opacity: pose < 0.03 ? 0 : 1,
          willChange: "transform",
        }}
      >
        {/* Dark-theme comic-ink peeking panther */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mascot/panther/footer-dark.webp"
          alt=""
          width={640}
          height={411}
          decoding="async"
          className="hidden h-full w-full dark:block"
        />
        {/* Light-theme comic-ink peeking panther */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mascot/panther/footer-light.webp"
          alt=""
          width={640}
          height={411}
          decoding="async"
          className="block h-full w-full dark:hidden"
        />

        {/* Live cursor-tracking left & right pupils inside cleared eye sockets */}
        <span
          data-testid="footer-panther-pupil-left"
          aria-hidden="true"
          className="absolute block h-[4.7%] w-[3.0%] rounded-full bg-[#151515] dark:bg-[#ece7dc]"
          style={{
            left: `${38.52 + pxShift}%`,
            top: `${38.83 + pyShift}%`,
            transform: `translate(-50%, -50%) scaleY(${blinking ? 0.12 : 1})`,
          }}
        />
        <span
          data-testid="footer-panther-pupil-right"
          aria-hidden="true"
          className="absolute block h-[4.7%] w-[3.0%] rounded-full bg-[#151515] dark:bg-[#ece7dc]"
          style={{
            left: `${60.62 + pxShift}%`,
            top: `${38.59 + pyShift}%`,
            transform: `translate(-50%, -50%) scaleY(${blinking ? 0.12 : 1})`,
          }}
        />

        {/* Bold crimson splatter burst on click / Enter / Copy email */}
        {burstT > 0 ? (
          <div
            data-testid="footer-panther-burst"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            {FOOTER_BURST.map((b, i) => {
              const dist = 1 - (1 - burstT) ** 2.2;
              const alpha = reduced ? 0.95 : clamp(1 - (burstT - 0.15) / 0.85, 0, 1);
              return (
                <span
                  key={i}
                  className="absolute left-1/2 top-[24%] block rounded-full bg-[#dc2626] dark:bg-[#e5352b]"
                  style={{
                    width: `${b.w}px`,
                    height: `${b.h}px`,
                    opacity: alpha,
                    transform: `translate3d(${b.dx * dist}px, ${b.dy * dist}px, 0) rotate(${b.rot}deg) scale(${1.15 - burstT * 0.45})`,
                  }}
                />
              );
            })}
          </div>
        ) : null}

        {/* Accessible replay button covering the Panther head & paws */}
        <button
          type="button"
          aria-label={tr(shellCopy.pantherReplay, lang)}
          onClick={() => document.dispatchEvent(new Event("portfolio:panther-replay"))}
          onMouseEnter={() => setPerked(true)}
          onMouseLeave={() => setPerked(false)}
          className="pointer-events-auto absolute inset-[8%_10%_6%] cursor-pointer rounded-[36%_36%_20%_20%] bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-inverse"
        />
      </div>
    </div>
  );
}
