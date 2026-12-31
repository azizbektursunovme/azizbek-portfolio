import * as THREE from "three";
import { LiveScreen, type ScreenSource } from "./screens";
import { makeMotes, starShape } from "./parts";
import { cue } from "./sound";
import type { Quality } from "./quality";
import type { PortalInfo } from "./voxelWorld";
import { ROOM_EYE, clamp, damp, lerp, smooth, type Building, type Frame, type Pose, type ScreenHandle, type World } from "./util";

/*
 * The fourth world, inside the wire: a dark square corridor drawn in red lines.
 * It winds and twists, and a quarter turn of it brings the next site to the
 * right-hand wall, where it puts itself together out of tiles. As long as the
 * list of sites (data/corridor.ts), whatever that is.
 */
const EYE = ROOM_EYE;
/** Half the corridor's width, and half its height. */
const HALF = 2.5;
/** Metres from one site to the next, and to the first. */
const GAP = 8, FIRST = -11.5;
/** From the last place to stand to the star at the end. */
const OUT = 17;
/** Its walls lean over by so much for every metre ahead. */
const TWIST = 0.05;
const TURN = Math.PI / 2;
/** A site on the wall, as a share of the wall's height. */
const TALL = 0.6;

export interface CorridorSource extends ScreenSource { glow: string }
type Corridor = World & { portal?: PortalInfo; setHover: (s: string | null) => void };

const inOut = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function* createCorridorWorld(src: CorridorSource[], quality: Quality, narrow = false, still = false, withPortal = false): Building<Corridor> {
  const n = src.length, scene = new THREE.Scene(), { detail } = quality;
  scene.background = new THREE.Color("#030101");
  const fog = { color: new THREE.Color("#050202"), density: 0.012 };
  /** How far before a site one stands to look at it: an upright phone sees a narrower slice. */
  const near = narrow ? 5.3 : 4.3;
  const turn = still ? 0 : TURN, twist = still ? 0 : TWIST;
  const zOf = (i: number) => FIRST - i * GAP, rest = (i: number) => zOf(i) + near, END = rest(n - 1) - OUT;

  // ---------- the shape of it, once for the shaders and once for the camera ----------
  const bend = (z: number) => smooth(-1, -14, z) * smooth(END + 1, END + 13, z);
  const path = (z: number): [number, number] => { const k = bend(z); return [(Math.sin(z * 0.06) * 2.4 + Math.sin(z * 0.027) * 2) * k, Math.sin(z * 0.045) * k]; };
  const bulge = (z: number) => (0.5 + 0.5 * Math.sin(z * 0.17 + 0.6)) * 0.55;
  const uni = { uCam: { value: 0 }, uTime: { value: 0 }, uPing: { value: new THREE.Vector2(0, 99) } };
  const SHAPE = /* glsl */ `
    uniform float uCam;
    vec2 path(float z){ float k=smoothstep(1.,14.,-z)*smoothstep(${(END + 1).toFixed(2)},${(END + 13).toFixed(2)},z); return vec2(sin(z*.06)*2.4+sin(z*.027)*2.,sin(z*.045))*k+vec2(0.,${EYE.toFixed(2)}); }
    // Wall f (right, up, left, down), u across it from -1 to 1, so far off it; the whole of it turned by a.
    vec3 place(float f, float u, float z, float off, float a){
      float b=(.5+.5*sin(z*.17+.6))*.55*(1.-u*u), t=f*${TURN.toFixed(6)}+a+${twist.toFixed(3)}*(uCam-z), c=cos(t), s=sin(t);
      vec2 p=vec2(${HALF.toFixed(2)}+b-off,u*${HALF.toFixed(2)});
      return vec3(vec2(c*p.x-s*p.y,s*p.x+c*p.y)+path(z),z); }`;

  // ---------- walls ----------
  const FROM = 7, TO = END - 46, rows = Math.round((FROM - TO) * (detail > 0.5 ? 4 : 2.4));
  const wall = new THREE.PlaneGeometry(2, 1, detail > 0.5 ? 16 : 10, rows);
  for (let f = 0; f < 4; f++) {
    yield;
    const m = new THREE.Mesh(wall, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...uni, uWall: { value: f } },
      vertexShader: `${SHAPE} uniform float uWall; varying vec2 vC; varying float vD, vZ, vF;
        void main(){ float u=position.x, z=mix(${FROM.toFixed(1)},${TO.toFixed(1)},position.y+.5); vC=vec2(u*3.,z/.8333); vZ=z; vec3 p=place(uWall,u,z,0.,0.), n=normalize(cross(place(uWall,u,z-.2,0.,0.)-p,place(uWall,u+.04,z,0.,0.)-p)); vF=abs(dot(n,normalize(cameraPosition-p))); vec4 v=viewMatrix*vec4(p,1.); vD=-v.z; gl_Position=projectionMatrix*v; }`,
      // Lines one pixel wide however far away, gone where they would run together. Every few seconds a wave runs down them, and one from wherever the wall is touched.
      fragmentShader: `varying vec2 vC; varying float vD, vZ, vF; uniform float uWall, uTime; uniform vec2 uPing;
        float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        void main(){
          vec2 w=max(fwidth(vC),1e-5), g=abs(fract(vC-.5)-.5)/w, l=(1.-smoothstep(vec2(.4),vec2(1.5),g))*(1.-smoothstep(vec2(.22),vec2(.7),w));
          // Where a wall is seen edge-on its triangles are smaller than a pixel, and lines would fall apart into dots.
          float line=max(l.x,l.y)*smoothstep(.015,.07,vF), far=exp(-vD*.05), wave=exp(-pow((vD-mod(uTime*13.,72.))*.4,2.)), ping=exp(-pow((abs(vZ-uPing.x)-uPing.y*11.)*.9,2.))*exp(-uPing.y*1.1);
          float s=h(floor(vC)+uWall*17.), lit=smoothstep(.955,1.,s)*(.5+.5*sin(uTime*2.2+s*400.));
          vec3 c=vec3(.0034,.0022,.0022)+vec3(.86,.03,.022)*line*(.42+1.9*wave+2.6*ping)*far+vec3(.62,.012,.009)*lit*.5*far+vec3(.2,.004,.003)*(wave*.35+ping)*far;
          gl_FragColor=vec4(c,1.); }`,
    }));
    m.frustumCulled = false;
    scene.add(m);
  }
  yield;

  // ---------- sites ----------
  /** Where on the wall something is: `u` across, `z` along, `off` the wall. */
  const place = (u: number, z: number, off: number, a: number, cz: number, out: THREE.Vector3) => {
    const t = a + twist * (cz - z), x = HALF + bulge(z) * (1 - u * u) - off, y = u * HALF, [px, py] = path(z);
    return out.set(Math.cos(t) * x - Math.sin(t) * y + px, Math.sin(t) * x + Math.cos(t) * y + py + EYE, z);
  };
  const WIDE = 3, LONG = TALL * 2 * HALF * 1.6;
  const blank = new THREE.MeshBasicMaterial();
  class Site implements ScreenHandle {
    slug: string;
    /** Nothing hides them: they come by themselves. */
    found = true;
    target: THREE.Mesh;
    anchor = V();
    hovered = false;
    /** The turn at which it hangs on the right-hand wall. */
    readonly at: number;
    private screen: LiveScreen;
    private halo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    private open = { value: 0 };
    private built = { value: 0 };
    private lit = { value: 0 };
    private held = false;
    constructor(s: CorridorSource, readonly i: number, public window: [number, number]) {
      this.slug = s.slug;
      this.at = i * turn;
      const z = zOf(i);
      const shape = (off: number, grow: number) => `${SHAPE} varying vec2 vUv; varying vec3 vN, vV; varying float vFog; uniform float uOut;
        void main(){ vUv=uv; vec2 a=(uv-.5)*${grow.toFixed(2)}; vec3 p=place(0.,a.y*${(TALL * 2).toFixed(2)},${z.toFixed(2)}+a.x*${LONG.toFixed(3)},${off.toFixed(3)},${this.at.toFixed(5)});
          // Taken off the wall it comes to where it can be read.
          p=mix(p,(modelMatrix*vec4(position,1.)).xyz,uOut); vec4 v=viewMatrix*vec4(p,1.); vV=-v.xyz; vN=vV; vFog=-v.z; gl_Position=projectionMatrix*v; }`;
      this.screen = new LiveScreen(s, WIDE, fog, { gain: 0.95 });
      const { mesh } = this.screen, m = mesh.material;
      mesh.geometry.dispose();
      mesh.geometry = new THREE.PlaneGeometry(WIDE, WIDE / s.aspect, 20, 12);
      m.vertexShader = shape(0.07, 1);
      m.side = THREE.DoubleSide;
      Object.assign(m.uniforms, { uCam: uni.uCam, uOut: this.open, uShow: this.built });
      m.fragmentShader = `uniform float uShow; ${m.fragmentShader}`.replace(/\}\s*$/, `
        vec2 cell=vec2(16.,10.), id=floor(vUv*cell), e=abs(fract(vUv*cell)-.5); float k=uShow*1.5-h(id+3.)*.5, there=smoothstep(.45,.75,k);
        vec3 tile=mix(vec3(.004,.001,.001),vec3(.86,.03,.022),step(.455,max(e.x,e.y))*.5)+vec3(1.5,.06,.04)*smoothstep(0.,.3,k)*(1.-smoothstep(.5,.8,k));
        gl_FragColor.rgb=mix(tile*exp(-vFog*.05),gl_FragColor.rgb,there); }`);
      this.screen.on = this.screen.target = 1;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      // Upright in front of whoever stands there, however far the corridor has turned.
      const zo = rest(i) - (narrow ? 3.6 : 2.5), [px, py] = path(zo);
      mesh.position.set(px, py + EYE, zo);
      mesh.rotation.z = this.at;
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 16, 10), new THREE.ShaderMaterial({
        uniforms: { uCam: uni.uCam, uOut: { value: 0 }, uC: { value: new THREE.Color(s.glow) }, uK: this.lit }, vertexShader: shape(0.03, 1.8), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        fragmentShader: "varying vec2 vUv; varying float vFog; uniform vec3 uC; uniform float uK; void main(){ vec2 e=max(abs(vUv-.5)*1.8-.5,0.); gl_FragColor=vec4(uC*exp(-length(e*vec2(1.6,1.))*6.)*smoothstep(.4,.2,max(e.x,e.y))*uK*exp(-vFog*.04),1.); }",
      }));
      this.halo.frustumCulled = false;
      this.halo.renderOrder = 1;
      // What a pointer finds: the shaders bend the real ones where no ray can follow.
      this.target = new THREE.Mesh(new THREE.PlaneGeometry(LONG, TALL * 2 * HALF), blank);
      this.target.visible = false;
      this.target.userData.slug = this.slug;
      scene.add(this.halo, mesh, this.target);
    }
    hit() { return false; }
    reveal() {}
    engage(on: boolean) { this.held = on; }
    focus(out: Pose, aspect: number) { this.screen.focus(out, aspect); out.roll = this.at; }
    browse(by: number) { this.screen.browse(by); }
    dispose() { this.screen.dispose(); }
    update(f: Frame, cz: number) {
      const z = zOf(this.i), d = cz - z, close = d < 30 && d > -6;
      // Long before it is seen: the first of them while the visitor is still in the world before.
      if ((d < 45 && d > -6) || this.held) this.screen.load();
      this.open.value = damp(this.open.value, this.held ? 1 : 0, 4.6, f.dt);
      if (!this.held && this.open.value < 0.002) this.open.value = 0;
      // Taken off the wall it is whole at once, however far away it hung.
      this.built.value = Math.max(smooth(near + 10, near + 2.6, d), smooth(0.05, 0.6, this.open.value));
      this.lit.value = damp(this.lit.value, (this.hovered ? 0.6 : 0.28) * this.built.value, 8, f.dt) * (1 - this.open.value);
      this.screen.update(f.time, f.dt, f.active && (close || this.held));
      this.screen.mesh.visible = this.halo.visible = d < 34 && (d > -5 || this.open.value > 0);
      if (this.open.value > 0) this.screen.mesh.renderOrder = 60;
      else if (this.screen.mesh.renderOrder !== 2) this.screen.mesh.renderOrder = 2;
      // The name stands over the middle of its upper edge, whichever way up that is just now.
      place(TALL * 0.55, z, 0.15, this.at, cz, this.anchor);
      place(0, z, 0.1, this.at, cz, this.target.position);
      const a = this.at + twist * d;
      this.target.quaternion.setFromRotationMatrix(M.makeBasis(X.set(0, 0, 1), Y.set(-Math.sin(a), Math.cos(a), 0), Z.set(-Math.cos(a), -Math.sin(a), 0)));
      this.target.updateMatrixWorld();
    }
  }
  const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V();
  /** The walk is counted in sites: one stretch to each, and one to the star. */
  const UNITS = n + 0.85;
  const sites: Site[] = [];
  for (const [i, s] of src.entries()) { yield; sites.push(new Site(s, i, [(i + 0.55) / UNITS, (i + 1.25) / UNITS])); }
  yield;

  // ---------- the star at the end ----------
  const lamp = new THREE.Mesh(new THREE.ShapeGeometry(starShape(1.5)), new THREE.ShaderMaterial({
    uniforms: { uT: uni.uTime }, vertexShader: "varying vec2 vP; void main(){ vP=position.xy/1.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec2 vP; uniform float uT; void main(){ float r=length(vP); vec3 c=mix(vec3(2.6,1.9,1.6),vec3(1.5,.07,.05),smoothstep(.05,.85,r))*(1.+.12*sin(uT*2.6)); gl_FragColor=vec4(c,1.); }",
  }));
  lamp.position.set(0, EYE, END - 0.4);
  if (withPortal) scene.add(lamp);

  const dust = makeMotes({ count: Math.round(220 * detail), box: V(9, 8, 26), size: 0.022, color: "#ff5a48", color2: "#ffd9cf", fall: V(0.03, 0.04, 0.12), sway: 0.5, soft: true, additive: true, opacity: 0.55 });
  scene.add(dust);

  // ---------- walk ----------
  /** Upright again at the far end, by the shorter way. */
  const last = (n - 1) * turn, upright = Math.round(last / (2 * Math.PI)) * 2 * Math.PI;
  const zAt = (x: number) => {
    const i = Math.min(n, Math.floor(x)), f = x - i;
    if (i < n) return lerp(i ? rest(i - 1) : 0, rest(i), 0.55 * f + 0.45 * smooth(0, 1, f));
    const k = f / (UNITS - n);
    return lerp(rest(n - 1), END, 0.45 * k + 0.55 * k * k);
  };
  const rollAt = (x: number) => {
    const i = Math.min(n, Math.floor(x)), f = x - i;
    if (i < n) return i ? (i - 1 + inOut(0.04, 0.8, f)) * turn : 0;
    return lerp(last, upright, smooth(0.02, 0.42, f));
  };
  const dir = V(), up = V(), right = V(), side = V(), flat = V();
  const pose = (t: number, out: Pose) => {
    const x = t * UNITS, z = zAt(x), roll = rollAt(x), e = smooth(0, 0.4, x) * (1 - smooth(n + 0.04, n + 0.45, x));
    let turned = 0;
    for (let i = 0; i < n; i++) { const d = z - zOf(i); turned += smooth(9, near + 0.4, d) * smooth(0.4, near - 1.4, d); }
    const p = path(z), q = path(z - 7);
    dir.set(q[0] - p[0], q[1] - p[1], -7).normalize();
    up.set(-Math.sin(roll), Math.cos(roll), 0);
    right.crossVectors(dir, up).normalize();
    out.pos.set(p[0], p[1] + EYE, z).addScaledVector(right, (narrow ? -1.1 : -0.9) * e);
    dir.addScaledVector(right, (0.3 + 0.7 * turned) * (narrow ? 0.66 : 0.62) * e).normalize();
    out.look.copy(out.pos).addScaledVector(dir, 9);
    // The engine looks along `dir` with the sky above and then leans over: by how much, so that `up` is up.
    side.crossVectors(dir, flat.set(0, 1, 0)).normalize();
    flat.crossVectors(side, dir);
    const lean = Math.atan2(-up.dot(side), up.dot(flat));
    out.roll = roll + Math.atan2(Math.sin(lean - roll), Math.cos(lean - roll));
  };

  const world: Corridor = {
    scene, pose, screens: sites, rolls: true,
    sounds: { tap: "dial", done: "tune", step: () => ["key", 0.3, 0.62] },
    poke(_x, z) { uni.uPing.value.set(z, 0); cue("dial", { gain: 0.6, rate: 0.8 }); return true; },
    portal: withPortal ? { origin: V(0, 0, END), surface: lamp as unknown as PortalInfo["surface"], from: (n + 0.42) / UNITS, star: 1.5 } : undefined,
    grade: { lift: new THREE.Color(0.004, 0.0015, 0.0015), gain: new THREE.Color(1, 1, 1), saturation: 1.04, contrast: 1.06, exposure: 1.08, vignette: 0.26, grain: 0.006, bloom: 0.42, rays: 0, crt: 0.04, ao: 0 },
    setHover: (s) => sites.forEach((x) => (x.hovered = x.slug === s)),
    update(f) {
      // The walls stand still beside the visitor and lean ahead of them; seen through the star before, as from the first step.
      const cz = Math.min(0, zAt(f.t * UNITS));
      uni.uCam.value = cz;
      uni.uTime.value = f.time % 720;
      uni.uPing.value.y += f.dt;
      lamp.rotation.z = still ? 0 : f.time * 0.25;
      const u = (dust.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = f.time;
      u.uCam.value.copy(f.camera.position);
      sites.forEach((s) => s.update(f, cz));
    },
    dispose() { sites.forEach((s) => s.dispose()); },
  };
  return world;
}
