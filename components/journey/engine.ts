import * as THREE from "three";
import { Post } from "./post";
import { Governor } from "./governor";
import type { Quality } from "./quality";
import { nextTexture, screenOptions } from "./screens";
import { clamp, damp, smooth, type Building, type Frame, type Grade, type Pose, type ScreenHandle, type World } from "./util";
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
  /** Share of the scroll track. */
  length: number;
}
export type JourneyWorld = World & { portal?: PortalInfo; shake?: () => number; setHover?: (slug: string | null) => void };

export interface LabelState {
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
  onFound(slug: string): void;
  /** `sample`: which of the things it holds was tapped. */
  onOpen(slug: string, sample: number): void;
  onProgress(world: number, t: number): void;
  /** The visitor is waiting at a world that is still being built. */
  onWait(waiting: boolean): void;
  /** Everything is turned down and it is still slow. `hopeless` means a frame takes a quarter of a second. */
  onSlow(hopeless: boolean): void;
  /** The browser took the graphics context away. */
  onLost(): void;
  /** A world could not be built. */
  onFail(err: unknown): void;
}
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
function drain(steps: Building<void>) { while (!steps.next().done); }

export class Engine {
  private r: THREE.WebGLRenderer;
  private post: Post;
  private cam = new THREE.PerspectiveCamera(60, 1, 0.05, 420);
  private cam2 = new THREE.PerspectiveCamera(60, 1, 0.05, 420);
  private slots: Slot[];
  private queue: Job[] = [];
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
  private canHover = window.matchMedia("(hover: hover)").matches;
  private starts: number[] = [];
  private total: number;
  private target = 0;
  private at = 0;
  private world = -1;
  private pointer = new THREE.Vector2();
  private look = new THREE.Vector2();
  private hoverSlug: string | null = null;
  private focused: ScreenHandle | null = null;
  private focusK = 0;
  private focusPose = mkPose();
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private gone = false;
  private live = false;
  private tone?: Grade;
  private dpr = 1;
  private ray = new THREE.Raycaster();
  private entered = 0;
  private walk = 0;
  /** Projects already out of their hiding places. */
  readonly opened = new Set<string>();

  /**
   * insist: the visitor asked for the walk, so a slow device is no reason to stop.
   * still: less motion wanted, so no head-bob, shake or flash. opened: projects found earlier.
   */
  constructor(readonly el: HTMLCanvasElement, private stops: Stop[], private ev: EngineEvents, readonly q: Quality, private o: { insist?: boolean; still?: boolean; opened?: string[]; key?: string } = {}) {
    o.opened?.forEach((s) => this.opened.add(s));
    this.slots = stops.map(() => ({ ready: false }));
    this.r = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: "high-performance", stencil: false });
    this.r.toneMapping = THREE.NoToneMapping;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.info.autoReset = false;
    // Asking for compile logs makes the page wait for every single shader.
    this.r.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    screenOptions.small = !q.fullScreens || this.r.capabilities.maxTextureSize < 8192;
    el.addEventListener("webglcontextlost", this.lost);
    this.post = new Post(this.r, q);
    this.cam.layers.enable(1);
    this.cam2.layers.enable(1);
    let s = 0;
    for (const st of stops) { this.starts.push(s); s += st.length; }
    this.total = s;
  }

  // ---------- building worlds ----------

  private indexAt(at: number) {
    let i = 0;
    while (i < this.stops.length - 1 && at >= this.starts[i + 1]) i++;
    return i;
  }

  /** Everything a world needs before it may be shown, in steps short enough to fit between frames. */
  private *raise(i: number): Building<void> {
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
    yield Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 8000))]);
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
    for (const l of lights) if (l.castShadow && l.shadow) l.shadow.needsUpdate = true;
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
    if (!slot.job) this.queue.push((slot.job = { i, steps: this.raise(i), waiting: false }));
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
      } else if (value) {
        j.waiting = true;
        value.then(
          () => (j.waiting = false),
          // Most likely a dropped connection: forget the attempt, and let plan() ask again in a while.
          () => setTimeout(() => { if (this.slots[j.i].job === j) { this.queue = this.queue.filter((q) => q !== j); this.slots[j.i] = { ready: false }; } }, 3000),
        );
      }
      spent = performance.now() - t0;
    }
    return spent;
  }

  /** Which worlds should be in memory. Phones hold two: this one and the one the visitor is heading for. */
  private plan(i: number, t: number) {
    if (this.q.worlds < this.stops.length) {
      if (t > 0.25) this.ahead = true;
      else if (t < 0.15) this.ahead = false;
      const other = this.ahead && i + 1 < this.stops.length ? i + 1 : i > 0 ? i - 1 : i + 1;
      this.slots.forEach((_, k) => k !== i && k !== other && k !== this.hopTo && this.drop(k));
      this.want(other);
    } else for (const k of [i + 1, i - 1, i + 2, i - 2]) this.want(k);
  }

  private drop(i: number) {
    const slot = this.slots[i];
    if (!slot.job && !slot.world) return;
    this.queue = this.queue.filter((j) => j !== slot.job);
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
    this.want(first, true);
    while (!this.slots[first].ready) {
      this.pump(40);
      await breathe(this.queue[0]?.waiting ? 8 : 0);
      if (this.gone) return;
    }
    let until = performance.now() + 700;
    let last = 0, calm = 0;
    for (let n = 0; performance.now() < until && calm < 6; n++) {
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
    this.raf = requestAnimationFrame(this.tick);
    this.ev.onReady();
  }

  /** Take up the governor's latest verdict. */
  private apply() {
    const { level } = this.gov;
    this.post.effects = { ao: level < 1, rays: level < 1, bloom: level < 3 };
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
    const dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr);
    const full = Math.min(this.q.maxPixels, w * h * dpr * dpr);
    this.gov.floor = Math.min(1, this.q.minPixels / full);
    this.dpr = Math.sqrt((full * Math.max(this.gov.floor, this.gov.scale)) / (w * h));
    this.r.setPixelRatio(this.dpr);
    this.r.setSize(w, h, false);
    this.post.size(Math.floor(w * this.dpr), Math.floor(h * this.dpr));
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
  listen(ev: EngineEvents) { this.ev = ev; }
  /** What it was built for; another language needs another walk. */
  get key() { return this.o.key ?? ""; }
  private lost = (e: Event) => {
    e.preventDefault();
    if (this.gone) return;
    this.setPaused(true);
    this.ev.onLost();
  };
  setPaused(p: boolean) {
    if (p === !this.running) return;
    this.running = !p;
    if (this.running) { this.last = performance.now(); this.settle = 3; this.gov.reset(); this.raf = requestAnimationFrame(this.tick); }
    else cancelAnimationFrame(this.raf);
  }
  setPointer(x: number, y: number) { this.pointer.set(x, y); }

  private handle(slug: string) { return this.slots.flatMap((s) => s.world?.screens ?? []).find((s) => s.slug === slug); }

  /** One tap on a project: crack it, or open it once it is out. */
  hit(slug: string, sample = 0) {
    const s = this.handle(slug);
    if (!s) return;
    if (s.found) return this.open(slug, sample);
    if (s.hit()) this.found(slug);
  }
  open(slug: string, sample = 0) {
    const s = this.handle(slug);
    if (!s) return;
    if (!s.found) { s.reveal(); this.found(slug); }
    this.focused = s;
    s.engage?.(true);
    s.show?.(sample);
    this.ev.onOpen(slug, sample);
  }
  /** Turn the open thing to its i-th sample. */
  show(i: number) { this.focused?.show?.(i); }
  close() {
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
    const list = w.screens.filter((s) => t > s.window[0] && t < s.window[1] + 0.08).map((s) => s.target);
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
    return slug;
  }

  private local(i: number) { return clamp((this.at - this.starts[i]) / this.stops[i].length); }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    this.frame(now);
    // Pictures first, one at a time; then whatever is left of the frame goes to the next world.
    if (++this.uploaded > 3) {
      const t = nextTexture();
      if (t) { this.r.initTexture(t); this.uploaded = 0; this.settle = Math.max(this.settle, 1); return; }
    }
    if (!this.queue.length) return;
    const still = Math.abs(this.target - this.at) < 0.002;
    if (this.pump(this.waiting || this.hopTo !== null ? 14 : still ? 8 : 4) > 10) this.settle = Math.max(this.settle, 1);
  };

  /**
   * How far the walk may go now. At a world that is not ready the visitor
   * stands a few steps before the closed gate; the page itself never stops.
   */
  private reach(goal: number) {
    const i = Math.max(0, this.world);
    const next = this.starts[i + 1], from = this.starts[i];
    if (goal >= next && !this.slots[i + 1].ready) { this.want(i + 1, true); return Math.max(this.at, next - 0.05 * this.stops[i].length); }
    if (goal < from && !this.slots[i - 1].ready) { this.want(i - 1, true); return from; }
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
      else {
        const v = this.gov.sample(raw * 1000);
        if (v === "lower" || v === "raise") this.apply();
        else if (v) this.ev.onSlow(v === "stuck" && !this.o.insist);
      }
    }

    const before = this.at;
    const goal = this.hopTo !== null ? this.at : this.reach(this.target);
    if (!this.focused) this.at = damp(this.at, goal, 4.2, dt);
    if (this.hopTo !== null && this.slots[this.hopTo].ready) this.warp();
    const held = this.hopTo !== null || (goal !== this.target && Math.abs(goal - this.at) < 0.02);
    if (held !== this.waiting) this.ev.onWait((this.waiting = held));
    this.walk += Math.abs(this.at - before) * 46;
    const i = this.indexAt(this.at);
    if (i !== this.world) {
      this.world = i;
      this.gov.newScene();
      this.ev.onWorld(i);
    }
    const w = this.slots[i].world!;
    const t = this.local(i);
    this.plan(i, t);
    this.ev.onProgress(i, t);

    // --- camera ---
    this.look.x = damp(this.look.x, this.pointer.x, 4, dt);
    this.look.y = damp(this.look.y, this.pointer.y, 4, dt);
    const pose = mkPose();
    w.pose(t, pose);
    const ease = 1 - Math.pow(1 - this.entered, 3);
    if (i === 0 && !this.o.still) { pose.pos.z += (1 - ease) * 7; pose.pos.y += (1 - ease) * 3.2; }
    this.focusK = damp(this.focusK, this.focused ? 1 : 0, 3.4, dt);
    if (this.focused) this.focused.focus(this.focusPose, this.cam.aspect);
    const k = this.focusK < 0.002 ? 0 : smooth(0, 1, this.focusK);
    const free = 1 - k;
    // Near a threshold the head goes still, so both sides of the portal line up.
    const calm = free * (1 - smooth(0.93, 0.995, t) * (w.portal ? 1 : 0)) * (i ? smooth(0, 0.05, t) : 1);
    pose.pos.lerp(this.focusPose.pos, k);
    pose.look.lerp(this.focusPose.look, k);
    const sway = this.o.still ? 0 : calm;
    const bob = Math.sin(this.walk * 2.2) * 0.05 * sway;
    this.cam.position.copy(pose.pos);
    this.cam.position.y += bob + Math.sin(this.time * 1.1) * 0.012 * sway;
    this.cam.position.x += Math.cos(this.walk * 1.1) * 0.035 * sway;
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(pose.look);
    const portrait = this.cam.aspect < 0.9 ? 1.12 : 1;
    const fov = 60 * portrait;
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    const sh = this.o.still ? 0 : (w.shake?.() ?? 0) * 0.014;
    this.cam.rotateY(-this.look.x * 0.2 * calm - this.look.x * 0.03 * k + Math.sin(this.time * 61) * sh);
    this.cam.rotateX(this.look.y * 0.11 * calm + this.look.y * 0.02 * k + Math.cos(this.time * 53) * sh);
    this.cam.updateMatrixWorld();

    // --- input feedback ---
    // Hover is only looked up for a mouse, a few times a second.
    const slug = this.canHover && this.time - this.picked > 0.09 ? ((this.picked = this.time), this.pick()) : this.canHover ? this.hoverSlug : null;
    if (slug !== this.hoverSlug) {
      this.hoverSlug = slug;
      this.el.style.cursor = slug ? "pointer" : "";
    }
    w.setHover?.(slug);
    // Nobody misses the work: anything left closed opens as the visitor walks on.
    for (const s of w.screens) if (!s.found && t > s.window[1] - 0.035) { s.reveal(); this.found(s.slug); }

    const f: Frame = { t, time: this.time, dt, camera: this.cam, active: true, pointer: this.pointer };
    w.update(f);
    this.r.info.reset();

    // --- the world behind the portal ---
    const p = w.portal;
    // The gate stays shut until there is something behind it, then swings open.
    this.gate = this.slots[i + 1]?.ready ? damp(this.gate, 1, 3.5, dt) : 0;
    if (p) p.surface.material.uniforms.uOpen.value *= this.gate;
    if (p && t > p.from && this.slots[i + 1]?.ready) {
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
      const u = p.surface.material.uniforms;
      u.uNext.value = this.post.next.texture;
      u.uRes.value.set(this.post.main.width, this.post.main.height);
    }
    this.cast(w);
    if (this.gov.level < 2) w.prepass?.(this.r, this.cam);
    this.r.setRenderTarget(this.post.main);
    this.r.render(w.scene, this.cam);
    this.post.flash = damp(this.post.flash, 0, 5, dt);
    this.post.render(this.cam, this.blend(w.grade, dt), w.sun, this.time, dt);
    this.labels(w, t);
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
    const { width: W, height: H, scissor } = this.post.next;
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
    // The margin covers the ripple in the veil.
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
        const [from, to] = s.label ?? s.window, hover = s.slug === this.hoverSlug;
        const show = !this.focused && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1 && ((t > from && t < to) || (hover && !!s.label));
        return { slug: s.slug, x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H, show, found: s.found, hover };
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
    this.running = false;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.el.removeEventListener("webglcontextlost", this.lost);
    this.slots.forEach((_, i) => this.drop(i));
    this.queue.forEach((j) => j.i < 0 && drain(j.steps));
    this.queue = [];
    this.post.dispose();
    this.r.dispose();
    // Browsers keep a dropped context alive until garbage collection; this frees it now.
    this.r.forceContextLoss();
  }
}
