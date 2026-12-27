import * as THREE from "three";
import { asset } from "@/lib/asset";
import { Browse } from "./browse";
import { forget, grab, screenOptions } from "./screens";
import { clamp, handOver } from "./util";

/*
 * What the things in the workshop show. A Display is a lit screen that turns
 * from one sample to the next with a swipe; tall page captures scroll, films
 * play while the device is in the visitor's hands. A Print is ink on paper,
 * lit like everything else in the room.
 */
export interface Sample {
  image?: string;
  /** The same picture, smaller, for ordinary devices. */
  small?: string;
  video?: string;
  /** Drawn by the page itself. */
  draw?: HTMLCanvasElement;
  /** page: fill the width and scroll. whole: show all of it on `back`. */
  fit?: "page" | "whole";
  back?: string;
}
/** Pictures that may start loading in this frame: a whole room of them at once would hold the visitor up at the door. */
export const budget = { left: 0 };

interface Held { map: THREE.Texture; ratio: number; flip: number; film?: HTMLVideoElement }

/** Ends a film for good, download included. */
const unload = (v: HTMLVideoElement) => { v.pause(); v.removeAttribute("src"); v.load(); };
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([16, 18, 20, 255]), 1, 1); t.needsUpdate = true; return t; };

export class Display {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  index = 0;
  private held: (Held | undefined)[] = [];
  private asked = new Set<string>();
  private coming = new Map<number, HTMLVideoElement>();
  private gone = new AbortController();
  private none = blank();
  private slide = 1;
  private from = 0;
  private open = false;
  private since = 0;
  private page = new Browse();
  private on = 0;

  constructor(private samples: Sample[], private ratio: number, geometry: THREE.BufferGeometry, o: { gain?: number } = {}) {
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: this.none }, uB: { value: this.none }, uFa: { value: new THREE.Vector4(1, 1, 0, 0) }, uFb: { value: new THREE.Vector4(1, 1, 0, 0) },
        uFlip: { value: new THREE.Vector2() }, uFilm: { value: new THREE.Vector2() }, uBa: { value: new THREE.Color("#101214") }, uBb: { value: new THREE.Color("#101214") }, uSlide: { value: 1 }, uOn: { value: 0 }, uGain: { value: o.gain ?? 1 },
      },
      vertexShader: "varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }",
      fragmentShader: /* glsl */ `
        uniform sampler2D uA,uB; uniform vec4 uFa,uFb; uniform vec2 uFlip,uFilm; uniform vec3 uBa,uBb; uniform float uSlide,uOn,uGain; varying vec2 vUv; varying vec3 vN,vV;
        // A film arrives as it was encoded, a picture as light.
        vec3 tap(sampler2D m, vec4 f, float flip, float film, vec3 back, vec2 uv){ vec2 s=uv*f.xy+f.zw; vec2 e=step(vec2(0.),s)*step(s,vec2(1.)); s=clamp(s,.001,.999); vec3 c=texture2D(m,vec2(s.x,mix(s.y,1.-s.y,flip))).rgb; if(film>.5) c=sRGBTransferEOTF(vec4(c,1.)).rgb; return mix(back,c,e.x*e.y); }
        // The very edge of the glass would look past the picture, at what lies behind it.
        void main(){ vec2 q=clamp(vUv,.0008,.9992); float x=q.x+uSlide; vec3 c=x<1.?tap(uA,uFa,uFlip.x,uFilm.x,uBa,vec2(x,q.y)):tap(uB,uFb,uFlip.y,uFilm.y,uBb,vec2(x-1.,q.y));
          c*=1.-.35*(1.-smoothstep(0.,.02,abs(x-1.)))*step(.001,1.-uSlide);
          float open=smoothstep(0.,.6,uOn), y=abs(vUv.y-.5)*2.; c*=1.-smoothstep(open,open+.03,y);
          float fr=pow(max(1.-abs(dot(normalize(vN),normalize(vV))),0.),4.); gl_FragColor=vec4(c*uGain+fr*.1,1.); }`,
    }));
  }

  /** Fetch the i-th sample, once. */
  want(i: number, film = false) {
    const s = this.samples[i];
    if (!s) return;
    if (s.draw && !this.held[i]) {
      const map = handOver(new THREE.CanvasTexture(s.draw));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      this.held[i] = { map, ratio: s.draw.width / s.draw.height, flip: 0 };
    }
    if (s.image && !this.asked.has(`p${i}`)) {
      this.asked.add(`p${i}`);
      grab(this, (screenOptions.small && s.small) || s.image, this.gone.signal, (map, w, h) => { if (!this.held[i]) this.held[i] = { map, ratio: w / h, flip: 1 }; else map.dispose(); });
    }
    if (film && s.video && !this.asked.has(`v${i}`)) {
      this.asked.add(`v${i}`);
      const v = document.createElement("video");
      Object.assign(v, { src: asset(s.video), muted: true, loop: true, playsInline: true, preload: "auto" });
      this.coming.set(i, v);
      v.addEventListener("loadeddata", () => {
        if (!this.coming.delete(i)) return;
        this.held[i]?.map.dispose();
        const map = new THREE.VideoTexture(v);
        map.colorSpace = THREE.SRGBColorSpace;
        // The first frame is there already; without this the screen is black until the second.
        map.needsUpdate = true;
        this.held[i] = { map, ratio: v.videoWidth / v.videoHeight, flip: 0, film: v };
      }, { once: true });
      v.load();
    }
  }
  /** The full picture in place of the small one, for a visitor who has settled in front of it. */
  private finer(i: number) {
    const s = this.samples[i];
    if (!s?.image || !s.small || s.video || !screenOptions.small || !screenOptions.close || this.asked.has(`f${i}`)) return;
    this.asked.add(`f${i}`);
    grab(this, s.image, this.gone.signal, (map, w, h) => { this.held[i]?.map.dispose(); this.held[i] = { map, ratio: w / h, flip: 1 }; });
  }
  private idle() { return !this.held[this.index] && !this.asked.has(`p${this.index}`); }
  engage(on: boolean) {
    if (on) { this.since = 0; this.page.reset(); }
    this.open = on;
    // No further frame may come to do it: the walk is set aside when they read a case.
    if (on) return;
    for (const h of this.held) h?.film?.pause();
    this.cancel();
  }
  /** Films still on their way are not wanted any more. */
  private cancel() {
    this.coming.forEach((v, i) => { unload(v); this.asked.delete(`v${i}`); });
    this.coming.clear();
  }
  /**
   * What is on the screen stays, and while it is being looked at its neighbours; everything else is let go of and asked
   * for again when it is turned to. Kept, it all would come to a gigabyte on a phone.
   */
  private keep() {
    // A film still on its way to a sample they have turned from would be fetched a second time when they come back to it.
    this.coming.forEach((v, k) => { if (k !== this.index) { unload(v); this.coming.delete(k); this.asked.delete(`v${k}`); } });
    this.held.forEach((h, k) => {
      if (!h || this.samples[k].draw || (this.open ? Math.abs(k - this.index) <= 1 : k === this.index)) return;
      h.map.dispose();
      if (h.film) unload(h.film);
      this.held[k] = undefined;
      for (const c of ["p", "f", "v"]) this.asked.delete(c + k);
    });
  }
  show(i: number) {
    this.want(i, this.open);
    this.want(i + 1);
    this.want(i - 1);
    if (i === this.index) return;
    this.from = this.index;
    this.index = i;
    this.slide = 0;
    this.since = 0;
    this.page.reset();
  }

  /** Screenfuls of the i-th sample below its first one. */
  private length(i: number) {
    const h = this.held[i];
    return h && this.samples[i].fit === "page" ? Math.max(0, this.ratio / h.ratio - 1) : 0;
  }
  browse(by: number) { this.page.nudge(by, this.length(this.index)); }

  /** Which part of a sample's picture fills the screen: `at` screenfuls down a tall page. */
  private place(i: number, out: THREE.Vector4, at: number) {
    const h = this.held[i];
    if (!h) return out.set(1, 1, 0, 0);
    const k = h.ratio / this.ratio;
    if (this.samples[i].fit !== "page") return k < 1 ? out.set(1 / k, 1, (1 - 1 / k) / 2, 0) : out.set(1, k, 0, (1 - k) / 2);
    if (k >= 1) return out.set(1 / k, 1, 0, 0);
    return out.set(1, k, 0, Math.max(0, 1 - k - at * k));
  }

  update(dt: number, near: boolean) {
    if (near && this.idle() && budget.left-- > 0) this.want(this.index, this.open);
    const u = this.mesh.material.uniforms;
    this.on += ((this.held[this.index] ? 1 : 0) - this.on) * (1 - Math.exp(-3 * dt));
    if (this.on > 0.99) this.on = 1;
    // Swipe only once there is something to swipe to.
    if (this.slide < 1 && this.held[this.index]) this.slide = Math.min(1, this.slide + dt / 0.55);
    this.since += dt;
    if (near) this.page.step(dt, this.length(this.index)); else this.page.reset();
    if (this.open && this.since > 0.9) this.finer(this.index);
    const e = 1 - Math.pow(1 - clamp(this.slide), 3), a = this.held[this.from], b = this.held[this.index];
    u.uSlide.value = this.slide >= 1 ? 1 : e;
    u.uOn.value = Math.max(this.on, a && this.slide < 1 ? 1 : 0);
    // Once it has slid in only the new one is on the screen, and the old one may be let go of below.
    u.uA.value = (this.slide < 1 ? a : b)?.map ?? this.none;
    u.uB.value = b?.map ?? this.none;
    u.uFlip.value.set(a?.flip ?? 0, b?.flip ?? 0);
    u.uFilm.value.set(a?.film ? 1 : 0, b?.film ? 1 : 0);
    this.place(this.from, u.uFa.value, 0);
    this.place(this.index, u.uFb.value, this.page.at);
    u.uBa.value.set(this.samples[this.from].back ?? "#101214");
    u.uBb.value.set(this.samples[this.index].back ?? "#101214");
    if (this.slide >= 1) { this.from = this.index; this.keep(); }
    this.held.forEach((h, i) => {
      if (!h?.film) return;
      const play = this.open && near && i === this.index;
      if (play && h.film.paused) h.film.play().catch(() => {});
      else if (!play && !h.film.paused) h.film.pause();
    });
  }
  dispose() {
    this.gone.abort();
    forget(this);
    this.none.dispose();
    this.cancel();
    for (const h of this.held) { h?.map.dispose(); if (h?.film) unload(h.film); }
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}

/** Paper. `turn` runs 0..1 while one sheet gives way to the next; the picture changes halfway. */
export class Print {
  private none = (() => { const t = new THREE.DataTexture(new Uint8Array([214, 206, 190, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })();
  index = 0;
  turn = 1;
  private maps: (THREE.Texture | undefined)[] = [];
  private asked = new Set<number>();
  private fine = new Set<number>();
  private gone = new AbortController();
  constructor(private samples: Sample[], private mats: THREE.MeshStandardMaterial[]) {
    // A picture from the start, so the material need not be compiled again when the real one arrives.
    for (const m of mats) { m.map = m.emissiveMap = this.none; m.emissive.set("#000000"); }
  }
  want(i: number) {
    const s = this.samples[i];
    if (!s || this.asked.has(i)) return;
    this.asked.add(i);
    if (s.draw) {
      const t = handOver(new THREE.CanvasTexture(s.draw));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.maps[i] = t;
      return;
    }
    if (s.image) this.fetch(i, (screenOptions.small && s.small) || s.image);
  }
  private fetch(i: number, url: string) {
    grab(this, url, this.gone.signal, (t) => {
      // These hang on ordinary geometry, whose v starts at the bottom.
      t.repeat.y = -1;
      t.offset.y = 1;
      t.wrapT = THREE.ClampToEdgeWrapping;
      const old = this.maps[i];
      this.maps[i] = t;
      if (!old) return;
      for (const m of this.mats) if (m.map === old) m.map = m.emissiveMap = t;
      old.dispose();
    });
  }
  show(i: number) {
    this.want(i);
    this.want(i + 1);
    this.want(i - 1);
    if (i === this.index) return;
    this.index = i;
    this.turn = 0;
  }
  /** `held`: how far it is in the visitor's hands, 0..1. There it is easy to read whatever the light in the room. */
  update(dt: number, near: boolean, held = 0) {
    if (near && !this.asked.has(this.index) && budget.left-- > 0) this.want(this.index);
    for (const m of this.mats) m.emissive.setScalar(held * 0.42);
    const i = this.index, s = this.samples[i];
    // As with the screens: what is not in their hands, or next to it, need not stay in memory.
    if (this.turn === 1) this.maps.forEach((t, k) => { if (t && !this.samples[k].draw && (held > 0 ? Math.abs(k - i) > 1 : k !== i)) { t.dispose(); this.maps[k] = undefined; this.asked.delete(k); this.fine.delete(k); } });
    if (held > 0.97 && this.turn === 1 && s.image && s.small && screenOptions.small && screenOptions.close && !this.fine.has(i)) { this.fine.add(i); this.fetch(i, s.image); }
    const t = this.maps[i];
    // The old sheet stays until the new one is there.
    if (!t) return;
    if (this.turn < 1) this.turn = Math.min(1, this.turn + dt / 0.6);
    if (this.turn >= 0.5) for (const m of this.mats) m.map = m.emissiveMap = t;
  }
  dispose() {
    this.gone.abort();
    forget(this);
    this.none.dispose();
    this.maps.forEach((t) => t?.dispose());
  }
}
