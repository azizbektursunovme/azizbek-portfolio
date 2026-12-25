"use client";

import { useEffect } from "react";
import { sound } from "@/components/journey/sound";
import { music } from "@/components/music";

/** Keeps the background music going on every page; there is nothing to see. */
export default function Music() {
  useEffect(() => {
    // After the click itself has been dealt with: the one that switches sound off must not start it.
    const start = () => setTimeout(music.begin, 0);
    const off = sound.subscribe(music.settle);
    window.addEventListener("click", start);
    window.addEventListener("keydown", start);
    document.addEventListener("visibilitychange", music.settle);
    return () => {
      off();
      window.removeEventListener("click", start);
      window.removeEventListener("keydown", start);
      document.removeEventListener("visibilitychange", music.settle);
    };
  }, []);
  return null;
}
