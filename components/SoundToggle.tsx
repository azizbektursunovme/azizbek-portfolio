"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { sound } from "@/components/journey/sound";
import { shellCopy } from "@/data/nav";
import type { Locale } from "@/data/types";
import { tr } from "@/lib/localize";
import { cn } from "@/lib/cn";

/** Speaker button for the walk; the choice is remembered. Its label names the action, like the theme toggle's. */
export default function SoundToggle({ lang, className }: { lang: Locale; className?: string }) {
  const on = useSyncExternalStore(sound.subscribe, sound.get, sound.server);
  const label = tr(on ? shellCopy.soundOff : shellCopy.soundOn, lang), Icon = on ? Volume2 : VolumeX;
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
