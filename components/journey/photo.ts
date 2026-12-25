import * as THREE from "three";
import { paint } from "./nature";
import { forget, grab } from "./screens";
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

const LOOK = /* glsl */ `
  uniform sampler2D uPhA,uPhB,uPhDA,uPhDB; uniform mat4 uPhMA,uPhMB; uniform vec3 uPhK; uniform vec2 uPhFine;
  // rgb of the picture at p.xyz, a: how well it covers it.
  vec4 slide(sampler2D map, sampler2D deep, mat4 m, vec4 p, vec3 px, vec3 py, float soft){
    vec4 c=m*p; if(c.w<.05) return vec4(0.); vec2 u=c.xy/c.w*.5+.5; vec2 e=min(u,1.-u); float a=smoothstep(0.,.035,min(e.x,e.y)); if(a<=0.) return vec4(0.);
    float d=soft>1.?textureLod(deep,u,0.).r:deepAt(deep,u); a*=1.-smoothstep(d*1.015+soft,d*1.03+soft*1.6+.05,c.w);
    // How finely the picture shows this: along the coarser way, its own pixels for one on the screen.
    vec4 cx=m*vec4(p.xyz+px,1.), cy=m*vec4(p.xyz+py,1.); vec2 gx=cx.xy/cx.w*.5+.5-u, gy=cy.xy/cy.w*.5+.5-u; vec2 sz=vec2(textureSize(map,0));
    a*=smoothstep(uPhFine.x,uPhFine.y,sqrt(min(dot(gx*sz,gx*sz),dot(gy*sz,gy*sz)))); if(a<=0.) return vec4(0.);
    return vec4(textureGrad(map,vec2(u.x,1.-u.y),gx*vec2(1.,-1.),gy*vec2(1.,-1.)).rgb,a); }
  vec4 photo(vec4 p, float soft){ vec3 px=dFdx(p.xyz), py=dFdy(p.xyz);
    // The nearer picture first; the other one only while they change over or where the first saw nothing.
    vec4 a=vec4(0.), b=vec4(0.); bool first=uPhK.z<.5;
    if(first){ if(uPhK.x>0.) a=slide(uPhA,uPhDA,uPhMA,p,px,py,soft); if(uPhK.y>0.&&(uPhK.z>0.||a.a<.99)) b=slide(uPhB,uPhDB,uPhMB,p,px,py,soft); }
    else { if(uPhK.y>0.) b=slide(uPhB,uPhDB,uPhMB,p,px,py,soft); if(uPhK.x>0.&&(uPhK.z<1.||b.a<.99)) a=slide(uPhA,uPhDA,uPhMA,p,px,py,soft); }
    a.a*=uPhK.x; b.a*=uPhK.y; float wa=a.a*max(1.-uPhK.z,.004), wb=b.a*max(uPhK.z,.004), w=wa+wb; if(w<1e-5) return vec4(0.);
    vec3 c=(a.rgb*wa+b.rgb*wb)/w; return vec4(ungrade(pow(c,vec3(1./2.2))),max(a.a,b.a)); }`;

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
    this.glsl = ungrade(g) + DEEP + LOOK;
    this.slides = shots.map((shot) => {
      return {
        shot, matrix: this.matrix(shot), asked: false, on: 0,
        depth: new THREE.WebGLRenderTarget(size, (size * 9) / 16, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
      };
    });
    this.uniforms = {
      uPhA: { value: this.none as THREE.Texture }, uPhB: { value: this.none as THREE.Texture }, uPhDA: { value: this.none as THREE.Texture }, uPhDB: { value: this.none as THREE.Texture },
      uPhMA: { value: new THREE.Matrix4() }, uPhMB: { value: new THREE.Matrix4() }, uPhK: { value: new THREE.Vector3() },
      // Below the first number of picture pixels per screen pixel the drawn surface shows, above the second the picture.
      uPhFine: { value: new THREE.Vector2(0.18, 0.38) },
      uPhSky: { value: this.none as THREE.Texture }, uPhSM: { value: this.matrix(sky) }, uPhS: { value: 0 },
    };
  }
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
        const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), cut = leaf(m);
        m.onBeforeCompile = (s, r) => {
          before.call(m, s, r);
          Object.assign(s.uniforms, this.uniforms);
          s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPhoto;").replace("#include <project_vertex>", `#include <project_vertex>
            { vec4 p_=vec4(position,1.);
            #ifdef USE_INSTANCING
            p_=instanceMatrix*p_;
            #endif
            vPhoto=(modelMatrix*p_).xyz; }`);
          // `over`: what is painted on the picture itself, such as lettering no picture should have to spell.
          // A leaf that lands on a piece of sky in the picture was not there: no plant is that blue.
          const sky = cut ? "ph_.a*=1.-step(1.03,ph_.b/max(ph_.g,1e-4));" : "";
          const look = `vec4 ph_=photo(vec4(vPhoto,1.),${cut ? "1.2" : ".1"}); ${sky} ${m.userData.over ?? ""} if(ph_.a>.995){ gl_FragColor=vec4(ph_.rgb,1.); return; }`;
          s.fragmentShader = s.fragmentShader
            .replace("#include <common>", `#include <common>\nvarying vec3 vPhoto; ${this.glsl}`)
            .replace(cut ? "#include <alphatest_fragment>" : "#include <clipping_planes_fragment>", (x) => `${x}\n${look}`)
            // What is drawn is brighter and more colourful than what is photographed; side by side they have to agree.
            .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n{ vec3 c_=gl_FragColor.rgb; c_=mix(vec3(dot(c_,vec3(.3,.6,.1))),c_,.86)*${cut ? ".6" : ".78"}; gl_FragColor.rgb=mix(c_,ph_.rgb,ph_.a); }`);
        };
        m.customProgramCacheKey = () => `${key()}|photo${cut}${m.userData.over ? "over" : ""}`;
        m.needsUpdate = true;
      }
    });
  }
  /** For the sky's own shader: declares skyPhoto(vec3 direction). */
  get head() { return this.glsl.slice(0, this.glsl.indexOf(DEEP)) + SKY; }

  /** The sky and the first two pictures, so that the way starts complete. Gives up quietly: the drawn city is still there. */
  first() {
    if (!this.slides.length) return Promise.resolve();
    const get = (s: Shot) => fetch(this.small ? s.small : s.image, { signal: this.gone.signal }).then((r) => r.blob()).catch(() => {});
    return Promise.race([Promise.all([this.sky, ...this.slides.slice(0, 2).map((s) => s.shot)].map(get)), new Promise((r) => setTimeout(r, 12000))]);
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
        grab(s, this.small ? s.shot.small : s.shot.image, this.gone.signal, (t) => { t.generateMipmaps = true; s.map = t; });
      } else if (!want && s.asked && (k < i - 2 || k > i + 3)) {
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
  get ready() { return (this.slides[0]?.on ?? 0) > 0; }

  dispose() {
    this.gone.abort();
    forget(this);
    if (this.uniforms.uPhSky.value !== this.none) this.uniforms.uPhSky.value.dispose();
    for (const s of this.slides) { forget(s); s.map?.dispose(); s.depth.dispose(); }
    this.none.dispose();
  }
}

/**
 * The same for a room one can walk about in: a handful of pictures taken from
 * different places lie on one sheet, and every bit of wall takes the one that
 * saw it best. They show the room by day; as it gets dark the drawn light takes over.
 */
export interface RoomSheet {
  image: string;
  small: string;
  /** The same places after sunset, fetched when the lamp is first lit. */
  dusk?: string;
  duskSmall?: string;
  /** `above`: a picture taken close to something may not lend itself to what lies below this height. */
  shots: (Omit<Shot, "image" | "small"> & { above?: number })[];
}
export class RoomPhotos {
  readonly uniforms;
  readonly head: string;
  private depth: THREE.WebGLRenderTarget;
  private none = Object.assign(new THREE.DataTexture(new Uint8Array([120, 110, 95, 255]), 1, 1), { needsUpdate: true });
  private gone = new AbortController();
  private asked = false;
  private cams: THREE.PerspectiveCamera[];
  private rows: number;

  private night = false;

  constructor(private sheet: RoomSheet, g: Grade, private low: boolean) {
    const n = Math.max(1, sheet.shots.length), rows = (this.rows = Math.ceil(n / 2)), w = low ? 512 : 960, h = (w * 9) / 16;
    this.depth = new THREE.WebGLRenderTarget(w * 2, h * rows, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.cams = sheet.shots.map((s) => {
      const c = new THREE.PerspectiveCamera(s.fov, 16 / 9, 0.05, 30);
      c.position.fromArray(s.p);
      c.quaternion.fromArray(s.q);
      c.updateMatrixWorld();
      return c;
    });
    const m = Array.from({ length: n }, (_, i) => { const c = this.cams[i]; return c ? new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse) : new THREE.Matrix4(); });
    this.uniforms = {
      uRp: { value: this.none as THREE.Texture }, uRpD: { value: this.depth.texture }, uRpM: { value: m }, uRpC: { value: Array.from({ length: n }, (_, i) => { const p = this.cams[i]?.position ?? new THREE.Vector3(); return new THREE.Vector4(p.x, p.y, p.z, sheet.shots[i]?.above ?? -9); }) }, uRpOn: { value: 0 },
      uRpN: { value: this.none as THREE.Texture }, uRpDay: { value: 1 },
    };
    this.head = /* glsl */ `${ungrade(g)} ${DEEP}
      uniform sampler2D uRp,uRpD; uniform mat4 uRpM[${n}]; uniform vec4 uRpC[${n}]; uniform float uRpOn; uniform sampler2D uRpN; uniform float uRpDay;
      vec2 rpAt(int i, vec3 p){ vec4 c=uRpM[i]*vec4(p,1.); return c.w>.02?c.xy/c.w*.5+.5:vec2(-9.); }
      vec2 rpCell(int i, vec2 u){ return vec2((u.x+float(i%2))*.5,(u.y+float(i/2))/${rows}.); }
      vec3 rpTap(int i, vec2 u, vec2 gx, vec2 gy){ vec2 c=rpCell(i,clamp(u,.002,.998)); c.y=1.-c.y;
        vec3 d=uRpDay>0.?textureGrad(uRp,c,gx,gy).rgb:vec3(0.); return uRpDay<1.?mix(textureGrad(uRpN,c,gx,gy).rgb,d,uRpDay):d; }
      vec3 rpGet(int i, vec2 u, vec3 p, vec3 px, vec3 py){ vec2 k=vec2(.5,-1./${rows}.); return rpTap(i,u,(rpAt(i,p+px)-u)*k,(rpAt(i,p+py)-u)*k); }
      // The nearest and the farthest of four distances around a place.
      vec2 rpEnds(vec2 u){ vec2 e=1.5/vec2(textureSize(uRpD,0)), f=vec2(e.x,-e.y); vec4 d=vec4(textureLod(uRpD,u+e,0.).r,textureLod(uRpD,u-e,0.).r,textureLod(uRpD,u+f,0.).r,textureLod(uRpD,u-f,0.).r); return vec2(min(min(d.x,d.y),min(d.z,d.w)),max(max(d.x,d.y),max(d.z,d.w))); }
      // What a desk leg hides, or colours along its edge, is taken from the same flat surface beside it.
      vec4 rpBeside(int i, vec2 u, vec3 p, vec3 px, vec3 py){
        vec2 ux=rpAt(i,p+px)-u, uy=rpAt(i,p+py)-u, k=vec2(.5,-1./${rows}.); float j=ux.x*uy.y-ux.y*uy.x; if(abs(j)<1e-12) return vec4(0.);
        // On a plane one over the distance changes evenly across the picture.
        float q=1./(uRpM[i]*vec4(p,1.)).w; vec2 dq=vec2(1./(uRpM[i]*vec4(p+px,1.)).w,1./(uRpM[i]*vec4(p+py,1.)).w)-q;
        vec2 g=vec2(dq.x*uy.y-dq.y*ux.y,dq.y*ux.x-dq.x*uy.x)/j, t=1./vec2(${w}.,${h}.); vec4 s=vec4(0.);
        for(int r=0;r<4;r++) for(int n=0;n<8;n++){ float far=r==0?9.:r==1?18.:r==2?34.:62., an=float(n)*.785+float(r)*.4; vec2 o=vec2(cos(an),sin(an))*far*t, v=u+o;
          if(min(min(v.x,v.y),min(1.-v.x,1.-v.y))<.01) continue; vec2 d=rpEnds(rpCell(i,v)); float z=1./(q+dot(g,o)); if(z<0.||d.x<z*.985-.01||d.y>z*1.015+.01) continue;
          s+=vec4(rpTap(i,v,ux*k,uy*k),1.)/far; }
        return s.a>0.?vec4(s.rgb/s.a,1.):vec4(0.); }
      // rgb: the picture at p on a surface facing n; a: how sure it is.
      vec4 roomPhoto(vec3 p, vec3 n){ vec3 px=dFdx(p), py=dFdy(p); if(uRpOn<=0.) return vec4(0.);
        int a=-1,b=-1,h=-1; float wa=0.,wb=0.,wh=0.; vec2 ua=vec2(0.),ub=vec2(0.),uh=vec2(0.); bool ea=false;
        for(int i=0;i<${n};i++){ if(p.y<uRpC[i].w) continue; vec2 u=rpAt(i,p); vec2 e=min(u,1.-u); float ed=smoothstep(0.,.07,min(e.x,e.y)); if(ed<=0.) continue;
          vec3 v=uRpC[i].xyz-p; float r2=dot(v,v), f=dot(n,v)/sqrt(r2); if(f<.03) continue;
          float w=ed*f*f/(r2+.4); if(w>wh){ wh=w; h=i; uh=u; } if(w<=wb) continue;
          float z=(uRpM[i]*vec4(p,1.)).w; vec2 d=rpEnds(rpCell(i,clamp(u,.002,.998))); w*=1.-smoothstep(d.y*1.006+.012/max(f,.2),d.y*1.012+.03/max(f,.2),z);
          bool edge=z>d.x*1.03+.06; if(edge) w*=.02; if(w<=wb) continue;
          if(w>wa){ b=a; wb=wa; ub=ua; a=i; wa=w; ua=u; ea=edge; } else { b=i; wb=w; ub=u; } }
        if((a<0||ea)&&h>=0){ vec4 s=rpBeside(a<0?h:a,a<0?uh:ua,p,px,py); if(s.a>0.) return vec4(ungrade(pow(s.rgb,vec3(1./2.2))),uRpOn); }
        if(a<0) return vec4(0.); vec3 c=rpGet(a,ua,p,px,py); float k=0.;
        if(b>=0){ k=pow(wb/wa,3.); k=k/(1.+k); if(k>.02) c=mix(c,rpGet(b,ub,p,px,py),k); }
        return vec4(ungrade(pow(c,vec3(1./2.2))),smoothstep(0.,.00004,wa)*uRpOn); }`;
  }

  /** How far away the room itself is from each place; `shell` tells what belongs to it. */
  measure(scene: THREE.Scene, shell: (o: THREE.Mesh) => boolean): ((r: THREE.WebGLRenderer) => void)[] {
    const far = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: "varying float vD; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vD=-p.z; gl_Position=projectionMatrix*p; }", fragmentShader: "varying float vD; void main(){ gl_FragColor=vec4(vD,0.,0.,1.); }" });
    return this.cams.map((c, i) => (r) => {
      const was: [THREE.Mesh, THREE.Material | THREE.Material[], number][] = [], off: THREE.Object3D[] = [], back = scene.background, auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) { was.push([m, m.material, m.layers.mask]); if (shell(m)) m.material = far; else m.layers.mask = 0; }
        else if ((o as THREE.Points).isPoints && o.visible) { o.visible = false; off.push(o); }
      });
      const w = this.depth.width / 2, h = this.depth.height / this.rows;
      this.depth.viewport.set((i % 2) * w, Math.floor(i / 2) * h, w, h);
      this.depth.scissor.copy(this.depth.viewport);
      this.depth.scissorTest = true;
      scene.background = null;
      r.shadowMap.autoUpdate = false;
      r.setClearColor(new THREE.Color(1000, 0, 0), 1);
      r.setRenderTarget(this.depth);
      r.clear();
      r.render(scene, c);
      r.setRenderTarget(null);
      r.setClearColor(clear, alpha);
      scene.background = back;
      r.shadowMap.autoUpdate = auto;
      for (const [m, x, v] of was) { m.material = x; m.layers.mask = v; }
      off.forEach((o) => (o.visible = true));
      if (i === this.cams.length - 1) far.dispose();
    });
  }

  first() {
    if (!this.cams.length) return Promise.resolve();
    return Promise.race([fetch(this.low ? this.sheet.small : this.sheet.image, { signal: this.gone.signal }).then((r) => r.blob()).catch(() => {}), new Promise((r) => setTimeout(r, 12000))]);
  }
  /** `day` 0..1. */
  update(day: number) {
    const u = this.uniforms;
    if (!this.asked && this.cams.length) {
      this.asked = true;
      grab(this, this.low ? this.sheet.small : this.sheet.image, this.gone.signal, (t) => { t.generateMipmaps = true; u.uRp.value = t; });
    }
    const dusk = this.low ? this.sheet.duskSmall : this.sheet.dusk;
    if (!this.night && dusk && day < 0.99 && u.uRp.value !== this.none) {
      this.night = true;
      grab(this, dusk, this.gone.signal, (t) => { t.generateMipmaps = true; u.uRpN.value = t; });
    }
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
    this.depth.dispose();
  }
}
