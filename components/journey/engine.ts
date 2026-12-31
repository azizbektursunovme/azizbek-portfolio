import * as THREE from "three";
import { Post } from "./post";
import { Crossing, opening, zoom, type Opening } from "./crossing";
import { Governor } from "./governor";
import type { Quality } from "./quality";
import { lens, nextTexture, roomLens, screenOptions } from "./screens";
import { clamp, damp, lerp, smooth, type Building, type Frame, type Grade, type Pose, type ScreenHandle, type World } from "./util";
import { ARRIVED, FLIGHT, TAKEOFF } from "./flight";
import { cue, sound, type Cue } from "./sound";
import { allHere } from "./traffic";
import type { Stroll } from "./stroll";
import type { PortalInfo } from "./voxelWorld";

/*
 * Owns the renderer, the walk and the visitor's input. Worlds are laid end to
 * end; while a portal is in view the next world is rendered through it with a
 * matching camera, so crossing over is seamless.
 *
 * Nothing here may block the page: worlds are built, compiled and uploaded in
 * short steps between frames, and the visitor is only let into one that is
 * completely ready.
 */
export interface Stop {
  build(): Building<JourneyWorld>;
  /** Share of the scroll track; 0 for the one that is reached by aeroplane, after all others. */
  length: number;
  /** Weighs next to nothing in memory, so it may be there besides the others (plan()). */
  light?: boolean;
}
export type JourneyWorld = World & { portal?: PortalInfo; shake?: () => number; setHover?: (slug: string | null) => void; /** A world to walk about in once the scroll has brought the visitor inside. */ stroll?: Stroll };

export interface LabelState {
  /** Out of the picture to the left (-1) or right (1), though near enough to open. */
  aside: number;
  slug: string;
  x: number;
  y: number;
  show: boolean;
  found: boolean;
  /** The pointer is on the thing itself. */
  hover: boolean;
}
export interface EngineEvents {
  onWorld(i: number): void;
  onLabels(l: LabelState[]): void;
  onReady(): void;
  /** A world stands, new: what is hidden in it is hidden again unless it had been found. */
  onBuilt(slugs: string[]): void;
  onFound(slug: string): void;
  /** The visitor has walked up to something that only reacts, and touched it. */
  onTouch(slug: string): void;
  /** `sample`: which of the things it holds was tapped. */
  onOpen(slug: string, sample: number): void;
  onProgress(world: number, t: number): void;
  /** The visitor can (or can no longer) walk about freely. */
  onRoam(on: boolean): void;
  /** In the chair, or up from it. */
  onSeat(on: boolean): void;
  /** On the way out by aeroplane: to the gate, on board, arrived; or back on the ground. */
  onFly(stage: Flown): void;
  /** The visitor is waiting at a world that is still being built. */
  onWait(waiting: boolean): void;
  /** Everything is turned down and it is still slow. `hopeless` means a frame takes a quarter of a second. */
  onSlow(hopeless: boolean): void;
  /** The browser took the graphics context away. */
  onLost(): void;
  /** A world could not be built. */
  onFail(err: unknown): void;
}
export type Flown = "no" | "gate" | "up" | "there";
/** What the gate sounds like, and when; everything after it is one track. */
const GATE: [number, Cue][] = [[TAKEOFF.hold - 0.12, "latch"], [TAKEOFF.hold + 0.12, "outside"]];
/** As long as there is nothing behind the door, one stands before it, and nothing is heard yet. */
const BEFORE = TAKEOFF.hold - 0.13;
/** i: the world it raises, or -1 for clearing one away. */
interface Job { i: number; steps: Building<void>; waiting: boolean }
interface Slot { world?: JourneyWorld; env?: THREE.WebGLRenderTarget; job?: Job; ready: boolean }

const mkPose = (): Pose => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() });

/** Lets the browser handle input and paint before the next step. */
const breathe = (ms = 0) => new Promise<void>((done) => {
  if (ms) return void setTimeout(done, ms);
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); done(); };
  c.port2.postMessage(0);
});

/** Hands every buffer, texture and program below `root` back to the graphics card, a few objects per step. */
function* freeing(root: THREE.Object3D): Building<void> {
  const all: THREE.Object3D[] = [];
  root.traverse((o) => void all.push(o));
  let n = 0;
  for (const o of all) {
    if (++n % 12 === 0) yield;
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    (o as THREE.DirectionalLight).shadow?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      for (const v of [...Object.values(x), ...Object.values((x as THREE.ShaderMaterial).uniforms ?? {}).map((u) => u?.value)]) if (v instanceof THREE.Texture && !v.isRenderTargetTexture && !v.userData.shared) v.dispose();
      x.dispose();
    }
  }
}
/** The picture of what the sun sees. Only its depth is ever read, so its colours get one byte a pixel instead of the four that three.js gives them. */
function lightMap(s: THREE.DirectionalLightShadow) {
  const { x, y } = s.mapSize;
  s.map = new THREE.WebGLRenderTarget(x, y, { format: THREE.RedFormat });
  s.map.depthTexture = Object.assign(new THREE.DepthTexture(x, y, THREE.UnsignedIntType), { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  s.camera.updateProjectionMatrix();
}
function drain(steps: Building<void>) { while (!steps.next().done); }

const UP = new THREE.Vector3(0, 1, 0);
/** How far one may look aside from the way, radians. */
const ASIDE = 1.15;
/** Width to height below which a window counts as an upright phone. */
const NARROW = 0.8;

interface Drawn { id: number; groupOrder: number; renderOrder: number; z: number; material: THREE.Material }
/** How far away something is, in five stretches, metres. */
const stretch = (z: number) => (z < 4 ? 0 : z < 10 ? 1 : z < 22 ? 2 : z < 48 ? 3 : 4);
/**
 * What stands nearer is drawn first, so that nothing is worked out only to be
 * hidden a moment later. Within one stretch everything of one material comes in
 * a row, because changing materials costs too. The picture is the same.
 */
const nearFirst = (a: Drawn, b: Drawn) =>
  a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || stretch(a.z) - stretch(b.z) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

export class Engine {
  private r: THREE.WebGLRenderer;
  private post: Post;
  /** The star that opens from one world into the next. */
  private star = new Crossing();
  private cam = new THREE.PerspectiveCamera(60, 1, 0.05, 420);
  private cam2 = new THREE.PerspectiveCamera(60, 1, 0.05, 420);
  /** How far the lens has opened for the workshop, 0..1. */
  private wide = 0;
  private slots: Slot[];
  private queue: Job[] = [];
  /** How often the files of a world got lost on the way. */
  private missed: number[] = [];
  private gov = new Governor(0.1);
  private css = { w: 0, h: 0 };
  /** Frames to leave out of the judgement: after a resize, a pause or a big upload. */
  private settle = 0;
  private ahead = false;
  private gate = 0;
  private hopTo: number | null = null;
  private waiting = false;
  private picked = 0;
  /** Which part of the picked thing the pointer is on. */
  private sample = 0;
  private recent = new Float32Array(120);
  private seen = 0;
  private uploaded = 0;
  private canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  private starts: number[] = [];
  private total: number;
  private target = 0;
  private at = 0;
  private world = -1;
  /** When they came into it. */
  private came = 0;
  private pointer = new THREE.Vector2();
  /** Set while the visitor steers. */
  private roaming: Stroll | null = null;
  private seated = false;
  /** Set from the moment the flight is asked for. `on`: on foot, through the gate; otherwise it waits for the sky and goes there at once. */
  private flight: { up: boolean; on: boolean; s: number; from: Pose; said: Flown; home: boolean; skip?: boolean } | null = null;
  /** How many worlds lie on the scroll track, and which one is the sky (-1: none). */
  private track: number;
  private sky: number;
  /** Whether the sky was built for an upright phone. */
  private cut = false;
  private dragging = false;
  private trail: { t: number; x: number }[] = [];
  private look = new THREE.Vector2();
  private hoverSlug: string | null = null;
  private focused: ScreenHandle | null = null;
  private focusK = 0;
  /** On the way from one opened screen to the next: where it began, and how far along it is. */
  private from = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: undefined as number | undefined, roll: 0 };
  private swap = 1;
  /** Looking aside while walking, in radians to the left: as it is, and as the finger wants it. */
  private pan = 0;
  /** Where the walk itself has them stand and look, whatever they are looking at. */
  private way = { pos: new THREE.Vector3(), look: new THREE.Vector3(0, 0, -1) };
  private panTo = 0;
  private focusPose = mkPose();
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  /** Which step this is, and when the last one sounded. */
  private beat = 0;
  private stepped = -1;
  /** Built and waiting behind the entrance. */
  private held = false;
  private gone = false;
  /** Frames in a row that ended in an error. */
  private failed = 0;
  private live = false;
  private tone?: Grade;
  private dpr = 1;
  /** Nothing on the way for a moment: the picture is drawn as fine as the screen can show it. */
  private still = false;
  private busy = 0;
  /** Pixels drawn then per pixel shown, and the frame times that is judged by. */
  private rest = 0;
  /** Pixels drawn while anything moves. */
  private move = 0;
  private restMs: number[] = [];
  private ray = new THREE.Raycaster();
  private entered = 0;
  private walk = 0;
  private mid = new THREE.Vector3();
  /** Projects already out of their hiding places. */
  readonly opened = new Set<string>();

  /**
   * insist: the visitor asked for the walk, so a slow device is no reason to stop.
   * still: less motion wanted, so no head-bob, shake or flash. opened: projects found earlier.
   */
  constructor(readonly el: HTMLCanvasElement, private stops: Stop[], private ev: EngineEvents, readonly q: Quality, private o: { insist?: boolean; still?: boolean; hold?: boolean; opened?: string[]; key?: string } = {}) {
    o.opened?.forEach((s) => this.opened.add(s));
    this.slots = stops.map(() => ({ ready: false }));
    this.r = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: "high-performance", stencil: false });
    this.r.toneMapping = THREE.NoToneMapping;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.info.autoReset = false;
    this.r.setOpaqueSort(nearFirst);
    // Asking for compile logs makes the page wait for every single shader.
    this.r.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    screenOptions.small = !q.fullScreens || this.r.capabilities.maxTextureSize < 8192;
    screenOptions.tiny = !!q.lite;
    screenOptions.close = !q.lite &&  this.r.capabilities.maxTextureSize >= 8192 && window.innerWidth * Math.min(2, window.devicePixelRatio || 1) > 1000;
    el.addEventListener("webglcontextlost", this.lost);
    // Everything is drawn into a picture with more range than the screen has. A chip that cannot do that would show nothing at all.
    const gl = this.r.getContext() as WebGL2RenderingContext, able = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null;
    if (!able) throw new Error("Journey: this chip cannot draw the walk");
    this.post = new Post(this.r, { ...q, samples: Math.min(q.samples, able[0] ?? 0) });
    if (q.lite) { this.gov.level = Governor.LEVELS; this.gov.scale = 0.8; this.post.effects = { ao: false, rays: false, bloom: false }; }
    // Drawn once where nobody sees it: its programs are there when the first gate comes up.
    { const s = new THREE.Scene(); s.add(this.star.group); this.post.warm(s, this.cam); s.remove(this.star.group); }
    this.cam.layers.enable(1);
    this.cam2.layers.enable(1);
    let s = 0;
    for (const st of stops) { this.starts.push(s); s += st.length; }
    this.total = s;
    this.sky = stops.findIndex((x) => !x.length);
    this.track = this.sky < 0 ? stops.length : this.sky;
  }

  // ---------- building worlds ----------

  private indexAt(at: number) {
    let i = 0;
    while (i < this.track - 1 && at >= this.starts[i + 1]) i++;
    return i;
  }

  /** Everything a world needs before it may be shown, in steps short enough to fit between frames. */
  private *raise(i: number): Building<void> {
    performance.mark(`journey:raise:${i}`);
    const w = yield* this.stops[i].build();
    const slot = this.slots[i];
    slot.world = w;
    performance.mark(`journey:built:${i}`);
    yield;
    if (w.envFrom) {
      const pm = new THREE.PMREMGenerator(this.r);
      const sc = new THREE.Scene();
      sc.add(w.envFrom);
      slot.env = pm.fromScene(sc, 0.02, 0.1, 500);
      w.scene.environment = slot.env.texture;
      w.scene.environmentIntensity = w.envIntensity ?? 1;
      pm.dispose();
      drain(freeing(sc));
      yield;
    }
    for (const step of w.bake ?? []) { step(this.r); yield; }
    for (const s of w.screens) if (this.opened.has(s.slug)) s.reveal();
    const lights: THREE.DirectionalLight[] = [];
    const drawn: THREE.Mesh[] = [];
    w.scene.traverse((o) => {
      const l = o as THREE.DirectionalLight;
      if (l.isLight) { lights.push(l); if (l.shadow) l.shadow.autoUpdate = false; }
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) drawn.push(m);
    });
    // Programs depend on the target they draw into, so they are compiled
    // against the HDR one; compiled for the screen they would all be thrown away.
    const seen = new Set<string>();
    const waits: Promise<unknown>[] = [];
    for (const m of drawn) {
      const key = `${(m.material as THREE.Material).uuid}${(m as THREE.InstancedMesh).isInstancedMesh ? ((m as THREE.InstancedMesh).instanceColor ? 2 : 1) : 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      this.r.setRenderTarget(this.post.main);
      waits.push(this.r.compileAsync(m, this.cam, w.scene).catch(() => {}));
      this.r.setRenderTarget(null);
      yield;
    }
    yield Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 25_000))]);
    performance.mark(`journey:compiled:${i}`);
    // Draw it all once where nobody sees it: buffers, textures and shadow map
    // reach the graphics card now, not on the frame the visitor steps in.
    const at = mkPose();
    w.pose(0, at);
    this.cam2.copy(this.cam, false);
    this.cam2.position.copy(at.pos);
    this.cam2.lookAt(at.look);
    this.cam2.updateMatrixWorld();
    w.update({ t: 0, time: this.time, dt: 0.001, camera: this.cam2, active: false, pointer: this.pointer });
    w.scene.updateMatrixWorld(true);
    const holder = new THREE.Scene();
    Object.assign(holder, { fog: w.scene.fog, environment: w.scene.environment, environmentIntensity: w.scene.environmentIntensity, matrixWorldAutoUpdate: false });
    const eye = this.cam2.clone();
    for (let k = 0; k < drawn.length; k += 8) {
      const part = drawn.slice(k, k + 8).map((m) => ({ m, v: m.visible, c: m.frustumCulled }));
      for (const p of part) { p.m.visible = true; p.m.frustumCulled = false; }
      holder.children = [...lights, ...part.map((p) => p.m)];
      this.post.warm(holder, eye);
      for (const p of part) { p.m.visible = p.v; p.m.frustumCulled = p.c; }
      yield;
    }
    holder.children = [];
    for (const l of lights) if (l.castShadow && l.shadow) { lightMap(l.shadow); l.shadow.needsUpdate = true; }
    this.r.shadowMap.needsUpdate = true;
    this.post.warm(w.scene, eye);
    yield;
    w.prepass?.(this.r, eye);
    performance.mark(`journey:warm:${i}`);
  }

  /** Queue a world; `soon` puts it ahead of the rest. */
  private want(i: number, soon = false) {
    const slot = this.slots[i];
    if (!slot || slot.ready) return;
    if (!slot.job) {
      if (i === this.sky) this.cut = this.upright;
      this.queue.push((slot.job = { i, steps: this.raise(i), waiting: false }));
    }
    if (soon && this.queue[0] !== slot.job) this.queue = [slot.job, ...this.queue.filter((j) => j !== slot.job)];
  }

  /** Work on the queue for about `budget` ms. Returns how long it really took. */
  private pump(budget: number) {
    const t0 = performance.now();
    let spent = 0;
    while (spent < budget) {
      const j = this.queue.find((q) => !q.waiting);
      if (!j) break;
      let step: IteratorResult<Promise<unknown> | void, void>;
      try {
        step = j.steps.next();
      } catch (err) {
        // The aeroplane is an extra: without it the walk goes on, and later it is tried again.
        if (this.running && j.i === this.sky) {
          console.warn("Journey: the last world could not be built", err);
          this.queue = this.queue.filter((q) => q !== j);
          setTimeout(() => { if (this.slots[j.i].job === j) this.drop(j.i); }, 10_000);
          break;
        }
        this.queue = [];
        if (!this.running) throw err;
        this.ev.onFail(err);
        break;
      }
      const { value, done } = step;
      if (done) {
        this.queue = this.queue.filter((q) => q !== j);
        if (j.i < 0) continue;
        this.slots[j.i].job = undefined;
        this.slots[j.i].ready = true;
        this.missed[j.i] = 0;
        this.ev.onBuilt(this.slots[j.i].world!.screens.map((s) => s.slug));
      } else if (value) {
        j.waiting = true;
        value.then(
          () => (j.waiting = false),
          // Most likely a dropped connection: forget the attempt, and let plan() ask again in a while; in a longer one each time.
          () => {
            // Called off by the visitor turning round: nothing was lost.
            if (this.slots[j.i]?.job !== j) return;
            j.steps.return();
            const n = (this.missed[j.i] = (this.missed[j.i] ?? 0) + 1);
            setTimeout(() => { if (this.slots[j.i]?.job === j) { this.queue = this.queue.filter((q) => q !== j); this.slots[j.i] = { ready: false }; } }, [3, 3, 6, 12][n - 1] * 1000 || 30_000);
          },
        );
      }
      spent = performance.now() - t0;
    }
    return spent;
  }

  /**
   * Which worlds should be in memory. Phones hold two: this one and the one the visitor is heading for. One that weighs
   * next to nothing comes on top of these, and the world behind it is built before the visitor sets foot in it, or it
   * would be built under way, where every halt is seen.
   */
  private plan(i: number, t: number) {
    // Somebody is waiting for this one: asked for again when its files got lost on the way.
    const due = this.hopTo ?? (this.flight && !this.flight.up ? this.sky : null);
    if (due !== null && !this.slots[due].job) this.want(due, true);
    if (i === this.sky) {
      // Up here only the way back is kept, and nothing is built before the flight is over.
      const back = this.indexAt(this.at);
      if (!this.q.keepAll) this.slots.forEach((_, k) => k !== i && k !== back && this.drop(k));
      if (this.flight?.home || t >= 1) this.want(back, true);
      return;
    }
    const last = i === this.track - 1;
    if (!this.q.keepAll) {
      if (t > 0.25) this.ahead = true;
      else if (t < 0.15) this.ahead = false;
      const way = this.ahead && i + 1 < this.track ? 1 : i > 0 ? -1 : 1, near = this.stops[i].light ? [i + 1, i - 1] : [i + way];
      // Well inside the last one the aeroplane is next, which needs that room itself.
      if (this.stops[i + way]?.light && !(last && this.ahead)) near.push(i + 2 * way);
      this.slots.forEach((_, k) => k !== i && !near.includes(k) && k !== this.hopTo && (k !== this.sky || (!last && !this.flight)) && this.drop(k));
      for (const k of near) if (k >= 0 && k < this.track) this.want(k);
    } else for (const k of [i + 1, i - 1, i + 2, i - 2]) if (k < this.track) this.want(k);
    // The aeroplane has one cut of its pictures for upright phones and one for all other windows.
    if (this.sky > 0 && this.cut !== this.upright && (!this.flight || (!this.flight.up && !this.slots[this.sky].ready))) this.drop(this.sky);
    // It comes last, after everything the visitor has before them.
    if (this.sky > 0 && (this.flight || (last && t > 0.5 && this.later()))) this.want(this.sky);
  }

  /** The pictures of the place itself are here. They are asked for in the first moments, one per frame. */
  private later() { const s = this.time - this.came; return (s > 2 && allHere()) || s > 25; }

  private drop(i: number) {
    const slot = this.slots[i];
    if (!slot.job && !slot.world) return;
    this.queue = this.queue.filter((j) => j !== slot.job);
    // Half built: what it has borrowed or asked for goes back.
    if (slot.job && !slot.world) slot.job.steps.return();
    this.slots[i] = { ready: false };
    // First in the queue: its memory is wanted for the next world.
    if (slot.world) this.queue.unshift({ i: -1, steps: this.clear(slot.world, slot.env), waiting: false });
  }
  private *clear(w: JourneyWorld, env?: THREE.WebGLRenderTarget): Building<void> {
    w.dispose();
    env?.dispose();
    yield;
    yield* freeing(w.scene);
  }

  /**
   * Builds the world the visitor is standing in (after Back that need not be
   * the first), then tries real frames behind the veil until the picture runs
   * smoothly. Throws if this device cannot carry it at all.
   */
  async start(progress = 0) {
    this.setProgress(progress);
    this.jump();
    this.resize();
    const first = this.indexAt(this.at);
    for (let asked = 0; !this.slots[first].ready; ) {
      // Forgotten because one of its files got lost: it is asked for again, a few times.
      if (!this.slots[first].job) {
        if (++asked > 4) throw Object.assign(new Error("Journey: the first world does not arrive"), { name: "ChunkLoadError" });
        this.want(first, true);
      }
      this.pump(40);
      await breathe(this.queue[0]?.waiting ? 8 : 0);
      if (this.gone) return;
    }
    let until = performance.now() + 700;
    let last = 0, calm = 0;
    // Six frames at least: with fewer there is no verdict on the very devices this is for.
    for (let n = 0; (n < 6 || performance.now() < until) && calm < 6; n++) {
      const now = await new Promise<number>(requestAnimationFrame);
      if (this.gone) return;
      if (document.hidden) break;
      this.frame(now, 0.016);
      const ms = now - last;
      last = now;
      if (n < 2) continue;
      calm = ms < 23 ? calm + 1 : 0;
      const v = this.gov.sample(ms, true);
      if (v === "lower" || v === "raise") { this.apply(); n = 0; if (ms > 120) until = performance.now() + 1600; }
      else if (v === "stuck" && !this.o.insist) throw new Error("Journey: too slow for this device");
    }
    this.gov.reset();
    this.running = this.live = true;
    this.settle = 3;
    this.last = performance.now();
    // Behind the entrance nothing is drawn; the time goes into the worlds further on.
    this.held = !!this.o.hold;
    if (this.held) this.plan(first, this.local(first));
    this.raf = requestAnimationFrame(this.tick);
    this.ev.onReady();
  }
  /** The visitor has said yes: from here on the walk is drawn, beginning with the glide in. */
  enter() {
    if (!this.held) return;
    this.held = false;
    this.entered = 0;
    this.last = performance.now();
    this.settle = 3;
    this.gov.reset();
  }

  /** Take up the governor's latest verdict. */
  private apply() {
    const { level } = this.gov;
    this.post.effects = { ao: level < 1, rays: level < 1, bloom: level < 3 && !this.q.lite };
    this.settle = 3;
    this.resize();
  }

  /** The canvas size on the page; only layout changes call for a new measurement. */
  measure() {
    this.css = { w: this.el.clientWidth, h: this.el.clientHeight };
    this.resize();
  }
  private resize() {
    if (!this.css.w) this.css = { w: this.el.clientWidth, h: this.el.clientHeight };
    const { w, h } = this.css;
    if (!w || !h) return;
    // The canvas has the screen's own pixels; only what is drawn into it varies.
    const out = Math.min(window.devicePixelRatio || 1, this.q.dpr), W = Math.round(w * out), H = Math.round(h * out);
    if (this.el.width !== W || this.el.height !== H) {
      this.r.setPixelRatio(1);
      this.r.setSize(W, H, false);
    }
    const full = Math.min(this.q.maxPixels, W * H);
    // In a small window even the least still leaves something to give.
    this.gov.floor = Math.min(1, Math.min(w * h * 0.75, Math.max(this.q.minPixels, w * h * 0.4)) / full);
    this.move = full * Math.max(this.gov.floor, this.gov.scale);
    // A picture that is quick enough while moving may be twice as fine at rest without a halt; more would be one on a slow device.
    const pixels = Math.max(this.move, this.still ? Math.min(this.q.maxPixels * 1.2, W * H * this.rest, 2 * this.move) : 0);
    this.dpr = Math.sqrt(pixels / (w * h));
    this.post.size(Math.round(w * this.dpr), Math.round(h * this.dpr), W, H);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  setProgress(p: number) { this.target = clamp(p) * this.total; }
  jump() { this.at = this.target; }
  /** Hop to the current scroll position behind a flash, for the world buttons. Waits here until that world is ready. */
  warp() {
    const i = this.indexAt(this.target);
    if (!this.slots[i].ready) { this.hopTo = i; this.want(i, true); return; }
    this.hopTo = null;
    this.jump();
    this.post.flash = this.o.still ? 0 : 1;
    this.tone = undefined;
  }
  /** The page has changed hands, after Back for instance: the new one is told where the visitor stands. */
  listen(ev: EngineEvents) {
    this.ev = ev;
    if (this.world < 0) return;
    ev.onWorld(this.world);
    ev.onRoam(!!this.roaming);
    ev.onSeat(this.seated);
  }
  /** What it was built for; another language needs another walk. */
  get key() { return this.o.key ?? ""; }
  private lost = (e: Event) => {
    e.preventDefault();
    if (this.gone) return;
    this.setPaused(true);
    this.ev.onLost();
  };
  setPaused(p: boolean) {
    if (this.gone || p === !this.running) return;
    this.running = !p;
    if (this.running) { this.last = performance.now(); this.settle = 3; this.gov.reset(); this.raf = requestAnimationFrame(this.tick); }
    else cancelAnimationFrame(this.raf);
  }
  // ---------- away by aeroplane ----------

  /** To the gate, out and on board. From anywhere but the workshop it goes straight up. */
  fly() {
    // On the way down, and changed their mind.
    if (this.flight?.up) this.flight.home = false;
    if (this.sky < 0 || this.flight) return;
    this.close();
    // Where they were just going no longer matters.
    this.roaming?.halt();
    this.hopTo = null;
    const on = !this.o.still && !!this.roaming && !!this.slots[this.world]?.world?.depart;
    const from = { pos: this.cam.position.clone(), look: this.cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(5).add(this.cam.position) };
    this.flight = { up: false, on, s: 0, from, said: "no", home: false };
    // A finger leaves no pointer behind for the head to lean after.
    if (!this.canHover) this.pointer.set(0, 0);
    this.want(this.sky, true);
    this.say("gate");
  }
  /** Straight to the last picture. */
  hurry() {
    const f = this.flight;
    if (!f) return;
    if (f.up) { f.s = Math.max(f.s, FLIGHT * ARRIVED); this.post.flash = this.o.still ? 0 : 0.7; }
    else { f.on = false; f.skip = true; }
  }
  /** Down again, to wherever the page is scrolled to. Stays up until that world is ready. */
  land() {
    if (!this.flight) return;
    if (this.flight.up) { this.flight.home = true; return this.jump(); }
    // Thought better of it on the way to the gate: nobody has left yet.
    this.slots.forEach((s) => s.world?.home?.());
    this.flight = null;
    this.ev.onFly("no");
    this.warp();
  }
  get flying() { return !!this.flight; }
  private say(stage: Flown) { if (this.flight && this.flight.said !== stage) { this.flight.said = stage; this.ev.onFly(stage); } }
  private pass(dt: number) {
    const f = this.flight;
    if (!f) return;
    const back = this.indexAt(this.at);
    if (f.home && this.slots[back].ready) {
      // All of them: whoever walks on from the first world must not find the gate still open.
      this.slots.forEach((s) => s.world?.home?.());
      this.flight = null;
      sound.ride(null);
      this.post.flash = this.o.still ? 0 : 1;
      this.tone = undefined;
      // Coming down from the clouds is a change of worlds, which has this sound already.
      if (this.world !== this.sky) cue("cross");
      return this.ev.onFly("no");
    }
    if (f.up) {
      f.s = Math.min(FLIGHT, f.s + dt);
      if (!this.o.still) sound.ride(f.s);
      return this.say(f.s >= FLIGHT * ARRIVED ? "there" : "up");
    }
    const ready = this.slots[this.sky].ready, was = f.s;
    if (f.on) {
      // The door stays shut until there is something behind it.
      f.s = Math.min(f.s + dt, ready ? Infinity : BEFORE);
      for (const [at, name] of GATE) if (was < at && f.s >= at) cue(name);
      if (f.s < TAKEOFF.out) return;
    } else if (!ready) return;
    if (!f.on) this.post.flash = this.o.still ? 0 : 1;
    f.up = true;
    f.s = this.o.still ? FLIGHT : f.skip ? FLIGHT * ARRIVED : 0;
    this.say(this.o.still ? "there" : "up");
  }

  setPointer(x: number, y: number) { this.pointer.set(x, y); }

  private handle(slug: string) { return this.slots.flatMap((s) => s.world?.screens ?? []).find((s) => s.slug === slug); }

  /** One tap on a project: crack it, or open it once it is out. */
  hit(slug: string, sample = 0) {
    const s = this.handle(slug);
    if (!s || this.flight) return;
    const touch = () => {
      if (s.found) return this.open(slug, sample);
      const done = s.hit(), says = this.slots[this.world]?.world?.sounds;
      if (s.sound) cue(s.sound); else if (says) cue(done ? says.done : says.tap);
      if (done) this.found(slug);
      this.ev.onTouch(slug);
    };
    // Someone on their feet has to go there first.
    const to = this.roaming && s.approach?.(this.roaming, sample, this.cam.aspect);
    if (to && !this.o.still) return this.roaming!.go(to, touch);
    if (to) this.roaming!.place(to);
    touch();
  }
  open(slug: string, sample = 0) {
    const s = this.handle(slug);
    if (!s) return;
    if (!s.found) { s.reveal(); this.found(slug); }
    // Also while the last one is still being left: from wherever the eyes are by now.
    if (this.focused !== s && (this.focused || this.focusK > 0.002)) {
      this.focused?.engage?.(false);
      this.from = this.view();
      this.swap = this.o.still ? 1 : 0;
    } else this.swap = 1;
    this.focused = s;
    // Whatever they were on the way to, and whatever is held to walk: it ends here.
    this.roaming?.halt();
    this.roaming?.letGo();
    // The page has let go of a finger that was still turning the head, so nobody else would end the drag.
    this.dragging = false;
    this.trail = [];
    cue(s.sound ?? "open");
    s.engage?.(true);
    s.show?.(sample);
    this.ev.onOpen(slug, sample);
  }
  /** Where on the walk one stands before this screen, as a share of it; null when that is where they are. */
  stand(slug: string): number | null {
    const i = this.slots.findIndex((s) => s.world?.screens.some((x) => x.slug === slug)), s = this.handle(slug);
    if (i < 0 || !s) return null;
    const [a, b] = s.window, t = this.local(i);
    if (i === this.world && t > a + 0.01 && t < b - 0.04) return null;
    return (this.starts[i] + lerp(a, b, 0.5) * this.stops[i].length) / this.total;
  }
  private view() { const { pos, look, fov, roll = 0 } = this.focusPose; return { pos: pos.clone(), look: look.clone(), fov, roll }; }
  /** Turn the open thing to its i-th sample. */
  show(i: number) {
    const s = this.focused;
    if (!s) return;
    const from = this.view();
    s.show?.(i);
    // The next poster hangs beside this one: the eyes go over to it.
    s.focus(this.focusPose, this.cam.aspect);
    if (!this.o.still && this.focusPose.pos.distanceTo(from.pos) > 0.05) { this.from = from; this.swap = 0; }
    cue(s.sound === "paper" ? "paper" : "type");
  }
  close() {
    if (this.focused) cue("close");
    // Back on the way, still turned to what they were looking at.
    if (this.focused && !this.roaming && !this.slots[this.world]?.world?.stroll && !this.slots[this.world]?.world?.rolls) this.pan = this.panTo = clamp(this.bearing(this.focused), -ASIDE, ASIDE);
    this.focused?.engage?.(false);
    this.focused = null;
  }
  private found(slug: string) { this.opened.add(slug); this.ev.onFound(slug); }

  private pick(): string | null {
    const w = this.slots[this.world]?.world;
    if (!w || this.focused) return null;
    this.ray.setFromCamera(this.pointer, this.cam);
    this.ray.far = 60;
    const t = this.local(this.world);
    // What one sits on is out of reach (`near` is 0): its hit box would catch every tap on the floor.
    const list = w.screens.filter((s) => s.near !== 0 && t > s.window[0] && t < s.window[1] + 0.08).map((s) => s.target);
    const hit = this.ray.intersectObjects(list, true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    this.sample = (o?.userData.sample as number) ?? 0;
    while (o && !o.userData.slug) o = o.parent;
    return (o?.userData.slug as string) ?? null;
  }
  click(x: number, y: number) {
    this.setPointer(x, y);
    const slug = this.pick();
    if (slug) this.hit(slug, this.sample);
    else if (this.roaming) {
      const p = this.ground();
      if (p && this.o.still) this.roaming.place(p);
      else if (p) this.roaming.go(p);
    } else if (!this.focused) {
      const p = this.ground();
      if (p) this.slots[this.world]?.world?.poke?.(p.x, p.z);
    }
    // A finger leaves no pointer behind for the head to lean after.
    if (!this.canHover) this.pointer.set(0, 0);
    return slug;
  }

  // ---------- walking about ----------

  /** Where the pointer's ray meets the floor. */
  private ground() {
    this.ray.setFromCamera(this.pointer, this.cam);
    const { origin: o, direction: d } = this.ray.ray;
    if (d.y > -0.06) return null;
    const k = -o.y / d.y;
    return { x: o.x + d.x * k, z: o.z + d.z * k };
  }
  /** Turn by a drag of so many CSS pixels; the room follows the pointer, a little ahead of it so that one sweep reaches the next wall. */
  drag(dx: number, dy: number) {
    const s = this.roaming;
    if (!s || this.focused) return;
    this.dragging = true;
    const k = ((this.cam.fov * Math.PI) / 180 / Math.max(1, this.css.h)) * (this.css.w < this.css.h ? 2.4 : 1.4);
    s.drag(dx * k, dy * k);
    const t = performance.now();
    this.trail.push({ t, x: dx * k });
    while (this.trail[0].t < t - 90) this.trail.shift();
  }
  endDrag() {
    if (!this.dragging) return;
    this.dragging = false;
    const t = performance.now(), last = this.trail.filter((p) => p.t > t - 90);
    this.trail = [];
    if (last.length > 1) this.roaming?.release(last.reduce((a, p) => a + p.x, 0) / Math.max(0.03, (t - last[0].t) / 1000));
  }
  /** Looks aside while walking; the picture follows the finger. */
  sweep(dx: number) {
    if (this.roaming || this.focused || this.flight) return;
    this.dragging = true;
    const wide = 2 * Math.atan(Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.aspect);
    // As far as the outermost site that can be opened from here, and a little beyond; where there is none, a glance.
    let left = 0, right = 0;
    const w = this.slots[this.world]?.world, t = this.local(this.world);
    if (!w?.rolls) for (const s of w?.screens ?? []) if (t > s.window[0] && t < s.window[1]) { const a = this.bearing(s); left = Math.max(left, a + 0.08); right = Math.min(right, a - 0.08); }
    if (!left && !right) { left = 0.4; right = -0.4; }
    this.panTo = clamp(this.panTo + (dx / Math.max(1, this.css.w)) * wide * 1.5, Math.max(-ASIDE, right), Math.min(ASIDE, left));
  }
  /** Turns to a screen that is out of the picture. */
  face(slug: string) {
    const s = this.handle(slug);
    if (!s || this.roaming || this.focused || this.slots[this.world]?.world?.rolls) return;
    this.panTo = clamp(this.bearing(s), -ASIDE, ASIDE);
  }
  /** How far aside of the way ahead a screen stands, radians to the left. */
  private bearing(s: ScreenHandle) {
    const { pos, look } = this.way, off = Math.atan2(pos.x - s.anchor.x, pos.z - s.anchor.z) - Math.atan2(pos.x - look.x, pos.z - look.z);
    return Math.atan2(Math.sin(off), Math.cos(off));
  }
  /** Wheel in CSS pixels. True when it was a step in the room, so the page must not scroll. */
  wheel(dy: number) { return !!this.roaming && !this.focused && this.roaming.wheel(clamp(dy, -240, 240) * 0.0045); }
  walkKey(code: string, down: boolean) { return !!this.roaming && (!this.focused || !down) && this.roaming.key(code, down); }
  /** Scroll the site on the open screen, in screenfuls. */
  browse(by: number) { this.focused?.browse?.(by); }
  /** Out of the chair. */
  rise() { this.roaming?.rise(); }
  stick(x: number, y: number) { if (!this.focused || (!x && !y)) this.roaming?.stick(x, y); }
  letGo() { this.roaming?.letGo(); this.endDrag(); }

  private get upright() { return this.css.w / this.css.h < NARROW; }
  private local(i: number) { return clamp((this.at - this.starts[i]) / this.stops[i].length); }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    if (this.q.gap && now - this.last < this.q.gap) return;
    if (this.held) this.last = now;
    else try { this.frame(now); this.failed = 0; } catch (err) {
      // One bad frame may pass; a picture that never comes back must not stay frozen.
      if (++this.failed < 60) throw err;
      return this.ev.onFail(err);
    }
    // The page may have taken it down in answer to that frame.
    if (this.gone) return;
    // Pictures first, one at a time; then whatever is left of the frame goes to the next world.
    if (++this.uploaded > 3) {
      const t = nextTexture();
      if (t) { this.r.initTexture(t); this.uploaded = 0; this.settle = Math.max(this.settle, 1); return; }
    }
    if (!this.queue.length) return;
    const still = Math.abs(this.target - this.at) < 0.002;
    if (this.pump(this.held || this.waiting || this.hopTo !== null ? 14 : still ? 8 : 4) > 10) this.settle = Math.max(this.settle, 1);
  };

  /**
   * How far the walk may go now. At a world that is not ready the visitor
   * stands a few steps before the closed gate; the page itself never stops.
   */
  private reach(goal: number) {
    const i = this.indexAt(this.at);
    const next = this.starts[i + 1], from = this.starts[i];
    // Past the last world on the way there is only the aeroplane, and nobody has to wait for that.
    if (i + 1 < this.track && goal >= next && !this.slots[i + 1].ready) { this.want(i + 1, true); return Math.max(this.at, next - 0.05 * this.stops[i].length); }
    if (i > 0 && goal < from && !this.slots[i - 1].ready) { this.want(i - 1, true); return from; }
    return goal;
  }

  /** Render one frame; also used by the test harness with a fixed time step. */
  frame(now: number, fixed?: number) {
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = fixed ?? Math.min(0.05, Math.max(0.001, raw));
    this.time += dt;
    this.entered = Math.min(1, this.entered + dt / 2.6);
    if (!fixed && raw < 3) {
      this.recent[this.seen++ % this.recent.length] = raw * 1000;
      if (this.settle > 0) this.settle--;
      else if (this.still) {
        // Standing still, half the frame rate is a fair price for a sharp picture; less than that is not.
        if (this.restMs.push(raw * 1000) >= 10) {
          const m = this.restMs.sort((a, b) => a - b)[5];
          this.restMs = [];
          // By what is really drawn: on a large canvas the budget may be less than the share asked for.
          const all = this.el.width * this.el.height, drawn = (this.dpr * this.dpr * this.css.w * this.css.h) / all;
          if (m > 45 && drawn > (this.move / all) * 1.02) { this.rest = drawn * (m > 120 ? 0.4 : 0.72); this.settle = 2; this.resize(); }
        }
      } else {
        const v = this.gov.sample(raw * 1000);
        if (v === "lower" || v === "raise") this.apply();
        else if (v) {
          this.ev.onSlow(v === "stuck" && !this.o.insist);
          // The page may have taken this walk down in answer.
          if (this.gone) return;
        }
      }
    }

    // Sound does not wait for a slow picture, so the flight goes by the clock.
    this.pass(fixed ?? clamp(raw, 0.001, 0.25));
    const air = this.flight;
    const before = this.at;
    const goal = this.hopTo !== null || air ? this.at : this.reach(this.target);
    if (!this.focused) this.at = damp(this.at, goal, 4.2, dt);
    // Not from under the site they have opened in the meantime: once it is closed.
    if (this.hopTo !== null && !this.focused && this.slots[this.hopTo].ready) this.warp();
    const held = this.hopTo !== null || (!!air && (air.home || (!air.up && !this.slots[this.sky].ready && (!air.on || air.s >= BEFORE)))) || (!air && goal !== this.target && Math.abs(goal - this.at) < 0.02);
    if (held !== this.waiting) this.ev.onWait((this.waiting = held));
    this.walk += Math.abs(this.at - before) * 46;
    const i = air?.up ? this.sky : this.indexAt(this.at);
    if (i !== this.world) {
      this.world = i;
      this.came = this.time;
      this.pan = this.panTo = 0;
      // What was being looked at stays behind in the other world.
      if (!this.focused) this.focusK = 0;
      this.rest = this.q.over;
      this.gov.newScene();
      this.ev.onWorld(i);
    }
    const w = this.slots[i].world!;
    const t = air?.up ? air.s / FLIGHT : this.local(i);
    const roam = !air && w.stroll && t > 0.97 && this.target > this.total - 0.004 ? w.stroll : null;
    if (roam !== this.roaming) {
      this.letGo();
      this.roaming?.stop();
      this.roaming = roam;
      this.el.style.touchAction = roam ? "none" : "";
      this.ev.onRoam(!!roam);
    }
    roam?.update(dt);
    const seated = !!roam?.seated;
    if (seated !== this.seated) { this.seated = seated; this.ev.onSeat(seated); }
    // ---- feet ----
    const beat = roam ? Math.floor(roam.stride * 2) : Math.floor((this.walk * 2.2) / (Math.PI * 2));
    if (beat !== this.beat) {
      this.beat = beat;
      if (w.sounds && this.time - this.stepped > 0.2 && (roam ? roam.speed > 0.25 : this.entered > 0.5)) {
        this.stepped = this.time;
        const [name, gain, rate] = w.sounds.step(this.cam.position.x, this.cam.position.z);
        cue(name, { gain: gain * (roam ? 0.45 + 0.4 * Math.min(1.5, roam.speed / 1.4) : 0.8), rate, pan: beat % 2 ? 0.14 : -0.14 });
      }
    }
    this.plan(i, t);
    this.ev.onProgress(i, t);

    // --- camera ---
    this.look.x = damp(this.look.x, this.pointer.x, 4, dt);
    this.look.y = damp(this.look.y, this.pointer.y, 4, dt);
    const pose = mkPose();
    if (air?.on && !air.up && w.depart) w.depart(air.s, air.from, pose);
    else w.pose(t, pose);
    this.way.pos.copy(pose.pos);
    this.way.look.copy(pose.look);
    const ease = 1 - Math.pow(1 - this.entered, 3);
    if (i === 0 && !this.o.still) { pose.pos.z += (1 - ease) * 7; pose.pos.y += (1 - ease) * 3.2; }
    this.focusK = damp(this.focusK, this.focused ? 1 : 0, 3.4, dt);
    if (this.focused) {
      this.focusPose.fov = this.focusPose.roll = undefined;
      this.focused.focus(this.focusPose, this.cam.aspect);
      if (this.swap < 1) {
        // From one screen to the next: the farther, the longer, but never a wait.
        const { pos, look, fov } = this.focusPose, d = this.from.pos.distanceTo(pos);
        this.swap = Math.min(1, this.swap + dt / clamp(d / 24, 0.7, 1.7));
        const e = smooth(0, 1, this.swap);
        pos.lerpVectors(this.from.pos, pos.clone(), e);
        look.lerpVectors(this.from.look, look.clone(), e);
        if (fov !== undefined && this.from.fov !== undefined) this.focusPose.fov = lerp(this.from.fov, fov, e);
        this.focusPose.roll = lerp(this.from.roll, this.focusPose.roll ?? 0, e);
      }
    }
    // Walking on turns the eyes back to the way.
    this.panTo *= Math.exp(-Math.abs(this.at - before) * 7);
    this.pan = damp(this.pan, this.panTo, 10, dt);
    const k = this.focusK < 0.002 ? 0 : smooth(0, 1, this.focusK);
    const free = 1 - k;
    // Near a threshold the head goes still, so both sides of the portal line up.
    const calm = free * (1 - smooth(0.93, 0.995, t) * (w.portal ? 1 : 0)) * (i ? smooth(0, 0.05, t) : 1);
    // Where the visitor turns by hand, the head does not lean after the pointer as well.
    const lean = w.stroll ? 0 : air?.up ? calm * lerp(1, 0.3, smooth(0.5, 0.7, t)) : calm;
    pose.pos.lerp(this.focusPose.pos, k);
    pose.look.lerp(this.focusPose.look, k);
    const sway = this.o.still || w.stroll ? 0 : calm;
    const bob = Math.sin(this.walk * 2.2) * 0.05 * sway;
    this.cam.position.copy(pose.pos);
    this.cam.position.y += bob + Math.sin(this.time * 1.1) * 0.012 * sway;
    this.cam.position.x += Math.cos(this.walk * 1.1) * 0.035 * sway;
    const head = air ? undefined : w.stroll?.head;
    if (head) {
      // The step goes through the whole body; the eyes stay on what they look at.
      const side = new THREE.Vector3().subVectors(pose.look, pose.pos).setY(0).normalize();
      const dx = -side.z * head.x * free, dz = side.x * head.x * free, dy = head.y * free;
      this.cam.position.add(new THREE.Vector3(dx, dy, dz));
      pose.look.add(new THREE.Vector3(dx * 0.6, dy * 0.6, dz * 0.6));
    }
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(pose.look);
    if (!w.stroll && !air?.up && !w.rolls) this.cam.rotateOnWorldAxis(UP, this.pan * calm);
    // It opens on the way in and closes on the way to the aeroplane; after a flash it is as it should be at once.
    const opened = !w.stroll || air?.on ? 0 : this.roaming ? 1 : smooth(0.05, 0.6, t);
    this.wide = this.o.still || this.post.flash > 0.9 ? opened : damp(this.wide, opened, 3, dt);
    const usual = lerp(lens(this.cam.aspect), roomLens(this.cam.aspect), this.wide), fov = lerp(usual, this.focusPose.fov ?? usual, k);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    const sh = this.o.still ? 0 : (w.shake?.() ?? 0) * 0.014;
    // Where the way turns over, everything aside is aside of the visitor, whichever way up they are.
    const roll = lerp(pose.roll ?? 0, this.focusPose.roll ?? 0, k);
    if (roll) this.cam.rotateZ(roll);
    if (w.rolls) this.cam.rotateY(this.pan * calm);
    this.cam.rotateY(-this.look.x * 0.2 * lean - this.look.x * 0.03 * k + Math.sin(this.time * 61) * sh);
    this.cam.rotateX(this.look.y * 0.11 * lean + this.look.y * 0.02 * k + Math.cos(this.time * 53) * sh);
    if (head) { this.cam.rotateX(head.nod * free); this.cam.rotateZ(head.roll * free); }
    this.cam.updateMatrixWorld();

    // --- input feedback ---
    // Hover is only looked up for a mouse, a few times a second.
    const slug = this.dragging ? null : this.canHover && this.time - this.picked > 0.09 ? ((this.picked = this.time), this.pick()) : this.canHover ? this.hoverSlug : null;
    this.hoverSlug = slug;
    // The site's own pointers, app/globals.css; where there are none, the browser's.
    const cursor = this.dragging ? "var(--cur-hold, grabbing)" : slug ? "var(--cur-link, pointer)" : roam ? "var(--cur-grab, grab)" : "";
    if (this.el.style.cursor !== cursor) this.el.style.cursor = cursor;
    if (roam) {
      const g = this.canHover && !this.dragging && !slug && !this.focused ? this.ground() : null;
      roam.spot = g && roam.free(g.x, g.z);
    }
    w.setHover?.(slug);
    // Any movement goes back to the quick picture at once; rest brings the fine one a moment later.
    if (Math.abs(goal - this.at) > 0.0006 || Math.abs(this.focusK - (this.focused ? 1 : 0)) > 0.012 || this.swap < 1 || Math.abs(this.pan - this.panTo) > 0.002 || this.entered < 1 || this.post.flash > 0.03 || roam?.moving || (air && !(air.up && t >= 1))) this.busy = this.time;
    const still = !fixed && this.time - this.busy > 0.3;
    if (still !== this.still) {
      this.still = still;
      this.restMs = [];
      const was = this.dpr;
      this.resize();
      if (this.dpr !== was) this.settle = Math.max(this.settle, 2);
    }
    // Nobody misses the work: anything left closed opens as the visitor walks on.
    for (const s of w.screens) if (!s.found && t > s.window[1] - 0.035) { s.reveal(); this.found(s.slug); if (w.sounds) cue(w.sounds.done, { gain: 0.5 }); }

    const f: Frame = { t, time: this.time, dt, camera: this.cam, active: true, pointer: this.pointer };
    w.update(f);
    this.r.info.reset();

    // --- the world behind the portal ---
    const p = w.portal;
    // The gate stays shut until there is something behind it, then swings open.
    this.gate = this.slots[i + 1]?.ready ? damp(this.gate, 1, 3.5, dt) : 0;
    let through: World | null = null;
    if (p?.star && t > p.from && this.gate > 0.001) through = this.cross(w, this.slots[i + 1].world!, p, t, f);
    if (p && !p.star) p.surface.material.uniforms.uOpen.value *= this.gate;
    if (p && !p.star && t > p.from && this.slots[i + 1]?.ready) {
      const n = this.slots[i + 1].world!;
      const start = mkPose();
      n.pose(0, start);
      this.cam2.copy(this.cam, false);
      this.cam2.position.copy(this.cam.position).sub(p.origin).add(new THREE.Vector3(start.pos.x, 0, start.pos.z));
      this.cam2.updateMatrixWorld();
      n.update({ ...f, t: 0, camera: this.cam2, active: false });
      this.cast(n);
      // Only the part of the screen the opening covers is worth drawing.
      this.window(p.surface);
      this.r.setRenderTarget(this.post.next);
      this.r.render(n.scene, this.cam2);
      const u = p.surface.material.uniforms, { next, main, part } = this.post;
      u.uNext.value = next.texture;
      u.uRes.value.set((main.width * next.width) / part.w, (main.height * next.height) / part.h);
    }
    this.post.flash = damp(this.post.flash, 0, 5, dt);
    if (through) {
      // The star has grown past the picture: only the next world is left, and is drawn as fine as any.
      this.r.setRenderTarget(this.post.main);
      this.r.render(through.scene, this.cam2);
      this.post.render(this.cam2, this.blend(through.grade, dt), through.sun, this.time, dt);
      return this.labels(w, t);
    }
    this.cast(w);
    if (this.gov.level < 2) w.prepass?.(this.r, this.cam);
    this.r.setRenderTarget(this.post.main);
    this.r.render(w.scene, this.cam);
    w.scene.remove(this.star.group);
    this.post.render(this.cam, this.blend(w.grade, dt), w.sun, this.time, dt);
    this.labels(w, t);
  }

  /**
   * The star in the gate, with the next world in it: that one is seen as from its first step, so that nothing jumps when
   * the star has grown past the picture. Returns the next world from then on, when nothing else is left to be drawn.
   */
  private cross(w: JourneyWorld, n: JourneyWorld, p: PortalInfo, t: number, f: Frame): JourneyWorld | null {
    const { aspect, fov } = this.cam, k = clamp((t - p.from) / (0.99 - p.from)) * this.gate, start = mkPose();
    n.pose(0, start);
    this.cam2.copy(this.cam, false);
    this.cam2.position.copy(start.pos);
    this.cam2.up.set(0, 1, 0);
    this.cam2.lookAt(start.look);
    this.cam2.fov = (Math.atan(Math.tan((fov * Math.PI) / 360) / zoom(k)) * 360) / Math.PI;
    this.cam2.updateProjectionMatrix();
    this.cam2.updateMatrixWorld();
    n.update({ ...f, t: 0, camera: this.cam2, active: false });
    this.cast(n);
    // Where the gate is seen, and how large. Right in front of it that says nothing any more.
    p.surface.getWorldPosition(this.mid);
    const far = Math.max(0.5, this.mid.distanceTo(this.cam.position)), at = this.mid.project(this.cam), seen = far > 1 && at.z < 1;
    const o: Opening = opening(k, { x: seen ? clamp(at.x, -1, 1) * aspect : 0, y: seen ? clamp(at.y, -1, 1) : 0, r: p.star! / far / Math.tan((fov * Math.PI) / 360) }, aspect);
    if (o.full) return n;
    this.star.set(o, aspect, !!this.o.still);
    // Only the part of the picture the star covers is worth drawing.
    this.clip(0.5 + (o.x - o.r) / aspect / 2, 0.5 + (o.y - o.r) / 2, 0.5 + (o.x + o.r) / aspect / 2, 0.5 + (o.y + o.r) / 2);
    this.r.setRenderTarget(this.post.next);
    this.r.render(n.scene, this.cam2);
    const { next, main, part } = this.post;
    this.star.picture(next.texture, (main.width * next.width) / part.w, (main.height * next.height) / part.h);
    w.scene.add(this.star.group);
    return null;
  }

  /** Colour eases from one world's grade to the next instead of snapping at the threshold. */
  private blend(to: Grade, dt: number) {
    if (!this.tone) return (this.tone = { ...to, lift: to.lift.clone(), gain: to.gain.clone() });
    const g = this.tone, k = 1 - Math.exp(-3.2 * dt);
    g.lift.lerp(to.lift, k);
    g.gain.lerp(to.gain, k);
    for (const n of ["saturation", "contrast", "exposure", "vignette", "grain", "bloom", "rays", "crt", "ao"] as const) g[n] += (to[n] - g[n]) * k;
    return g;
  }

  private window(surface: THREE.Mesh) {
    surface.geometry.computeBoundingBox();
    const { min, max } = surface.geometry.boundingBox!;
    const v = new THREE.Vector4();
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) {
      v.set(x, y, 0, 1).applyMatrix4(surface.matrixWorld).applyMatrix4(this.cam.matrixWorldInverse).applyMatrix4(this.cam.projectionMatrix);
      if (v.w < 0.05) { x0 = y0 = 0; x1 = y1 = 1; break; }
      const sx = (v.x / v.w) * 0.5 + 0.5, sy = (v.y / v.w) * 0.5 + 0.5;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    this.clip(x0, y0, x1, y1);
  }
  /** Of the picture of the next world only this much is drawn; in shares of its width and height. */
  private clip(x0: number, y0: number, x1: number, y1: number) {
    const { scissor, viewport } = this.post.next, { w: W, h: H } = this.post.part;
    viewport.set(0, 0, W, H);
    const l = Math.floor(clamp(x0 - 0.04) * W), b = Math.floor(clamp(y0 - 0.04) * H);
    scissor.set(l, b, Math.ceil(clamp(x1 + 0.04) * W) - l, Math.ceil(clamp(y1 + 0.04) * H) - b);
    this.post.next.scissorTest = true;
  }

  private cast(w: JourneyWorld) {
    let dirty = false;
    w.scene.traverseVisible((o) => { const s = (o as THREE.DirectionalLight).shadow; if (s?.needsUpdate) dirty = true; });
    if (dirty) this.r.shadowMap.needsUpdate = true;
  }

  private labels(w: JourneyWorld, t: number) {
    const { w: W, h: H } = this.css;
    const v = new THREE.Vector3();
    this.ev.onLabels(
      w.screens.map((s) => {
        v.copy(s.anchor).project(this.cam);
        const [from, to] = s.window, hover = s.slug === this.hoverSlug;
        const close = s.near === undefined || hover || s.anchor.distanceTo(this.cam.position) < s.near;
        const show = !this.focused && !this.flight && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1 && t > from && t < to && close;
        // In reach, but out of the picture: which way to turn.
        const aside = !w.rolls && !this.focused && !this.flight && !show && v.z < 1 && t > from && t < to && Math.abs(v.x) >= 1.05 && Math.abs(v.x) < 9 ? Math.sign(v.x) : 0;
        return { aside, slug: s.slug, x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H, show, found: s.found, hover };
      }),
    );
  }

  /** Past the loading veil at least once. */
  get settled() { return this.live; }

  stats() {
    const ms = [...this.recent.subarray(0, Math.min(this.seen, this.recent.length))].sort((a, b) => a - b);
    return {
      p50: ms[ms.length >> 1] ?? 0, p95: ms[Math.floor(ms.length * 0.95)] ?? 0,
      calls: this.r.info.render.calls, tris: this.r.info.render.triangles, dpr: this.dpr, world: this.world, at: this.at, cam: this.cam.position.toArray(), tier: this.q.tier, level: this.gov.level, width: this.post.main.width, height: this.post.main.height, building: this.queue.length,
    };
  }

  dispose() {
    if (this.flight) sound.ride(null);
    this.running = false;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.el.removeEventListener("webglcontextlost", this.lost);
    this.slots.forEach((_, i) => this.drop(i));
    this.queue.forEach((j) => j.i < 0 && drain(j.steps));
    this.queue = [];
    this.post.dispose();
    this.star.dispose();
    this.r.dispose();
    // Browsers keep a dropped context alive until garbage collection; this frees it now.
    this.r.forceContextLoss();
  }
}
