import { sound } from "@/components/journey/sound";
import { asset } from "@/lib/asset";

/*
 * One quiet piece behind the whole site. It begins with the visitor's first
 * click or key, because browsers allow no earlier; the speaker button switches
 * it off together with everything else, and it goes on from page to page.
 * The file itself is as quiet as it should be heard: on an iPhone only the
 * owner's own buttons change the volume. There it cannot fade or step back, so
 * it pauses instead.
 */
const FULL = 1;
let el: HTMLAudioElement | null = null, begun = false, low = false, timer = 0, locked = false, busy = false, later = 0;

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
  if (!sound.get() || document.hidden || (locked && low)) return a.paused ? undefined : locked ? a.pause() : fade(0, () => a.pause());
  // Refused, say by a power saver: the next click tries again, with a new element where this one never got its file.
  if (a.paused) void a.play().catch(() => { begun = false; if (a.error && el === a) el = null; });
  fade(low ? FULL * 0.3 : FULL);
}

function make() {
  clearTimeout(later);
  later = 0;
  // On iPhones: keep to the silent switch, and do not stop what the visitor is listening to.
  try { (navigator as Navigator & { audioSession?: { type: string } }).audioSession!.type = "ambient"; } catch {}
  const a = (el ??= new Audio(asset("/journey/sound/music.mp3")));
  a.loop = true;
  a.volume = 0;
  a.dataset.music = "";
  setTimeout(() => { locked = a.volume === 1; }, 20);
  settle();
}

export const music = {
  /** Call this while handling a click or a key. */
  begin() {
    // Begun but standing still: a call or another app has stopped it.
    if ((begun && !el?.paused) || !sound.get()) return;
    // More than a megabyte: not on a metered or a very slow line, and on a slow one after the pictures of the first worlds.
    const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection, pace = line?.effectiveType ?? "";
    if (line?.saveData || /2g/.test(pace)) return;
    begun = true;
    if (el) return settle();
    // Safari, which tells nothing about the line, lets it begin only in this very moment, so nothing else may wait.
    if (pace === "3g" || (busy && (line?.downlink ?? 10) < 5)) later = window.setTimeout(make, 20_000); else make();
  },
  /** The walk is fetching its first worlds: on a slow line those go first. */
  behind(v: boolean) { busy = v; if (!v && later) make(); },
  settle,
  /** Steps back behind something louder. */
  soft(v: boolean) { if (v !== low) { low = v; settle(); } },
  /** For the tests. */
  playing: () => !!el && !el.paused,
};
