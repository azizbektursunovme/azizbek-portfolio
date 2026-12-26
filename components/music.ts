import { sound } from "@/components/journey/sound";

/*
 * One quiet piece behind the whole site. It begins with the visitor's first
 * click or key, because browsers allow no earlier; the speaker button switches
 * it off together with everything else, and it goes on from page to page.
 */
const FULL = 0.6;
let el: HTMLAudioElement | null = null, begun = false, low = false, timer = 0;

function fade(to: number, then?: () => void) {
  clearInterval(timer);
  const from = el?.volume ?? 0, t0 = performance.now(), ms = to > from ? 2600 : 700;
  timer = window.setInterval(() => {
    if (!el) return clearInterval(timer);
    const u = Math.min(1, (performance.now() - t0) / ms);
    el.volume = from + (to - from) * u;
    if (u < 1) return;
    clearInterval(timer);
    then?.();
  }, 40);
}
function settle() {
  if (!begun || !el) return;
  const a = el;
  if (!sound.get() || document.hidden) return a.paused ? undefined : fade(0, () => a.pause());
  // Refused, say by a power saver: the next click tries again.
  if (a.paused) void a.play().catch(() => { begun = false; });
  fade(low ? FULL * 0.3 : FULL);
}

export const music = {
  /** Call this while handling a click or a key. */
  begin() {
    if (begun || !sound.get()) return;
    // Nearly two megabytes: not on a metered or a very slow line.
    const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (line?.saveData || /2g/.test(line?.effectiveType ?? "")) return;
    begun = true;
    if (!el) {
      // On iPhones: keep to the silent switch, and do not stop what the visitor is listening to.
      try { (navigator as Navigator & { audioSession?: { type: string } }).audioSession!.type = "ambient"; } catch {}
      el = new Audio("/journey/sound/music.mp3");
      el.loop = true;
      el.volume = 0;
      el.dataset.music = "";
    }
    settle();
  },
  settle,
  /** Steps back behind something louder. */
  soft(v: boolean) { if (v !== low) { low = v; settle(); } },
  /** For the tests. */
  playing: () => !!el && !el.paused,
};
