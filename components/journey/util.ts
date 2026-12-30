import * as THREE from "three";
import type { Cue } from "./sound";
import type { Spot, Stroll } from "./stroll";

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
/** Eye level at the workshop's door, where the star in the globe lets the visitor in. */
export const ROOM_EYE = 1.64;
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

/** A rectangle with round corners. Canvas has one of its own only since 2022 (Safari 16, Chrome 99). */
export function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/**
 * A picture that became a texture is needed only until the graphics chip has
 * its own copy; then it goes. In the workshop alone these first copies would
 * hold more than a hundred megabytes of a phone's memory.
 */
export function handOver<T extends THREE.Texture>(t: T): T {
  const from = t.image as ImageBitmap | HTMLCanvasElement;
  const drop = () => { if ("close" in from) from.close(); else from.width = from.height = 0; };
  t.onUpdate = drop;
  t.addEventListener("dispose", drop);
  return t;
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
  /** One-off drawing into textures right after building, one step per frame. */
  bake?: ((r: THREE.WebGLRenderer) => void)[];
  /** Extra pass before the main one (puddle reflections). */
  prepass?(r: THREE.WebGLRenderer, eye: THREE.PerspectiveCamera): void;
  /** The way itself turns over: aside is then not a matter of left and right. */
  rolls?: boolean;
  /** What a tap on a hidden project sounds like, the last tap, and a step on this ground. */
  sounds?: { tap: Cue; done: Cue; step(x: number, z: number): [Cue, number, number?] };
  /** A tap on the ground itself; true when something there gave way. */
  poke?(x: number, z: number): boolean;
  /** Leaving by the gate: what is seen `s` seconds after the visitor stood at `from`. */
  depart?(s: number, from: Pose, out: Pose): void;
  /** They are back: everything where it was. */
  home?(): void;
  dispose(): void;
}

export interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  /** Vertical field of view in degrees, where it should differ from the usual one. */
  fov?: number;
  /** Leaning to the side, in radians. */
  roll?: number;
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
  /** Local progress window in which it can be tapped and its label shows. */
  window: [number, number];
  /** From how many metres its label shows; from anywhere when left out. */
  near?: number;
  /** One click on it. Returns true when that click revealed the project. */
  hit(): boolean;
  /** Reveal it without the visitor (they walked past, or use a keyboard shortcut). */
  reveal(): void;
  /** Pose for looking straight at the open screen. */
  focus(out: Pose, aspect: number): void;
  /** Scroll the site it shows by so many screenfuls. */
  browse?(by: number): void;
  /** The visitor picks it up (true) or puts it down. */
  engage?(on: boolean): void;
  /** Turn to the i-th thing it holds. */
  show?(i: number): void;
  /** Where someone walking about has to stand to look at or touch it; null when they already are close enough. */
  /** What touching or opening it sounds like. */
  sound?: Cue;
  approach?(from: Stroll, i: number, aspect: number): Spot | null;
}

/**
 * Worlds are built in small steps: each `yield` is a point where the engine may
 * stop for this frame, so building never blocks the page. A yielded promise is
 * waited for.
 */
export type Building<T> = Generator<Promise<unknown> | void, T, void>;

/** Notes what has to be given back once the thing just taken is no longer needed. */
export type Later = (undo: () => void) => void;
/**
 * Runs a building plan that takes things others may use as well, or that go on
 * by themselves: shared pictures, requests. `end` gives everything back, for
 * the finished world to call when it goes; if the plan is dropped half way,
 * because the visitor has turned round, it happens by itself.
 */
export function* lent<T>(plan: (later: Later, end: () => void) => Building<T>): Building<T> {
  const list: (() => void)[] = [], end = () => list.splice(0).forEach((undo) => undo());
  let whole = false;
  try {
    const world = yield* plan((undo) => list.push(undo), end);
    whole = true;
    return world;
  } finally {
    if (!whole) end();
  }
}

/** Sphere around a set of points given as a flat list of indices into `pos`. */
function sphereOf(min: THREE.Vector3, max: THREE.Vector3) {
  const c = min.clone().add(max).multiplyScalar(0.5);
  return new THREE.Sphere(c, c.distanceTo(max));
}

/**
 * Cuts a long mesh into slices along z that share its vertex buffers, so parts
 * behind the visitor or outside the shadow box are skipped by culling.
 */
export function* sliced(mesh: THREE.Mesh, span: number): Building<THREE.Group> {
  const src = mesh.geometry;
  const pos = src.attributes.position;
  const index = src.index?.array;
  const n = index ? index.length : pos.count;
  const bins = new Map<number, { i: number[]; min: THREE.Vector3; max: THREE.Vector3 }>();
  const v = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    if (t % 60000 === 0) yield;
    const a = index ? index[t] : t, b = index ? index[t + 1] : t + 1, c = index ? index[t + 2] : t + 2;
    const k = Math.floor((pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 / span);
    let bin = bins.get(k);
    if (!bin) bins.set(k, (bin = { i: [], min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity) }));
    for (const q of [a, b, c]) { bin.i.push(q); v.fromBufferAttribute(pos, q); bin.min.min(v); bin.max.max(v); }
  }
  const out = new THREE.Group();
  // Every walk heads toward -z, so this order draws near things first and hidden pixels are skipped.
  for (const [, b] of [...bins].sort((p, q) => q[0] - p[0])) {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a);
    g.setIndex(b.i);
    g.boundingSphere = sphereOf(b.min, b.max);
    const m = new THREE.Mesh(g, mesh.material);
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.renderOrder = mesh.renderOrder;
    out.add(m);
  }
  return out;
}

/**
 * The same for instances: one mesh per slice of z, sharing the base geometry.
 * Beyond `far.from` metres a simpler shape takes over, or only every `thin`-th
 * instance, each a little larger.
 */
export function* chunked(mesh: THREE.InstancedMesh, span: number, far?: { from: number; geometry?: THREE.BufferGeometry; thin?: number }): Building<THREE.Group> {
  const src = mesh.geometry;
  const mat = mesh.instanceMatrix.array;
  const bins = new Map<number, number[]>();
  for (let i = 0; i < mesh.count; i++) {
    const k = Math.floor(mat[i * 16 + 14] / span);
    const b = bins.get(k);
    if (b) b.push(i); else bins.set(k, [i]);
  }
  const base = Object.entries(src.attributes);
  const out = new THREE.Group();
  const m4 = new THREE.Matrix4();
  const make = (from: THREE.BufferGeometry, ids: number[], size = 1) => {
    const grow = new THREE.Vector3(size, size, size);
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(from.attributes)) if (!(a instanceof THREE.InstancedBufferAttribute)) g.setAttribute(name, a);
    for (const [name, a] of base) if (a instanceof THREE.InstancedBufferAttribute) {
      const d = new Float32Array(ids.length * a.itemSize);
      ids.forEach((id, j) => { for (let c = 0; c < a.itemSize; c++) d[j * a.itemSize + c] = a.array[id * a.itemSize + c]; });
      g.setAttribute(name, new THREE.InstancedBufferAttribute(d, a.itemSize));
    }
    if (from.index) g.setIndex(from.index);
    const m = new THREE.InstancedMesh(g, mesh.material, ids.length);
    ids.forEach((id, j) => {
      m.setMatrixAt(j, m4.fromArray(mat, id * 16).scale(grow));
      if (mesh.instanceColor) { m.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 3), 3); for (let c = 0; c < 3; c++) m.instanceColor.array[j * 3 + c] = mesh.instanceColor.array[id * 3 + c]; }
    });
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.layers.mask = mesh.layers.mask;
    m.renderOrder = mesh.renderOrder;
    m.computeBoundingSphere();
    return m;
  };
  for (const [k, ids] of [...bins].sort((p, q) => q[0] - p[0])) {
    yield;
    ids.sort((p, q) => mat[q * 16 + 14] - mat[p * 16 + 14]);
    const near = make(src, ids);
    if (!far) { out.add(near); continue; }
    const lod = new THREE.LOD();
    const z = (k + 0.5) * span;
    lod.position.z = z;
    for (const [m, d] of [[near, 0], [make(far.geometry ?? src, far.thin ? ids.filter((_, i) => i % far.thin! === 0) : ids, far.thin ? Math.sqrt(far.thin) * 0.92 : 1), far.from]] as const) { m.position.z = -z; lod.addLevel(m, d, 0.06); }
    out.add(lod);
  }
  return out;
}
