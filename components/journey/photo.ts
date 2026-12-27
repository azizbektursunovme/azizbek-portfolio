import * as THREE from "three";
import { asset, numbers } from "@/lib/asset";
import { paint } from "./nature";
import { forget, grab, screenOptions } from "./screens";
import { ahead, underway } from "./traffic";
import { clamp, smooth, type Grade } from "./util";

/*
 * Photographs laid over the avenue. At a number of places along the walk there
 * is a picture taken from exactly there; it is thrown back onto the houses,
 * cars, grass and sky it shows, like slides through a projector. Between two
 * places one picture gives way to the next. Where neither saw a surface, the
 * drawn material underneath shows.
 */
export interface Shot {
  /** Wide picture and the one for small screens, both 16:9. */
  image: string;
  small: string;
  /** Where the camera stood, how it was turned, its vertical field of view in degrees. */
  p: [number, number, number];
  q: [number, number, number, number];
  fov: number;
}
interface Slide {
  shot: Shot;
  matrix: THREE.Matrix4;
  depth: THREE.WebGLRenderTarget;
  map?: THREE.Texture;
  asked: boolean;
  on: number;
  /** Ends the fetch for this picture when it is no longer wanted. */
  stop?: AbortController;
}

/** Undoes the colour grade of the final pass, so that a photograph comes out of it as it went in. */
export const ungrade = (g: Grade) => {
  const f = (n: number) => n.toFixed(5), v = (c: THREE.Color) => `vec3(${f(c.r)},${f(c.g)},${f(c.b)})`;
  return /* glsl */ `
  vec3 ungrade(vec3 s){
    vec3 c=pow(max((s-.5)*${f(1 / g.contrast)}+.5,0.),vec3(2.2)); float l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*${f(1 / g.saturation)};
    c=clamp((c-${v(g.lift)})/(${v(g.gain)}-${v(g.lift)}),0.,1.);
    c=clamp(mat3(.643038,.05926868,.0059619,.31118675,.93143646,.06392902,.0457755,.00929491,.93011838)*c,0.,.985);
    vec3 a=1.-.983729*c, b=.0245786-.432951*c, k=-(.000090537+.238081*c); vec3 x=(-b+sqrt(max(b*b-4.*a*k,0.)))/(2.*a);
    return max(mat3(1.76474097,-.14702785,-.03633683,-.67577768,1.16025152,-.16243644,-.0889633,-.01322366,1.19877327)*x,0.)*${f(1 / g.exposure)}; }`;
};

/** The farthest of four distances around a place, so that an outline does not leave a thin seam of drawn surface. */
const DEEP = /* glsl */ `
  float deepAt(sampler2D t, vec2 u){ vec2 e=.75/vec2(textureSize(t,0)), f=vec2(e.x,-e.y); return max(max(textureLod(t,u+e,0.).r,textureLod(t,u-e,0.).r),max(textureLod(t,u+f,0.).r,textureLod(t,u-f,0.).r)); }`;

/** Picture pixels per screen pixel: from where on a photograph shows, and from where on it shows fully. */
const FINE = [0.18, 0.38] as const;

const LOOK = /* glsl */ `
  uniform sampler2D uPhA,uPhB,uPhDA,uPhDB; uniform vec3 uPhK; uniform vec2 uPhFine; varying vec4 vPhA,vPhB;
  // How well a picture covers the place that its camera saw at c. gx, gy: the way across it from one pixel of the screen to the next.
  float covers(sampler2D map, sampler2D deep, vec4 c, vec2 u, vec2 gx, vec2 gy, float soft){
    if(c.w<.05) return 0.; vec2 e=min(u,1.-u); float a=smoothstep(0.,.035,min(e.x,e.y)); if(a<=0.) return 0.;
    float d=soft>1.?textureLod(deep,u,0.).r:deepAt(deep,u); a*=1.-smoothstep(d*1.015+soft,d*1.03+soft*1.6+.05,c.w); if(a<=0.) return 0.;
    // How finely the picture shows this: along the coarser way, its own pixels for one on the screen.
    vec2 sz=vec2(textureSize(map,0)); gx*=sz; gy*=sz; return a*smoothstep(uPhFine.x,uPhFine.y,sqrt(min(dot(gx,gx),dot(gy,gy)))); }
  vec4 photo(float soft){
    vec2 ua=vPhA.xy/vPhA.w*.5+.5, ub=vPhB.xy/vPhB.w*.5+.5, ax=dFdx(ua), ay=dFdy(ua), bx=dFdx(ub), by=dFdy(ub);
    // The nearer picture first; the other one only while they change over or where the first saw nothing.
    bool first=uPhK.z<.5, both=uPhK.z>0.&&uPhK.z<1.; vec3 ca=vec3(0.), cb=vec3(0.); float a=0., b=0.;
    // Read out here, where all pixels go the same way, the graphics chip finds the sharpness by itself. That is by far the cheapest.
    if(first||both) ca=texture(uPhA,vec2(ua.x,1.-ua.y)).rgb; if(!first||both) cb=texture(uPhB,vec2(ub.x,1.-ub.y)).rgb;
    if(first){ if(uPhK.x>0.) a=covers(uPhA,uPhDA,vPhA,ua,ax,ay,soft);
      if(uPhK.y>0.&&(both||a<.99)){ b=covers(uPhB,uPhDB,vPhB,ub,bx,by,soft); if(!both&&b>0.) cb=textureGrad(uPhB,vec2(ub.x,1.-ub.y),bx*vec2(1.,-1.),by*vec2(1.,-1.)).rgb; } }
    else { if(uPhK.y>0.) b=covers(uPhB,uPhDB,vPhB,ub,bx,by,soft);
      if(uPhK.x>0.&&(both||b<.99)){ a=covers(uPhA,uPhDA,vPhA,ua,ax,ay,soft); if(!both&&a>0.) ca=textureGrad(uPhA,vec2(ua.x,1.-ua.y),ax*vec2(1.,-1.),ay*vec2(1.,-1.)).rgb; } }
    a*=uPhK.x; b*=uPhK.y; float wa=a*max(1.-uPhK.z,.004), wb=b*max(uPhK.z,.004), w=wa+wb; if(w<1e-5) return vec4(0.);
    return vec4(ungrade(pow((ca*wa+cb*wb)/w,vec3(1./2.2))),max(a,b)); }`;

/** Sky and mountains have one picture for the whole way, looked up by direction: clouds must not change from place to place. */
const SKY = /* glsl */ `
  uniform sampler2D uPhSky; uniform mat4 uPhSM; uniform float uPhS;
  vec4 skyPhoto(vec3 d){ vec4 c=uPhSM*vec4(d,0.); if(c.w<.05||uPhS<=0.) return vec4(0.); vec2 u=c.xy/c.w*.5+.5, e=min(u,1.-u);
    float a=smoothstep(0.,.16,min(e.x,e.y+.1))*uPhS; if(a<=0.||e.y<0.) return vec4(0.); return vec4(ungrade(pow(texture2D(uPhSky,vec2(u.x,1.-u.y)).rgb,vec3(1./2.2))),a); }`;

export class Photos {
  private slides: Slide[];
  private none = Object.assign(new THREE.DataTexture(new Uint8Array([60, 70, 60, 255]), 1, 1), { needsUpdate: true });
  private gone = new AbortController();
  private asked = false;
  readonly uniforms;
  private glsl: string;

  constructor(shots: Shot[], private sky: Shot, g: Grade, private small: boolean) {
    const size = small ? 512 : 1024;
    // The lightest devices compare one distance instead of four, and never mix two pictures without need.
    this.glsl = ungrade(g) + DEEP + (screenOptions.tiny ? LOOK.replace("soft>1.?textureLod(deep,u,0.).r:deepAt(deep,u)", "textureLod(deep,u,0.).r*1.01").replace("a<.99", "a<.6").replace("b<.99", "b<.6") : LOOK);
    this.slides = shots.map((shot) => {
      return {
        shot, matrix: this.matrix(shot), asked: false, on: 0,
        depth: new THREE.WebGLRenderTarget(size, (size * 9) / 16, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
      };
    });
    this.uniforms = {
      uPhA: { value: this.none as THREE.Texture }, uPhB: { value: this.none as THREE.Texture }, uPhDA: { value: this.none as THREE.Texture }, uPhDB: { value: this.none as THREE.Texture },
      uPhMA: { value: new THREE.Matrix4() }, uPhMB: { value: new THREE.Matrix4() }, uPhK: { value: new THREE.Vector3() },
      // Below the first number of picture pixels per screen pixel the drawn surface shows, above the second the picture (see `sharp`).
      uPhFine: { value: new THREE.Vector2(...FINE) },
      uPhSky: { value: this.none as THREE.Texture }, uPhSM: { value: this.matrix(sky) }, uPhS: { value: 0 },
    };
  }
  /**
   * The picture is judged by the pixels of the screen, `over` of them drawn for each: when the visitor stands still the
   * scene is drawn finer than it is shown, and that is no reason for the photographs to give way.
   */
  sharp(over: number) { this.uniforms.uPhFine.value.set(...FINE).divideScalar(Math.max(1, over)); }
  private matrix(s: Shot) { const c = this.camera(s); return new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
  private camera(s: Shot) {
    const c = new THREE.PerspectiveCamera(s.fov, 16 / 9, 0.1, 420);
    c.position.fromArray(s.p);
    c.quaternion.fromArray(s.q);
    c.updateMatrixWorld();
    c.layers.enable(1);
    return c;
  }

  /**
   * Puts the pictures on everything in the scene. `leaf` tells foliage, which
   * is cut out first and may stand a little beside its picture; `skip` what
   * stays drawn.
   */
  cover(scene: THREE.Object3D, leaf: (m: THREE.Material) => boolean, skip: (o: THREE.Object3D, m: THREE.Material) => boolean) {
    const done = new Set<THREE.Material>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of [mesh.material].flat()) {
        if (done.has(m) || (m as THREE.ShaderMaterial).isShaderMaterial || skip(o, m)) continue;
        done.add(m);
        const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), cut = leaf(m), over = m.userData.over as string | undefined;
        m.onBeforeCompile = (s, r) => {
          before.call(m, s, r);
          Object.assign(s.uniforms, this.uniforms);
          s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform mat4 uPhMA,uPhMB; varying vec4 vPhA,vPhB; ${over ? "varying vec3 vPhoto;" : ""}`).replace("#include <project_vertex>", `#include <project_vertex>
            { vec4 p_=vec4(position,1.);
            #ifdef USE_INSTANCING
            p_=instanceMatrix*p_;
            #endif
            p_=modelMatrix*p_; vPhA=uPhMA*p_; vPhB=uPhMB*p_; ${over ? "vPhoto=p_.xyz;" : ""} }`);
          // A leaf that lands on a piece of sky or cloud in the picture was not there: no plant is that blue, or that white.
          // And where a vine hung before something far away, the picture's leaf is not to be laid on that.
          const blue = "ph_.b/max(ph_.g,1e-4)", sky = cut ? `ph_.a*=1.-step(mix(.93,.6,smoothstep(.5,1.1,ph_.g)),${blue});` : m.userData.bare ? `ph_.a*=step(.8,${blue});` : "";
          // `over` is painted on the picture itself, such as lettering no picture should have to spell.
          const look = `vec4 ph_=photo(${cut ? "1.2" : ".1"}); ${sky} ${over ?? ""} if(ph_.a>.995){ gl_FragColor=vec4(ph_.rgb,1.); return; }`;
          s.fragmentShader = s.fragmentShader
            .replace("#include <common>", `#include <common>\n${over ? "varying vec3 vPhoto;" : ""} ${this.glsl}`)
            .replace(cut ? "#include <alphatest_fragment>" : "#include <clipping_planes_fragment>", (x) => `${x}\n${look}`)
            // What is drawn is brighter and more colourful than what is photographed; side by side they have to agree.
            .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n{ vec3 c_=gl_FragColor.rgb; c_=mix(vec3(dot(c_,vec3(.3,.6,.1))),c_,.86)*${cut ? ".6" : ".78"}; gl_FragColor.rgb=mix(c_,ph_.rgb,ph_.a); }`);
        };
        m.customProgramCacheKey = () => `${key()}|photo${cut}${over ? "over" : ""}${m.userData.bare ? "bare" : ""}`;
        m.needsUpdate = true;
      }
    });
  }
  /** For the sky's own shader: declares skyPhoto(vec3 direction). */
  get head() { return this.glsl.slice(0, this.glsl.indexOf(DEEP)) + SKY; }

  /** Asks for the sky and the first two pictures, so that the way starts complete. Call the answer to wait for them; it gives up quietly: the drawn city is still there. */
  first(): () => Promise<unknown> {
    if (!this.slides.length) return () => Promise.resolve();
    const get = (s: Shot) => fetch(asset(this.small ? s.small : s.image), { signal: this.gone.signal }).then((r) => r.blob()).catch(() => {});
    const all = Promise.all([this.sky, ...this.slides.slice(0, 2).map((s) => s.shot)].map(get));
    underway(all);
    // Then the next few, while the visitor is still in the valley: at a brisk pace they would all come too late over a slow line.
    if (this.small) void all.then(() => ahead(this.slides.slice(2, 6).map((s) => s.shot.small), this.gone.signal));
    return () => Promise.race([all, new Promise((r) => setTimeout(r, 12000))]);
  }

  /** One step per picture: how far away everything is, seen from where it was taken. */
  measure(scene: THREE.Scene, kind: (o: THREE.Mesh) => "solid" | "leaf" | "none", atlas: THREE.Texture): ((r: THREE.WebGLRenderer) => void)[] {
    const far = (leaf: boolean) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uMap: { value: atlas } },
      vertexShader: `varying float vD; varying vec2 vU; ${leaf ? "attribute vec4 cell;" : ""} void main(){ vec4 p=vec4(position,1.); vU=${leaf ? "vec2((uv.x+cell.x)/3.,(uv.y+cell.y)*.5)" : "vec2(0.)"};
        #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #endif
        p=modelViewMatrix*p; vD=-p.z; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying float vD; varying vec2 vU; uniform sampler2D uMap; void main(){ ${leaf ? "if(texture2D(uMap,vU).a<.4) discard;" : ""} gl_FragColor=vec4(vD,0.,0.,1.); }`,
    });
    const solid = far(false), leafy = far(true);
    // One buffer with depth testing serves all; only the distances are kept.
    if (!this.slides.length) return [];
    const { width, height } = this.slides[0].depth;
    const desk = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    return this.slides.map((s, i) => (r) => {
      const back = scene.background, auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
      // Hidden by layer: groups with levels of detail switch `visible` themselves.
      const was: [THREE.Mesh, THREE.Material | THREE.Material[], number][] = [], off: THREE.Object3D[] = [];
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          const k = kind(m);
          was.push([m, m.material, m.layers.mask]);
          if (k === "none") m.layers.mask = 0; else m.material = k === "leaf" ? leafy : solid;
        } else if (((o as THREE.Points).isPoints || (o as THREE.Line).isLine) && o.visible) { o.visible = false; off.push(o); }
      });
      scene.background = null;
      r.shadowMap.autoUpdate = false;
      r.setClearColor(new THREE.Color(1000, 0, 0), 1);
      r.setRenderTarget(desk);
      r.clear();
      r.render(scene, this.camera(s.shot));
      r.setClearColor(clear, alpha);
      paint(r, s.depth, "uniform sampler2D uT; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(uT,vUv).r,0.,0.,1.); }", { uT: { value: desk.texture } });
      scene.background = back;
      r.shadowMap.autoUpdate = auto;
      for (const [m, x, v] of was) { m.material = x; m.layers.mask = v; }
      off.forEach((o) => (o.visible = true));
      if (i === this.slides.length - 1) { solid.dispose(); leafy.dispose(); desk.dispose(); }
    });
  }

  /** `at`: the visitor's place on the way, as the same z the pictures were taken at. */
  update(z: number, dt: number, near: boolean) {
    const n = this.slides.length, u = this.uniforms;
    if (!n) return;
    if (near && !this.asked) {
      this.asked = true;
      grab(this, this.small ? this.sky.small : this.sky.image, this.gone.signal, (t) => { t.generateMipmaps = true; u.uPhSky.value = t; });
    }
    if (u.uPhSky.value !== this.none) u.uPhS.value = clamp(u.uPhS.value + dt / 0.6);
    let i = 0;
    while (i < n - 2 && z < this.slides[i + 1].shot.p[2]) i++;
    const a = this.slides[i], b = this.slides[Math.min(n - 1, i + 1)];
    this.slides.forEach((s, k) => {
      const want = near && k >= i - 1 && k <= i + 2;
      if (want && !s.asked) {
        s.asked = true;
        s.stop = new AbortController();
        grab(s, this.small ? s.shot.small : s.shot.image, s.stop.signal, (t) => { t.generateMipmaps = true; s.map = t; });
      } else if (!want && s.asked && (k < i - 2 || k > i + 3)) {
        s.stop?.abort();
        forget(s);
        s.map?.dispose();
        s.map = undefined;
        s.asked = false;
        s.on = 0;
      }
      s.on = clamp(s.on + (s.map ? dt / 0.6 : -1));
    });
    const way = clamp((a.shot.p[2] - z) / Math.max(0.01, a.shot.p[2] - b.shot.p[2]));
    u.uPhA.value = a.map ?? this.none;
    u.uPhB.value = b.map ?? this.none;
    u.uPhDA.value = a.depth.texture;
    u.uPhDB.value = b.depth.texture;
    u.uPhMA.value.copy(a.matrix);
    u.uPhMB.value.copy(b.matrix);
    u.uPhK.value.set(a.on, a === b ? 0 : b.on, a === b ? 0 : smooth(0.3, 0.8, way));
  }
  /** True once the first pictures are up. */
  get ready() { return this.slides.some((s) => s.on > 0); }

  dispose() {
    this.gone.abort();
    forget(this);
    if (this.uniforms.uPhSky.value !== this.none) this.uniforms.uPhSky.value.dispose();
    for (const s of this.slides) { s.stop?.abort(); forget(s); s.map?.dispose(); s.depth.dispose(); }
    this.none.dispose();
  }
}

export interface RoomSheet {
  /** Every surface of the empty room laid out flat, by day; the smaller one is for ordinary phones. */
  image: string;
  small: string;
  /** The same after sunset, fetched when the lamp is first lit. */
  dusk: string;
  duskSmall: string;
  /** Where on the sheet each corner of each surface lies. */
  corners: string;
}
/**
 * The empty workshop's photographs. They were worked onto its surfaces ahead of
 * time (scripts/room-sheet), so that here a surface only looks up its own place.
 */
export class RoomPhotos {
  readonly uniforms;
  readonly head: string;
  private none = Object.assign(new THREE.DataTexture(new Uint8Array([120, 110, 95, 255]), 1, 1), { needsUpdate: true });
  private gone = new AbortController();
  private corners?: ArrayBuffer;
  private room?: THREE.Object3D;
  private asked = false;
  private night = false;
  private fits = false;

  constructor(private sheet: RoomSheet, g: Grade, private low: boolean) {
    this.uniforms = { uRp: { value: this.none as THREE.Texture }, uRpN: { value: this.none as THREE.Texture }, uRpDay: { value: 1 }, uRpOn: { value: 0 } };
    this.head = /* glsl */ `${ungrade(g)}
      uniform sampler2D uRp, uRpN; uniform float uRpOn, uRpDay; varying vec2 vSheet;
      // rgb: the photograph of this place; a: how much of it shows.
      vec4 roomPhoto(){ if(uRpOn<=0.) return vec4(0.); vec3 c=vec3(0.);
        if(uRpDay>0.) c=texture2D(uRp,vSheet).rgb*uRpDay; if(uRpDay<1.) c+=texture2D(uRpN,vSheet).rgb*(1.-uRpDay);
        return vec4(ungrade(pow(c,vec3(1./2.2))),uRpOn); }`;
  }

  /** Fetches what is needed to begin with. */
  async first() {
    const once = (u: string) => fetch(u, { signal: this.gone.signal }).then((r) => (r.ok ? r : Promise.reject(new Error(`${r.status} ${u}`))));
    const get = async (u: string) => { for (let n = 1; ; n++) try { return await once(u); } catch (err) { if (n > 3 || this.gone.signal.aborted) throw err; await new Promise((r) => setTimeout(r, 2000)); } };
    const all = Promise.all([numbers(this.sheet.corners, get).then((b) => (this.corners = b)), get(asset(this.low ? this.sheet.small : this.sheet.image)).then((r) => r.blob())]);
    await Promise.race([all.catch(() => {}), new Promise((r) => setTimeout(r, 12000))]);
  }
  /** Tells every corner of the room its place on the sheet. If the room is not the one the sheet was made for, it stays drawn. */
  fit(scene: THREE.Object3D) {
    this.room = scene;
    if (!this.corners) return;
    const list: THREE.Mesh[] = [], n = new Uint32Array(this.corners, 0, 1)[0], counts = new Uint32Array(this.corners, 4, n);
    scene.traverse((o) => { if (((o as THREE.Mesh).material as THREE.Material | undefined)?.userData?.real) list.push(o as THREE.Mesh); });
    const size = (g: THREE.BufferGeometry) => (g.index ?? g.attributes.position).count;
    if (list.length !== n || list.some((m, i) => size(m.geometry) !== counts[i])) return console.warn("The workshop has changed: its photographs have to be made again (docs/photographs.md).");
    let at = 4 + n * 4;
    list.forEach((m, i) => {
      if (m.geometry.index) { const old = m.geometry; m.geometry = old.toNonIndexed(); old.dispose(); }
      m.geometry.setAttribute("sheet", new THREE.BufferAttribute(new Uint16Array(this.corners!, at, counts[i] * 2), 2, true));
      at += counts[i] * 4;
    });
    this.fits = true;
  }
  /** `day` 0..1. */
  update(day: number) {
    // The corners came late, over a slow line.
    if (!this.fits && this.corners && this.room) { this.fit(this.room); this.room = undefined; }
    if (!this.fits) return;
    const u = this.uniforms, load = (url: string, to: { value: THREE.Texture }) => grab(this, url, this.gone.signal, (t) => { t.generateMipmaps = true; to.value = t; });
    if (!this.asked) { this.asked = true; load(this.low ? this.sheet.small : this.sheet.image, u.uRp); }
    if (!this.night && day < 0.99 && u.uRp.value !== this.none) { this.night = true; load(this.low ? this.sheet.duskSmall : this.sheet.dusk, u.uRpN); }
    const both = u.uRpN.value !== this.none;
    u.uRpDay.value = both ? day : 1;
    const on = u.uRp.value === this.none ? 0 : both ? 1 : smooth(0.35, 1, day);
    // The evening sheet may arrive after the lamp is lit: it fades in.
    u.uRpOn.value = day < 0.99 ? Math.min(on, u.uRpOn.value + 0.04) : on;
  }
  dispose() {
    this.gone.abort();
    forget(this);
    for (const t of [this.uniforms.uRp, this.uniforms.uRpN]) if (t.value !== this.none) t.value.dispose();
    this.none.dispose();
  }
}
