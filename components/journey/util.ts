import * as THREE from "three";

/** Small seeded PRNG (mulberry32), so every visitor walks through the same world. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Value noise, 0..1. */
export function noise2(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.7;
  }
  return s / n;
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent smoothing toward a target. */
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));
/** Overshooting ease for things that pop out. */
export const backOut = (t: number) => {
  const c = 1.9;
  const x = clamp(t) - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
};

export function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d", { willReadFrequently: true })! };
}

/** Every world implements this; the engine owns the renderer, the scroll position and the post pass. */
export interface World {
  scene: THREE.Scene;
  /** Camera pose at local progress t (0..1), before head-bob and pointer look. */
  pose(t: number, out: Pose): void;
  update(ctx: Frame): void;
  /** Colour grade for the final pass. */
  grade: Grade;
  /** World-space sun position for light shafts, when the world has one. */
  sun?: THREE.Vector3;
  screens: ScreenHandle[];
  /** Sky used to light reflective surfaces; the engine turns it into an environment map. */
  envFrom?: THREE.Object3D;
  envIntensity?: number;
  /** Extra pass before the main one (puddle reflections). */
  prepass?(r: THREE.WebGLRenderer, eye: THREE.PerspectiveCamera): void;
  dispose(): void;
}

export interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

export interface Frame {
  t: number;
  time: number;
  dt: number;
  camera: THREE.PerspectiveCamera;
  active: boolean;
  /** Pointer in NDC. */
  pointer: THREE.Vector2;
}

export interface Grade {
  lift: THREE.Color;
  gain: THREE.Color;
  saturation: number;
  contrast: number;
  exposure: number;
  vignette: number;
  grain: number;
  bloom: number;
  rays: number;
  crt: number;
  ao: number;
}

export interface ScreenHandle {
  slug: string;
  /** Thing the visitor clicks. */
  target: THREE.Object3D;
  /** Where the floating label points. */
  anchor: THREE.Vector3;
  /** 0 = hidden inside its block / ivy, 1 = open. */
  found: boolean;
  /** Local progress window in which the label shows. */
  window: [number, number];
  /** One click on it. Returns true when that click revealed the project. */
  hit(): boolean;
  /** Reveal it without the visitor (they walked past, or use a keyboard shortcut). */
  reveal(): void;
  /** Pose for looking straight at the open screen. */
  focus(out: Pose, aspect: number): void;
}
