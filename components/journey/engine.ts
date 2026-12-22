import * as THREE from "three";
import { Post } from "./post";
import { clamp, damp, smooth, type Frame, type Grade, type Pose, type ScreenHandle, type World } from "./util";
import type { PortalInfo } from "./voxelWorld";

/*
 * Owns the renderer, the walk and the visitor's input. Worlds are laid end to
 * end; while a portal is in view the next world is rendered through it with a
 * matching camera, so crossing over is seamless.
 */
export interface Stop {
  build(): JourneyWorld;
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
}
export interface EngineEvents {
  onWorld(i: number): void;
  onLabels(l: LabelState[]): void;
  onReady(): void;
  onFound(slug: string): void;
  onOpen(slug: string): void;
  onProgress(world: number, t: number): void;
}

const mkPose = (): Pose => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() });

export class Engine {
  private r: THREE.WebGLRenderer;
  private post: Post;
  private cam = new THREE.PerspectiveCamera(60, 1, 0.05, 420);
  private cam2 = new THREE.PerspectiveCamera(60, 1, 0.05, 420);
  private worlds: (JourneyWorld | undefined)[] = [];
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
  private tone?: Grade;
  private dpr = 1;
  private slow = 0;
  private fast = 0;
  private ray = new THREE.Raycaster();
  private entered = 0;
  private walk = 0;
  private maxDpr: number;
  private opened = new Set<string>();
  private timer = 0;

  constructor(private el: HTMLCanvasElement, private stops: Stop[], private ev: EngineEvents, private detail: number) {
    this.r = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: "high-performance", stencil: false });
    this.r.toneMapping = THREE.NoToneMapping;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.info.autoReset = false;
    this.post = new Post(this.r, detail > 0.6 ? 4 : 2);
    // Up to native 4K on strong machines; the frame-time governor below lowers it when needed.
    this.cam.layers.enable(1);
    this.cam2.layers.enable(1);
    this.maxDpr = Math.min(window.devicePixelRatio || 1, detail > 0.6 ? 2 : 1.5);
    this.dpr = this.maxDpr;
    let s = 0;
    for (const st of stops) { this.starts.push(s); s += st.length; }
    this.total = s;
  }

  private get(i: number) {
    if (i < 0 || i >= this.stops.length) return undefined;
    if (!this.worlds[i]) {
      const w = this.stops[i].build();
      this.worlds[i] = w;
      if (w.envFrom) {
        const pm = new THREE.PMREMGenerator(this.r);
        const sc = new THREE.Scene();
        sc.add(w.envFrom);
        w.scene.environment = pm.fromScene(sc, 0.02, 0.1, 500).texture;
        w.scene.environmentIntensity = w.envIntensity ?? 1;
        pm.dispose();
      }
      w.scene.traverse((o) => {
        const l = (o as THREE.DirectionalLight).shadow;
        if (l) { l.autoUpdate = false; l.needsUpdate = true; }
      });
      for (const s of w.screens) if (this.opened.has(s.slug)) s.reveal();
    }
    return this.worlds[i];
  }

  /** Build the first world, compile it, then the rest in idle time. */
  async start() {
    this.resize();
    const w = this.get(0)!;
    await this.r.compileAsync(w.scene, this.cam).catch(() => {});
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
    this.ev.onReady();
    if (this.detail < 0.5) return;
    for (let i = 1; i < this.stops.length; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (this.gone) return;
      await this.r.compileAsync(this.get(i)!.scene, this.cam).catch(() => {});
    }
  }

  /** Phones hold at most two worlds: the next one is built on arrival, far ones are let go. */
  private stage(i: number) {
    if (this.detail >= 0.5) return;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.worlds.forEach((_, k) => Math.abs(k - i) > 1 && this.drop(k));
      if (this.get(i + 1)) this.r.compileAsync(this.get(i + 1)!.scene, this.cam).catch(() => {});
    }, 900);
  }
  private drop(i: number) {
    const w = this.worlds[i];
    if (!w) return;
    this.worlds[i] = undefined;
    w.dispose();
    w.scene.environment?.dispose();
    w.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (o as THREE.DirectionalLight).shadow?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.dispose();
    });
  }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.r.setPixelRatio(this.dpr);
    this.r.setSize(w, h, false);
    this.post.size(Math.floor(w * this.dpr), Math.floor(h * this.dpr));
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  setProgress(p: number) { this.target = clamp(p) * this.total; }
  jump() { this.at = this.target; }
  /** Hop to the current scroll position behind a flash, for the world buttons. */
  warp() { this.jump(); this.post.flash = 1; this.tone = undefined; }
  setPaused(p: boolean) {
    if (p === !this.running) return;
    this.running = !p;
    if (this.running) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
    else cancelAnimationFrame(this.raf);
  }
  setPointer(x: number, y: number) { this.pointer.set(x, y); }

  private handle(slug: string) { return this.worlds.flatMap((w) => w?.screens ?? []).find((s) => s.slug === slug); }

  /** One tap on a project: crack it, or open it once it is out. */
  hit(slug: string) {
    const s = this.handle(slug);
    if (!s) return;
    if (s.found) return this.open(slug);
    if (s.hit()) this.found(slug);
  }
  open(slug: string) {
    const s = this.handle(slug);
    if (!s) return;
    if (!s.found) { s.reveal(); this.found(slug); }
    this.focused = s;
    this.ev.onOpen(slug);
  }
  close() { this.focused = null; }
  private found(slug: string) { this.opened.add(slug); this.ev.onFound(slug); }

  private pick(): string | null {
    const w = this.worlds[this.world];
    if (!w || this.focused) return null;
    this.ray.setFromCamera(this.pointer, this.cam);
    this.ray.far = 60;
    const t = this.local(this.world);
    const list = w.screens.filter((s) => t > s.window[0] && t < s.window[1] + 0.08).map((s) => s.target);
    const hit = this.ray.intersectObjects(list, true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.slug) o = o.parent;
    return (o?.userData.slug as string) ?? null;
  }
  click(x: number, y: number) {
    this.setPointer(x, y);
    const slug = this.pick();
    if (slug) this.hit(slug);
    return slug;
  }

  private local(i: number) { return clamp((this.at - this.starts[i]) / this.stops[i].length); }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    this.frame(now);
  };

  /** Render one frame; also used by the test harness with a fixed time step. */
  frame(now: number, fixed?: number) {
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = fixed ?? Math.min(0.05, Math.max(0.001, raw));
    this.time += dt;
    this.entered = Math.min(1, this.entered + dt / 2.6);
    if (!fixed) this.govern(raw);

    const before = this.at;
    this.at = this.focused ? this.at : damp(this.at, this.target, 4.2, dt);
    this.walk += Math.abs(this.at - before) * 46;
    let i = 0;
    while (i < this.stops.length - 1 && this.at >= this.starts[i + 1]) i++;
    if (i !== this.world) {
      this.world = i;
      this.ev.onWorld(i);
      this.get(i);
      this.stage(i);
    }
    const w = this.get(i)!;
    const t = this.local(i);
    this.ev.onProgress(i, t);

    // --- camera ---
    this.look.x = damp(this.look.x, this.pointer.x, 4, dt);
    this.look.y = damp(this.look.y, this.pointer.y, 4, dt);
    const pose = mkPose();
    w.pose(t, pose);
    const ease = 1 - Math.pow(1 - this.entered, 3);
    if (i === 0) { pose.pos.z += (1 - ease) * 7; pose.pos.y += (1 - ease) * 3.2; }
    this.focusK = damp(this.focusK, this.focused ? 1 : 0, 3.4, dt);
    if (this.focused) this.focused.focus(this.focusPose, this.cam.aspect);
    const k = this.focusK < 0.002 ? 0 : smooth(0, 1, this.focusK);
    const free = 1 - k;
    // Near a threshold the head goes still, so both sides of the portal line up.
    const calm = free * (1 - smooth(0.93, 0.995, t) * (w.portal ? 1 : 0)) * (i ? smooth(0, 0.05, t) : 1);
    pose.pos.lerp(this.focusPose.pos, k);
    pose.look.lerp(this.focusPose.look, k);
    const bob = Math.sin(this.walk * 2.2) * 0.05 * calm;
    this.cam.position.copy(pose.pos);
    this.cam.position.y += bob + Math.sin(this.time * 1.1) * 0.012 * calm;
    this.cam.position.x += Math.cos(this.walk * 1.1) * 0.035 * calm;
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(pose.look);
    const portrait = this.cam.aspect < 0.9 ? 1.12 : 1;
    const fov = 60 * portrait;
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    const sh = (w.shake?.() ?? 0) * 0.014;
    this.cam.rotateY(-this.look.x * 0.2 * calm - this.look.x * 0.03 * k + Math.sin(this.time * 61) * sh);
    this.cam.rotateX(this.look.y * 0.11 * calm + this.look.y * 0.02 * k + Math.cos(this.time * 53) * sh);
    this.cam.updateMatrixWorld();

    // --- input feedback ---
    const slug = this.pick();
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
    if (p && t > p.from && i + 1 < this.stops.length) {
      const n = this.get(i + 1)!;
      const start = mkPose();
      n.pose(0, start);
      this.cam2.copy(this.cam, false);
      this.cam2.position.copy(this.cam.position).sub(p.origin).add(new THREE.Vector3(start.pos.x, 0, start.pos.z));
      this.cam2.updateMatrixWorld();
      n.update({ ...f, t: 0, camera: this.cam2, active: false });
      this.cast(n);
      n.prepass?.(this.r, this.cam2);
      this.r.setRenderTarget(this.post.next);
      this.r.render(n.scene, this.cam2);
      const u = p.surface.material.uniforms;
      u.uNext.value = this.post.next.texture;
      u.uRes.value.set(this.post.main.width, this.post.main.height);
    }
    this.cast(w);
    w.prepass?.(this.r, this.cam);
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

  private cast(w: JourneyWorld) {
    let dirty = false;
    w.scene.traverseVisible((o) => { const s = (o as THREE.DirectionalLight).shadow; if (s?.needsUpdate) dirty = true; });
    if (dirty) this.r.shadowMap.needsUpdate = true;
  }

  private labels(w: JourneyWorld, t: number) {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    const v = new THREE.Vector3();
    this.ev.onLabels(
      w.screens.map((s) => {
        v.copy(s.anchor).project(this.cam);
        const show = !this.focused && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1 && t > s.window[0] && t < s.window[1];
        return { slug: s.slug, x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H, show, found: s.found };
      }),
    );
  }

  /** Trade resolution for smoothness, never the other way round. */
  private govern(raw: number) {
    if (raw > 0.25) return;
    if (raw > 0.024) { this.slow++; this.fast = 0; } else { this.fast++; this.slow = Math.max(0, this.slow - 0.5); }
    if (this.slow > 26 && this.dpr > 0.7) { this.dpr = Math.max(0.7, this.dpr * 0.84); this.slow = 0; this.resize(); }
    else if (this.fast > 420 && this.dpr < this.maxDpr) { this.dpr = Math.min(this.maxDpr, this.dpr * 1.12); this.fast = 0; this.resize(); }
  }

  stats() { return { calls: this.r.info.render.calls, tris: this.r.info.render.triangles, dpr: this.dpr, world: this.world, at: this.at, cam: this.cam.position.toArray() }; }

  dispose() {
    this.running = false;
    this.gone = true;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.worlds.forEach((_, i) => this.drop(i));
    this.post.dispose();
    this.r.dispose();
  }
}
