/*
 * The one place that decides whether the site makes a sound. Worlds and the
 * page call `cue(…)`; nothing happens until the visitor has pressed something
 * (browsers insist on that) and as long as sound is switched off. The sounds
 * themselves are made in soundBank.ts, which only then is loaded.
 */
export type Cue =
  | "key" | "dig" | "break" | "tear" | "dial" | "tune" | "grass" | "stone" | "wood" | "carpet"
  | "switch" | "roll" | "cup" | "china" | "leaves" | "paper" | "open" | "close" | "door" | "yes" | "type" | "cross" | "latch" | "outside";
export interface CueOptions {
  /** 0..1, on top of the sound's own level. */
  gain?: number;
  /** -1 left .. 1 right. */
  pan?: number;
  /** Playback speed: below 1 deeper and longer. */
  rate?: number;
}
export type Place = "valley" | "city" | "signal" | "corridor" | "room" | "sky";
export interface Bank {
  play(name: Cue, o: CueOptions): void;
  /** The air of a place; null for silence. */
  air(place: Place | null): void;
  level(on: boolean): void;
  rest(quiet: boolean): void;
  /** The flight's own track, kept in step with its picture; null: not flying (any more). */
  ride(at: number | null): void;
}

const KEY = "sound";
let on = true, read = false, bank: Bank | null = null, asked = false, place: Place | null = null, hidden = false;
/** The page's one audio context, and whether the visitor is out of the walk: then it rests. */
let ctx: AudioContext | null = null, out = true;
const heard = new Set<() => void>();
const load = () => {
  if (read || typeof window === "undefined") return;
  read = true;
  try { on = localStorage.getItem(KEY) !== "off"; } catch {}
  // The choice is one for all tabs of the site.
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    on = e.newValue !== "off";
    bank?.level(on && !out);
    heard.forEach((f) => f());
  });
};

export const sound = {
  /** For useSyncExternalStore. The server and the first paint say "on". */
  subscribe(f: () => void) { load(); heard.add(f); return () => { heard.delete(f); }; },
  get: () => { load(); return on; },
  server: () => true,
  set(v: boolean) {
    load();
    on = v;
    try { localStorage.setItem(KEY, v ? "on" : "off"); } catch {}
    if (v && !out) sound.wake();
    bank?.level(v && !out);
    heard.forEach((f) => f());
  },
  /** Fetch the bank ahead of the first press, and let it work out what that press will need. */
  prepare() { load(); if (on && !bank) void import("./soundBank").then((m) => m.warm()).catch(() => {}); },
  /** For the walk, while it handles a click or a key: only then may a page begin to sound. */
  wake() {
    load();
    out = false;
    if (!on || typeof window === "undefined") return;
    // A call, an alarm or another app has taken the sound away, and nobody gives it back unasked: the next press does.
    if (asked) { if (bank && ctx && !hidden && ctx.state !== "running") void ctx.resume().catch(() => {}); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    asked = true;
    let c: AudioContext;
    try { c = ctx ??= new Ctx({ latencyHint: "interactive" }); } catch { return; }
    void c.resume().catch(() => {});
    import("./soundBank").then((m) => {
      bank = m.createBank(c);
      bank.level(on && !out);
      bank.rest(hidden);
      bank.air(place);
      early.splice(0).forEach(([n, o, t]) => { if (performance.now() - t < 600) cue(n, o); });
    }).catch((err: unknown) => { asked = false; console.warn("Journey: no sound", err); });
  },
  /** Where the visitor is. */
  at(p: Place | null) {
    if (p && out) { out = false; bank?.level(on); }
    if (p === place) return;
    place = p;
    bank?.air(p);
  },
  /** Out of the walk altogether: nothing sounds, and nothing keeps the audio hardware awake. */
  leave() { sound.at(null); out = true; bank?.level(false); },
  /** On the flight, at this second of it. Called on every frame. */
  ride(at: number | null) { bank?.ride(at); },
  /** The tab is in the background. */
  rest(quiet: boolean) { hidden = quiet; bank?.rest(quiet); },
};
/** What was asked for while the bank was still on its way. */
const early: [Cue, CueOptions, number][] = [];

export function cue(name: Cue, o: CueOptions = {}) {
  if (!on || hidden) return;
  if (bank) bank.play(name, o);
  else if (asked && early.length < 4) early.push([name, o, performance.now()]);
}
