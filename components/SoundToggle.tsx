"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { sound } from "@/components/journey/sound";
import { shellCopy } from "@/data/nav";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";
import { cn } from "@/lib/cn";

/** Speaker button for the walk's sounds and the music; the choice is remembered. Its label names the action, like the theme toggle's. */
export default function SoundToggle({ lang, className, wide }: { lang: Locale; className?: string; /** A row in the menu, with its name written out. */ wide?: boolean }) {
  const on = useSyncExternalStore(sound.subscribe, sound.get, sound.server);
  const label = tr(on ? shellCopy.soundOff : shellCopy.soundOn, lang), Icon = on ? Volume2 : VolumeX;
  if (wide) return (
    <button type="button" data-testid="sound-row" onClick={() => sound.set(!on)} className={cn("inline-flex min-h-11 items-center gap-3 self-start text-[0.9375rem] font-medium text-ink", className)}>
      <Icon aria-hidden="true" strokeWidth={1.6} className="h-[1.125rem] w-[1.125rem]" />
      {label}
    </button>
  );
  return (
    <button
      type="button"
      data-testid="sound-toggle"
      aria-label={label}
      title={label}
      onClick={() => sound.set(!on)}
      className={cn("relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/20 text-ink transition-colors hover:border-ink", className)}
    >
      <Icon aria-hidden="true" strokeWidth={1.6} className="h-[1.125rem] w-[1.125rem]" />
    </button>
  );
}
