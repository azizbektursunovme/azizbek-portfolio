"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDown } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import Mark from "@/components/ui/Mark";
import SoundToggle from "@/components/SoundToggle";
import ThemeToggle from "@/components/ThemeToggle";
import { navItems, shellCopy } from "@/data/nav";
import { profile } from "@/data/profile";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";
import { cn } from "@/lib/cn";
import { holdPage } from "@/lib/hold";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

/** How long the menu takes to roll up, ms; the same as in app/globals.css. */
const AWAY = 420;

const cvIcon = <ArrowDown className="h-4 w-4" strokeWidth={1.8} />;

export default function Header({ lang }: { lang: Locale }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  /** The sheet stays in the page for the length of its way out. */
  const [shown, setShown] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close on route change.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (open) return setShown(true);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(() => setShown(false), still ? 0 : AWAY);
    return () => clearTimeout(id);
  }, [open]);

  // While open: focus moves into the sheet, the page behind is inert and does
  // not scroll, and Escape closes the sheet and returns focus to the button.
  useEffect(() => {
    if (!open) return;
    const behind = [document.getElementById("main"), document.getElementById("site-footer")];
    behind.forEach((el) => el?.setAttribute("inert", ""));
    const frame = requestAnimationFrame(() => {
      sheetRef.current?.querySelector<HTMLElement>("a[href]")?.focus({ preventScroll: true });
    });
    // Before anyone else: the same key would also close a card, or end the flight, behind the menu.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
      // The button counts as hidden behind the bar it is in, and the page would be scrolled for it.
      buttonRef.current?.focus({ preventScroll: true });
    };
    const release = holdPage();
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(frame);
      behind.forEach((el) => el?.removeAttribute("inert"));
      release();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  // Back on a wide screen the sheet is meaningless; drop it.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const menuLabel = tr(open ? shellCopy.closeMenu : shellCopy.openMenu, lang);

  return (
    <>
      {/* Anchor for "Back to top"; the sticky header itself cannot be a scroll target. */}
      <span id="top" tabIndex={-1} className="absolute left-0 top-0 outline-none" />
      <header
        className={cn(
          "sticky top-0 z-50 border-b transition-[background-color,border-color] duration-300",
          scrolled || open ? "border-rule bg-paper/90 backdrop-blur-md" : "border-transparent bg-paper",
        )}
      >
        <Container className="flex h-16 items-center justify-between gap-3 sm:gap-6 md:h-[4.5rem] lg:gap-4 xl:gap-6">
          <div data-wordmark className="flex min-w-0 items-center gap-4">
            <Link
              href={`/${lang}`}
              onClick={() => setOpen(false)}
              className="group/name flex min-w-0 items-center gap-2.5 max-[359px]:gap-1.5 text-[clamp(0.8rem,8vw-0.8rem,1.25rem)] leading-[1.15] text-ink"
            >
              <Mark className="h-7 w-auto shrink-0 transition-transform duration-300 ease-out-quint group-hover/name:-translate-x-0.5 group-hover/name:-translate-y-0.5 md:h-[1.9rem]" />
              <span className="truncate font-heavy !tracking-[-0.03em]">{profile.name}</span>
            </Link>
            <span className="hidden items-center gap-2 whitespace-nowrap border-l border-rule pl-4 font-medium text-label text-accent-ink xl:inline-flex">
              <span aria-hidden="true" className="relative flex h-2 w-2">
                <span className="absolute inset-0 bg-accent/40 motion-safe:animate-ping" />
                <span className="relative h-2 w-2 bg-accent" />
              </span>
              {tr(profile.openTo, lang)}
            </span>
          </div>

          <nav aria-label={tr(shellCopy.mainNav, lang)} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {navItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    {...(item.external ? EXTERNAL : {})}
                    className="group relative inline-flex h-10 items-center whitespace-nowrap px-2.5 text-[0.9375rem] xl:px-3 text-ink/80 transition-colors hover:text-ink"
                  >
                    {tr(item.label, lang)}
                    {item.external ? <span className="sr-only">{tr(shellCopy.newTab, lang)}</span> : null}
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-1.5 xl:inset-x-3 h-px origin-left bg-accent transition-transform duration-300 ease-out-quint [transform:scaleX(0)] group-hover:[transform:scaleX(1)]"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Theme toggle sits in the bar at every width: beside the CV on desktop, beside Menu on mobile. */}
          <div className="flex shrink-0 items-center gap-2 lg:gap-3">
            {/* On narrow pages outside the walk it is in the menu instead (app/globals.css). */}
            <SoundToggle lang={lang} className="speaker" />
            <ThemeToggle lang={lang} className="page-only" />
            <Button
              href={profile.cvPath}
              variant="primary"
              size="sm"
              icon={cvIcon}
              download
              className="max-lg:hidden"
            >
              {tr(shellCopy.downloadCvShort, lang)}
            </Button>
            <button
              ref={buttonRef}
              type="button"
              aria-expanded={open}
              aria-controls={open ? "mobile-menu" : undefined}
              aria-label={menuLabel}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex h-10 items-center gap-3 border border-ink/30 pl-4 pr-3.5 max-[359px]:gap-2 max-[359px]:pl-3 max-[359px]:pr-2.5 text-sm font-medium text-ink transition-colors hover:border-ink lg:hidden"
            >
              <span aria-hidden="true">{tr(open ? shellCopy.close : shellCopy.menu, lang)}</span>
              <span aria-hidden="true" className="relative block h-2.5 w-4">
                <span
                  className={cn(
                    "absolute left-0 top-0 h-[1.5px] w-4 bg-current transition-transform duration-300 ease-out-quint",
                    open && "[transform:translateY(4.25px)_rotate(45deg)]",
                  )}
                />
                <span
                  className={cn(
                    "absolute bottom-0 left-0 h-[1.5px] w-4 bg-current transition-transform duration-300 ease-out-quint",
                    open && "[transform:translateY(-4.25px)_rotate(-45deg)]",
                  )}
                />
              </span>
            </button>
          </div>
        </Container>
      </header>

      {open || shown ? (
          <div
            ref={sheetRef}
            id="mobile-menu"
            data-state={open ? "open" : "closed"}
            inert={!open}
            className="sheet fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-paper md:top-[4.5rem] lg:hidden"
          >
            <Container className="flex min-h-full flex-col pb-8 pt-2">
              <nav aria-label={tr(shellCopy.mainNav, lang)}>
                <ul>
                  {navItems.map((item, i) => (
                    <li key={item.id} style={{ animationDelay: `${60 + i * 40}ms` }} className="sheet-row border-b border-rule">
                      <a
                        href={item.href}
                        {...(item.external ? EXTERNAL : {})}
                        onClick={() => setOpen(false)}
                        className="flex items-baseline justify-between py-4 font-heavy text-[2.25rem] leading-none text-ink transition-colors active:text-accent-ink"
                      >
                        <span>
                          {tr(item.label, lang)}
                          {item.external ? <span className="sr-only">{tr(shellCopy.newTab, lang)}</span> : null}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="mt-auto flex flex-col gap-6 pt-10">
                <SoundToggle lang={lang} wide />
                <span className="inline-flex items-center gap-2 font-medium text-label text-accent-ink">
                  <span aria-hidden="true" className="h-2 w-2 bg-accent" />
                  {tr(profile.openTo, lang)}
                </span>
                <Button
                  href={profile.cvPath}
                  download
                  variant="primary"
                  icon={cvIcon}
                  className="w-full"
                  onClick={() => setOpen(false)}
                >
                  {tr(shellCopy.downloadCv, lang)}
                </Button>
                <a href={`mailto:${profile.email}`} className="text-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
                  {profile.email}
                </a>
              </div>
            </Container>
          </div>
      ) : null}
    </>
  );
}
