import { asset } from "@/lib/asset";
import type { Bank, Cue, CueOptions, Place } from "./sound";
import { allHere } from "./traffic";

/*
 * Every sound of the walk, worked out from noise and decaying tones, but for the
 * flight, whose half minute was put together ahead of time (scripts/sound). A sound comes in a few variants, so that ten steps in a row
 * are ten steps and not one step ten times.
 */
const RATE = 32000;
type Take = (rnd: () => number) => Float32Array;

const seeded = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const make = (seconds: number) => new Float32Array(Math.round(seconds * RATE));

/** A struck body: tones that die away. [Hz, level, seconds to fall to a third] */
function ring(out: Float32Array, at: number, tones: [number, number, number][], rnd: () => number, loose = 0.03) {
  const from = Math.round(at * RATE);
  for (const [hz, a, d] of tones) {
    const w = (hz * (1 + (rnd() - 0.5) * loose) * 2 * Math.PI) / RATE, k = Math.exp(-1 / (d * RATE));
    let e = a;
    for (let i = from, t = 0; i < out.length && e > a * 0.0015; i++, t++, e *= k) out[i] += Math.sin(w * t) * e;
  }
}
/** Noise between two frequencies whose level follows `env(0..1)`. */
function hiss(out: Float32Array, at: number, len: number, lo: number, hi: number, level: number, env: (u: number) => number, rnd: () => number) {
  const from = Math.round(at * RATE), n = Math.round(len * RATE);
  const a = 1 - Math.exp((-2 * Math.PI * hi) / RATE), b = 1 - Math.exp((-2 * Math.PI * lo) / RATE);
  let l1 = 0, l2 = 0, h1 = 0, h2 = 0;
  for (let i = 0; i < n && from + i < out.length; i++) {
    const x = rnd() * 2 - 1;
    l1 += a * (x - l1); l2 += a * (l1 - l2); h1 += b * (l2 - h1); h2 += b * (l2 - h1 - h2);
    out[from + i] += (l2 - h1 - h2) * level * env(i / n);
  }
}
/** Many tiny crackles: gravel, leaves, a crumbling block. */
function grains(out: Float32Array, at: number, len: number, count: number, lo: number, hi: number, level: number, rnd: () => number, shape = (u: number) => 1 - u) {
  for (let i = 0; i < count; i++) {
    const u = rnd();
    hiss(out, at + u * len, 0.004 + rnd() * 0.018, lo * (0.7 + rnd() * 0.6), hi * (0.7 + rnd() * 0.6), level * shape(u) * (0.3 + rnd()), (v) => (1 - v) * (1 - v), rnd);
  }
}
const drop = (p: number) => (u: number) => Math.pow(1 - u, p);
const swell = (peak: number, p = 2) => (u: number) => (u < peak ? Math.sin((u / peak) * Math.PI * 0.5) : Math.pow(1 - (u - peak) / (1 - peak), p));

const click = (out: Float32Array, at: number, deep: number, level: number, r: () => number) => {
  hiss(out, at, 0.006, 1800, 9000, 1.5 * level, drop(3), r);
  ring(out, at, [[190 * deep, 0.5 * level, 0.016], [420 * deep, 0.42 * level, 0.013], [1150 * deep, 0.26 * level, 0.008], [2700 * deep, 0.16 * level, 0.005]], r, 0.12);
};
const step = (low: number, body: number, grit: [number, number, number, number], r: () => number) => {
  const o = make(0.32);
  // Heel, then the ball of the foot.
  for (const [t, k] of [[0, 1], [0.075 + r() * 0.03, 0.62]] as const) {
    ring(o, t, [[low, 0.75 * k * body, 0.028], [low * 1.9, 0.3 * k * body, 0.016]], r, 0.2);
    hiss(o, t, 0.05, 90, 700, 0.8 * k * body, drop(2.5), r);
    grains(o, t, 0.07, Math.round(grit[0] * k), grit[1], grit[2], grit[3] * k, r);
  }
  return o;
};

/** Level, share sent to the echo, and how it is made. */
const TAKES: Record<Cue, [number, number, Take]> = {
  key: [0.85, 0.12, (r) => { const o = make(0.26), d = 0.8 + r() * 0.35; click(o, 0, d, 1, r); click(o, 0.012 + r() * 0.006, d * 1.5, 0.5, r); click(o, 0.085 + r() * 0.03, d * 1.25, 0.38, r); return o; }],
  dig: [0.5, 0.12, (r) => { const o = make(0.26); ring(o, 0, [[120, 0.8, 0.03], [230, 0.3, 0.02]], r, 0.2); hiss(o, 0, 0.09, 200, 2600, 1.1, drop(2.2), r); grains(o, 0.01, 0.13, 22, 900, 5200, 0.9, r); return o; }],
  break: [0.4, 0.25, (r) => { const o = make(0.75); ring(o, 0, [[82, 1, 0.07], [150, 0.5, 0.04]], r, 0.2); hiss(o, 0, 0.22, 120, 2400, 1.4, drop(2), r); grains(o, 0.02, 0.55, 80, 700, 6000, 1, r, (u) => (1 - u) ** 2); return o; }],
  tear: [0.8, 0.12, (r) => { const o = make(0.7); hiss(o, 0, 0.5, 1500, 7500, 0.5, swell(0.18), r); grains(o, 0, 0.6, 130, 1800, 9000, 0.75, r, swell(0.2)); return o; }],
  dial: [0.7, 0.14, (r) => { const o = make(0.5); for (const t of [0, 0.055]) ring(o, t, [[310, 0.6, 0.018], [880, 0.4, 0.012], [2100, 0.25, 0.006]], r, 0.1); hiss(o, 0.05, 0.4, 500, 8000, 0.42, (u) => Math.pow(1 - u, 1.3) * (0.55 + 0.45 * Math.sin(u * 160)), r); return o; }],
  tune: [0.46, 0.35, (r) => {
    const o = make(1.5);
    hiss(o, 0, 0.55, 600, 7000, 0.5, drop(1.6), r);
    // The whistle of a set finding its station, landing on a fifth.
    let ph = 0;
    for (let i = 0; i < 0.45 * RATE; i++) { const u = i / (0.45 * RATE); ph += (2 * Math.PI * (2300 - 1712 * Math.pow(u, 0.5))) / RATE; o[i] += Math.sin(ph) * 0.12 * Math.sin(u * Math.PI); }
    ring(o, 0.42, [[587, 0.36, 0.3], [880, 0.26, 0.36], [1175, 0.12, 0.22]], r, 0.002);
    return o;
  }],
  grass: [0.36, 0.02, (r) => { const o = step(85, 0.6, [16, 1600, 7000, 0.7], r); hiss(o, 0, 0.2, 1400, 6500, 0.35, swell(0.3), r); return o; }],
  stone: [0.34, 0.12, (r) => step(105, 0.9, [12, 1500, 6000, 0.55], r)],
  wood: [0.3, 0.14, (r) => { const o = step(98, 1, [4, 900, 3600, 0.3], r); ring(o, 0, [[205, 0.4, 0.03], [330, 0.16, 0.02]], r, 0.1); if (r() < 0.2) { let ph = 0; for (let i = 0; i < 0.12 * RATE; i++) { const u = i / (0.12 * RATE); ph += (2 * Math.PI * (420 + 90 * u)) / RATE; o[i + 2500] += (((ph / Math.PI) % 2) - 1) * 0.028 * Math.sin(u * Math.PI); } } return o; }],
  carpet: [0.32, 0.02, (r) => step(78, 0.8, [3, 500, 1800, 0.2], r)],
  switch: [0.55, 0.12, (r) => { const o = make(0.16); click(o, 0, 1.3, 0.9, r); click(o, 0.026, 1.8, 0.6, r); return o; }],
  roll: [0.36, 0.1, (r) => { const o = make(1.5); ring(o, 0, [[92, 0.9, 0.05], [260, 0.3, 0.03]], r, 0.1); hiss(o, 0.03, 1.4, 60, 420, 1.5, (u) => Math.pow(1 - u, 1.8) * (0.7 + 0.3 * Math.sin(u * 210 * (1 - u * 0.5))), r); grains(o, 0.05, 1.1, 26, 700, 2600, 0.22, r); return o; }],
  cup: [0.34, 0.3, (r) => { const o = make(0.6); for (const [t, k] of [[0, 1], [0.11 + r() * 0.05, 0.4]] as const) ring(o, t, [[2140, 0.4 * k, 0.07], [3480, 0.28 * k, 0.05], [5230, 0.16 * k, 0.03], [1210, 0.12 * k, 0.03]], r, 0.05); return o; }],
  china: [0.34, 0.35, (r) => { const o = make(1.5); ring(o, 0, [[1460, 0.4, 0.3], [2390, 0.3, 0.22], [3720, 0.18, 0.14], [5480, 0.1, 0.07]], r, 0.03); return o; }],
  leaves: [0.8, 0.06, (r) => { const o = make(0.8); hiss(o, 0, 0.7, 1800, 8000, 0.35, (u) => swell(0.25)(u) * (0.6 + 0.4 * Math.sin(u * 34)), r); grains(o, 0, 0.7, 60, 2200, 9000, 0.5, r, swell(0.25)); return o; }],
  paper: [0.5, 0.06, (r) => { const o = make(0.34); hiss(o, 0, 0.26, 900, 8500, 0.8, (u) => swell(0.35, 1.5)(u) * (0.75 + 0.25 * Math.sin(u * 90)), r); hiss(o, 0.2, 0.05, 300, 4000, 0.8, drop(3), r); return o; }],
  open: [0.36, 0.2, (r) => { const o = make(0.42); hiss(o, 0, 0.36, 250, 2600, 0.9, swell(0.55), r); ring(o, 0.2, [[523, 0.14, 0.09], [784, 0.1, 0.1]], r, 0.002); return o; }],
  close: [0.36, 0.15, (r) => { const o = make(0.34); hiss(o, 0, 0.3, 200, 1900, 0.9, swell(0.2), r); ring(o, 0.03, [[392, 0.12, 0.07]], r, 0.002); return o; }],
  door: [0.36, 0.6, (r) => { const o = make(2); hiss(o, 0, 1.5, 300, 3600, 0.7, swell(0.4), r); [392, 523, 659, 784, 1047].forEach((hz, i) => ring(o, 0.05 + i * 0.085, [[hz, 0.16, 0.38], [hz * 2.01, 0.05, 0.2]], r, 0.002)); return o; }],
  yes: [0.5, 0.45, (r) => {
    const o = make(1.7);
    click(o, 0, 0.55, 1.2, r);
    // Power coming up, then the shutters running apart.
    let ph = 0;
    for (let i = 0; i < 1.1 * RATE; i++) { const u = i / (1.1 * RATE); ph += (2 * Math.PI * (46 + 150 * u * u)) / RATE; o[i] += (Math.sin(ph) + 0.35 * Math.sin(ph * 2.02) + 0.2 * Math.sin(ph * 3.01)) * 0.4 * Math.sin(Math.min(1, u * 3) * Math.PI * 0.5) * Math.pow(1 - u, 1.2); }
    hiss(o, 0.24, 0.85, 160, 3000, 0.9, swell(0.3, 2.4), r);
    ring(o, 0.95, [[70, 0.8, 0.09], [140, 0.3, 0.05]], r, 0.05);
    return o;
  }],
  type: [0.34, 0.04, (r) => { const o = make(0.09); click(o, 0, 1.2 + r() * 0.5, 0.7, r); return o; }],
  // A handle, a bolt, and a heavy leaf that turns on its hinges.
  latch: [0.5, 0.16, (r) => {
    const o = make(1.5);
    for (const [t, k] of [[0, 0.7], [0.11, 1]] as const) { ring(o, t, [[640, 0.3 * k, 0.02], [1480, 0.26 * k, 0.015], [3120, 0.16 * k, 0.009], [185, 0.5 * k, 0.03]], r, 0.06); hiss(o, t, 0.012, 1200, 7000, 0.7 * k, drop(2), r); }
    // Wood sticks and slips: short knocks that come faster as it swings.
    for (let t = 0.26; t < 1.15; ) { const u = (t - 0.26) / 0.9, k = Math.sin(Math.PI * Math.min(1, u * 1.1)) * (0.4 + r() * 0.6); ring(o, t, [[430 + 160 * u, 0.050 * k, 0.012], [905 + 240 * u, 0.040 * k, 0.009], [1720, 0.018 * k, 0.006]], r, 0.02); t += 0.021 - 0.009 * u + r() * 0.004; }
    hiss(o, 0.24, 1.1, 90, 420, 0.5, swell(0.5), r);
    return o;
  }],
  // The open air comes in through the gap: wind over concrete, a small turbine somewhere.
  outside: [0.3, 0.05, (r) => { const o = make(2.6); hiss(o, 0, 2.6, 110, 620, 1.2, swell(0.78, 1), r); hiss(o, 0.1, 2.4, 900, 6200, 0.2, swell(0.78, 1), r); let p = 0; for (let i = 0; i < 2.5 * RATE; i++) { p += (2 * Math.PI * 392) / RATE; o[i] += (Math.sin(p) + 0.5 * Math.sin(p * 2)) * 0.02 * swell(0.78, 1)(i / (2.5 * RATE)); } return o; }],
  cross: [0.5, 0.5, (r) => { const o = make(1.6); hiss(o, 0, 1.4, 180, 1700, 1, swell(0.45), r); hiss(o, 0.2, 1, 1200, 6000, 0.25, swell(0.5), r); return o; }],
};
/** For the tests: one take of a sound, as it would be played. */
export const take = (name: Cue, v = 0) => TAKES[name][2](seeded(name.length * 7919 + name.charCodeAt(0) * 131 + v * 104729 + 5)).map((x) => x * TAKES[name][0]);
export const CUES = Object.keys(TAKES) as Cue[];

const VARIANTS: Partial<Record<Cue, number>> = { key: 6, type: 4, grass: 5, stone: 5, wood: 6, carpet: 4, dig: 3, dial: 2, paper: 3, cup: 2 };

/** The very end is faded, so that nothing stops with a tick. */
const played = (name: Cue, v: number) => {
  const d = TAKES[name][2](seeded(name.length * 7919 + name.charCodeAt(0) * 131 + v * 104729 + 5)), f = Math.min(400, d.length >> 2);
  for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  return [d];
};
/** A short echo for both ears. Unlike a sound it has to be at the context's own rate. */
const echoes = (rate: number) => {
  const n = Math.round(1.1 * rate), r = seeded(77);
  return [0, 1].map(() => { const d = new Float32Array(n); let l = 0; for (let i = 0; i < n; i++) { l += 0.35 * (r() * 2 - 1 - l); d[i] = l * Math.pow(1 - i / n, 3.2); } return d; });
};
/** Six seconds of wind. The end runs into what comes half a second after the beginning, so it goes round from there. */
const SEAM = 0.5;
const wind = () => {
  const n = 6 * RATE, r = seeded(5);
  return [0, 1].map(() => {
    const d = new Float32Array(n), f = Math.round(SEAM * RATE);
    let p = 0;
    for (let i = 0; i < n; i++) { p = 0.985 * p + 0.12 * (r() * 2 - 1); d[i] = p + (r() * 2 - 1) * 0.05; }
    for (let i = 0; i < f; i++) { const u = i / f; d[n - f + i] = d[n - f + i] * (1 - u) + d[i] * u; }
    return d;
  });
};

/*
 * What the first press needs is worked out before it, a little at a time while
 * the visitor still stands at the entrance: done in the click itself, it would
 * hold up a slow phone for half a second just as the gate should open.
 */
const early = new Map<string, Float32Array[]>(), spent = new Set<string>();
const from = (key: string, work: () => Float32Array[]) => { const had = early.get(key); early.delete(key); spent.add(key); return had ?? work(); };
let warmed = false;
export function warm() {
  if (warmed) return;
  warmed = true;
  const list: [string, () => Float32Array[]][] = [["wind", wind], ["echo48000", () => echoes(48000)], ...(["yes", "cross", "dig", "break"] as Cue[]).map((n): [string, () => Float32Array[]] => [`${n}0`, () => played(n, 0)])];
  const next = () => {
    const x = list.shift();
    if (!x) return;
    // The click may have come first.
    if (!spent.has(x[0])) early.set(x[0], x[1]());
    setTimeout(next, 100);
  };
  setTimeout(next, 100);
}

export function createBank(ctx: AudioContext): Bank {
  const out = ctx.createGain(), all = ctx.createGain(), safe = ctx.createDynamicsCompressor();
  Object.assign(safe.threshold, { value: -10 });
  all.connect(safe).connect(out).connect(ctx.destination);
  out.gain.value = 0;
  // A short echo shared by everything.
  const echo = ctx.createConvolver(), wet = ctx.createGain();
  const filled = (rate: number, data: Float32Array[]) => { const b = ctx.createBuffer(data.length, data[0].length, rate); data.forEach((d, c) => b.getChannelData(c).set(d)); return b; };
  echo.buffer = filled(ctx.sampleRate, from(`echo${ctx.sampleRate}`, () => echoes(ctx.sampleRate)));
  wet.gain.value = 0.5;
  echo.connect(wet).connect(all);

  const made = new Map<string, AudioBuffer>();
  const buffer = (name: Cue, v: number) => {
    const key = name + v, had = made.get(key);
    if (had) return had;
    const b = filled(RATE, from(key, () => played(name, v)));
    made.set(key, b);
    return b;
  };
  // The frequent ones are made ahead, one at a time between frames.
  const ahead: [Cue, number][] = [];
  let idling = false;
  const idle = () => { const x = ahead.shift(); if (!x) { idling = false; return; } buffer(...x); setTimeout(idle, 60); };
  const soon = (wait: number, ...names: Cue[]) => {
    ahead.push(...names.flatMap((n) => Array.from({ length: VARIANTS[n] ?? 1 }, (_, i): [Cue, number] => [n, i])));
    if (!idling) { idling = true; setTimeout(idle, wait); }
  };
  soon(1500, "key", "wood", "stone");

  const last: Partial<Record<Cue, number>> = {};
  let live = 0;
  const play = (name: Cue, { gain = 1, pan = 0, rate = 1 }: CueOptions) => {
    // While the context stands still, everything asked for would wait and then sound at once.
    if (live > (ctx.state === "running" ? 14 : 1)) return;
    const [level, send] = TAKES[name], n = VARIANTS[name] ?? 1;
    let v = Math.floor(Math.random() * n);
    if (n > 1 && v === last[name]) v = (v + 1) % n;
    last[name] = v;
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    s.buffer = buffer(name, v);
    s.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    g.gain.value = level * gain;
    s.connect(g);
    const end: AudioNode = p ? g.connect(p) : g;
    if (p) p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    end.connect(all);
    if (send) { const w = ctx.createGain(); w.gain.value = send; end.connect(w).connect(echo); }
    live++;
    s.onended = () => { live--; g.disconnect(); };
    s.start();
  };

  // ---------- the air of a place ----------
  let noise: AudioBuffer | undefined;
  const hush = () => (noise ??= filled(RATE, from("wind", wind)));
  let now: { stop(): void } | null = null;
  /** Bands of moving air, slow tones, and small things that happen now and then. */
  const AIR: Record<Place, { bands: [number, number, number, number][]; tones: [number, number][]; now?: [number, number, (to: AudioNode) => void] }> = {
    valley: { bands: [[320, 0.5, 0.26, 0.07], [2600, 0.8, 0.05, 0.13]], tones: [], now: [2.2, 7, (to) => bird(to, 2600, 0.05)] },
    city: { bands: [[240, 0.5, 0.24, 0.05], [3400, 0.7, 0.075, 0.11]], tones: [], now: [3, 9, (to) => bird(to, 3300, 0.032)] },
    signal: { bands: [[5200, 0.8, 0.018, 0.4]], tones: [[55, 0.05], [82.6, 0.03], [110.3, 0.022], [164.9, 0.012]], now: [2.5, 6, (to) => spark(to)] },
    corridor: { bands: [[90, 0.6, 0.2, 0.06], [6400, 0.9, 0.012, 0.5]], tones: [[50, 0.055], [75.3, 0.026], [100.4, 0.02], [201, 0.006]], now: [1.8, 4.5, (to) => spark(to)] },
    sky: { bands: [[260, 0.45, 0.30, 0.09], [900, 0.6, 0.11, 0.16], [4200, 0.7, 0.03, 0.21]], tones: [] },
    room: { bands: [[180, 0.5, 0.14, 0.04], [1100, 0.7, 0.018, 0.08]], tones: [[60, 0.006]], now: [6, 16, (to) => bird(to, 3000, 0.012)] },
  };
  const tone = (to: AudioNode, at: number, hz: number, to2: number, len: number, level: number, pan: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    o.frequency.setValueAtTime(hz, at);
    o.frequency.exponentialRampToValueAtTime(to2, at + len);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + len * 0.3);
    g.gain.linearRampToValueAtTime(0, at + len);
    if (p) { p.pan.value = pan; o.connect(g).connect(p).connect(to); } else o.connect(g).connect(to);
    o.start(at);
    o.stop(at + len + 0.02);
  };
  const bird = (to: AudioNode, hz: number, level: number) => {
    const pan = Math.random() * 1.6 - 0.8, n = 2 + Math.floor(Math.random() * 4), base = hz * (0.8 + Math.random() * 0.5), up = Math.random() < 0.5 ? 1.25 : 0.8, gap = 0.09 + Math.random() * 0.09, k = level * (0.4 + Math.random() * 0.6);
    for (let i = 0; i < n; i++) tone(to, ctx.currentTime + 0.05 + i * gap, base * (1 + 0.05 * i), base * up * (1 + 0.05 * i), gap * 0.7, k, pan);
  };
  const spark = (to: AudioNode) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime, len = 0.1 + Math.random() * 0.3;
    s.buffer = hush();
    Object.assign(f, { type: "highpass" });
    f.frequency.value = 3000;
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(to);
    s.start(t, Math.random() * 5, len);
  };
  const air = (place: Place | null) => {
    now?.stop();
    now = null;
    if (!place) return;
    const a = AIR[place], to = ctx.createGain(), nodes: AudioScheduledSourceNode[] = [], t = ctx.currentTime;
    to.gain.setValueAtTime(0, t);
    // Well under the steps: one notices it when it stops.
    to.gain.linearRampToValueAtTime(0.32, t + 2.5);
    to.connect(all);
    for (const [hz, q, level, sway] of a.bands) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain();
      s.buffer = hush();
      s.loop = true;
      s.loopStart = SEAM;
      f.type = "bandpass";
      f.frequency.value = hz;
      f.Q.value = q;
      g.gain.value = level;
      // It comes and goes.
      l.frequency.value = sway;
      d.gain.value = level * 0.45;
      l.connect(d).connect(g.gain);
      s.connect(f).connect(g).connect(to);
      s.start(t, SEAM + Math.random() * 5);
      l.start();
      nodes.push(s, l);
    }
    for (const [hz, level] of a.tones) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz;
      g.gain.value = level;
      o.connect(g).connect(to);
      o.start();
      nodes.push(o);
    }
    let timer = 0;
    const again = () => {
      if (!a.now) return;
      timer = window.setTimeout(() => { if (ctx.state === "running") a.now![2](to); again(); }, (a.now[0] + Math.random() * (a.now[1] - a.now[0])) * 1000);
    };
    again();
    now = {
      stop() {
        clearTimeout(timer);
        const e = ctx.currentTime;
        to.gain.cancelScheduledValues(e);
        // Gone before it had come up: it fades from where it is, not from silence.
        to.gain.setValueAtTime(0.32 * Math.min(1, (e - t) / 2.5), e);
        to.gain.setTargetAtTime(0, e, 0.5);
        for (const x of nodes) x.stop(e + 3);
        setTimeout(() => to.disconnect(), 3500);
      },
    };
  };

  // ---------- the flight ----------
  let track: AudioBuffer | undefined, asked = false, retry = 0, on: { s: AudioBufferSourceNode; g: GainNode; from: number } | null = null, free = false;
  const fetchTrack = () => {
    if (track || asked || performance.now() < retry) return;
    asked = true;
    fetch(asset("/journey/sound/flight.mp3")).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`)))).then((b) => ctx.decodeAudioData(b)).then((b) => (track = b)).catch((err: unknown) => { asked = false; retry = performance.now() + 5000; console.warn("Journey: the flight stays silent", err); });
  };
  const leave = (fade: number) => {
    if (!on) return;
    const { s, g } = on;
    g.gain.setTargetAtTime(0, ctx.currentTime, fade);
    s.stop(ctx.currentTime + fade * 6);
    s.onended = () => g.disconnect();
    on = null;
  };
  const ride = (at: number | null) => {
    if (at === null) { free = false; return leave(0.25); }
    if (!track) return fetchTrack();
    // Once the picture has reached its end the last seconds play out by themselves.
    if (free || ctx.state !== "running" || at >= track.duration - 0.2) return;
    if (on && Math.abs(ctx.currentTime - on.from - at) < 0.3) { if (at >= 23.9) free = true; return; }
    // The first frame, a skip, or a picture that stood still for a moment.
    leave(0.05);
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = track;
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.95, ctx.currentTime + 0.12);
    s.connect(g).connect(all);
    s.start(0, Math.max(0, at));
    on = { s, g, from: ctx.currentTime - at };
  };

  let sleep = 0;
  const level = (on: boolean) => {
    clearTimeout(sleep);
    if (on) void ctx.resume().catch(() => {});
    out.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.06);
    // Switched off, it costs nothing.
    if (!on) sleep = window.setTimeout(() => void ctx.suspend().catch(() => {}), 500);
  };
  let quiet = false, up = false, where: Place | null = null, wish = 0;
  // Asked for after the pictures of the room; whoever is quicker at the gate gets it at once (ride).
  const board = () => { if (where !== "room" || !up) return; if (allHere()) fetchTrack(); else wish = window.setTimeout(board, 1000); };
  // Someone in the workshop may take the gate at any moment. Twelve megabytes unpacked: elsewhere it is let go again.
  const flight = () => {
    if (where === "room" && up) { clearTimeout(wish); wish = window.setTimeout(board, 3000); soon(400, "latch", "outside", "door", "roll"); }
    else if (track && where && where !== "sky" && where !== "room") { track = undefined; asked = false; }
  };
  return {
    play, ride,
    air: (place) => { where = place; air(place); flight(); },
    level: (on) => { up = on; level(on && !quiet); flight(); },
    rest: (q) => { if (q === quiet) return; quiet = q; level(up && !q); },
  };
}
