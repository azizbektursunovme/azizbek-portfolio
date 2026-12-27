import * as THREE from "three";
import { LiveScreen, type ScreenSource } from "./screens";
import { cue } from "./sound";
import { makeMotes, makePortalSurface } from "./parts";
import { merge } from "./cityParts";
import { cabinet, keyboard, tapeGeometry, tapeTexture } from "./signalParts";
import type { Quality } from "./quality";
import type { PortalInfo } from "./voxelWorld";
import { ROOM_EYE, clamp, damp, lerp, rng, smooth, type Building, type Frame, type Pose, type ScreenHandle, type World } from "./util";

/*
 * The third world, behind the glass: a dark studio with a floor of giant keys,
 * towers of televisions strung with printed tape, and a wire globe with one
 * light on it, Tashkent. The star over it opens, and behind it is the room the
 * signal comes from.
 */
const EYE = 1.72;
const FLOOR = 0;
const GLOBE = new THREE.Vector3(0, 5.6, -63);
/** Share of this world that is the walk past the towers; the rest is the flight to the star. */
const WALK = 0.84;

type Signal = World & { portal?: PortalInfo; shake: () => number; setHover: (s: string | null) => void };

export function* createSignalWorld(src: [ScreenSource, ScreenSource, ScreenSource], words: string[], quality: Quality, narrow = false, withPortal = false): Building<Signal> {
  const { detail } = quality;
  // Upright phones see a narrow slice: the towers stand closer to the path and are smaller.
  const nx = narrow ? 0.62 : 1;
  const nw = narrow ? 0.78 : 1;
  const scene = new THREE.Scene();
  const fogC = new THREE.Color("#341a2a");
  const fog = new THREE.FogExp2(fogC, 0.021);
  scene.fog = fog;
  scene.background = fogC;
  const r = rng(808);
  const rnd = (a: number, b: number) => a + r() * (b - a);
  const time = { value: 0 };
  const family = getComputedStyle(document.body).fontFamily || "system-ui";

  // Backdrop: a warm glow along the horizon, shared by the sky and the far floor.
  const GLOW = `vec3 glow(vec3 d,float t){ float y=max(d.y,0.); vec3 c=mix(vec3(.052,.026,.058),vec3(.012,.007,.02),smoothstep(0.,.5,y));
    float ahead=max(-d.z,0.); c+=vec3(.34,.1,.055)*exp(-y*5.5)*pow(ahead,5.); c+=vec3(.02,.09,.1)*exp(-y*4.)*pow(max(-d.x*.8+ahead*.5,0.),4.)*.6;
    return c+vec3(.05,.022,.03)*(.5+.5*sin(y*420.+t*1.4))*exp(-y*3.)*ahead*.5; }`;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: time },
      vertexShader: "varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec3 vD; uniform float uT; ${GLOW} void main(){ gl_FragColor=vec4(glow(normalize(vD),uT),1.); }`,
    }),
  );
  sky.renderOrder = 10;
  scene.add(sky);

  // Soft boxes: they light the plastic and show up as long highlights in it.
  const studio = new THREE.Group();
  {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 12), new THREE.MeshBasicMaterial({ color: "#1c1422", side: THREE.BackSide }));
    studio.add(dome);
    for (const [x, y, z, w, h, c, k] of [[0, 26, 0, 34, 14, "#fff1dc", 7], [-30, 10, 8, 8, 24, "#ff9a70", 4.5], [30, 9, -6, 7, 26, "#6fe0d6", 4], [4, 8, 34, 26, 7, "#ffe9c8", 2.4]] as const) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      studio.add(p);
    }
  }
  scene.add(new THREE.HemisphereLight("#ffe6cf", "#2a1c33", 0.7));
  const key = new THREE.DirectionalLight("#ffe7c9", 2.6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(detail > 0.6 ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  scene.add(key, key.target);

  // ---------- floor of keys ----------
  const uni = { uFoot: { value: new THREE.Vector3() }, uTime: time, uPulse: { value: new THREE.Vector4(0, 0, 0, 0) }, uPress: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 99, 0)) } };
  /** Keys going down under a finger: seconds since. */
  const pressed = uni.uPress.value.map(() => 9);
  let finger = 0;
  const floor = yield* keyboard(detail > 0.5 ? 66 : 62, detail > 0.5 ? 34 : 20, 1.15, 5, detail > 0.8 ? 6 : detail > 0.5 ? 4 : 3, uni);
  scene.add(floor);
  const under = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340).rotateX(-Math.PI / 2).translate(0, -0.66, -40),
    new THREE.ShaderMaterial({
      uniforms: { uT: time },
      vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec3 vP; uniform float uT; ${GLOW}
        void main(){ vec3 d=vP-cameraPosition; float far=length(d.xz); vec3 c=glow(normalize(vec3(d.x,0.,d.z)),uT); gl_FragColor=vec4(mix(vec3(.004,.002,.005),c,smoothstep(14.,95.,far)),1.); }`,
    }),
  );
  scene.add(under);

  // ---------- television towers ----------
  const moulds = new Map<string, THREE.MeshStandardMaterial>();
  const plastic = (c: string, rough = 0.34) => { let m = moulds.get(c); if (!m) moulds.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.03 }))); return m; };
  /** One lamp for all three sets: it stands at the one the visitor is nearest to. */
  const lamp = new THREE.PointLight("#cfe6ff", 0, 11, 1.8);
  scene.add(lamp);
  let lit = -1;
  const charcoal = plastic("#2a2530", 0.42), cream = plastic("#eadfc8"), gold = plastic("#f0b63c", 0.28);
  const chrome = new THREE.MeshStandardMaterial({ color: "#cfc6bb", roughness: 0.22, metalness: 0.9 });
  let shake = 0;
  const pulse = { r: 99, k: 0 };

  class Set implements ScreenHandle {
    slug: string;
    found = false;
    target = new THREE.Group();
    anchor: THREE.Vector3;
    hovered = false;
    screen: LiveScreen;
    private hover = 0;
    private hits = 0;
    private jolt = 0;
    private spin = 0;
    private knobs: THREE.Object3D[] = [];
    /** Where its light falls from, and how bright that is. */
    front: THREE.Vector3;
    glow = 0;
    constructor(s: ScreenSource, at: THREE.Vector3, yaw: number, w: number, shell: string, public window: [number, number]) {
      this.slug = s.slug;
      const h = w / s.aspect;
      const c = cabinet(w, h);
      this.screen = new LiveScreen(s, w, fog, { gain: 1.2, crt: 0.16 });
      this.screen.mesh.geometry.dispose();
      this.screen.mesh.geometry = c.glass as THREE.PlaneGeometry;
      this.screen.target = 1;
      this.screen.noise = 1;
      const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; this.target.add(x); return x; };
      add(c.shell, plastic(shell));
      add(c.lip, charcoal);
      add(c.trim, charcoal);
      add(c.keys, cream);
      for (const [g, m] of [[c.knobA, gold], [c.knobB, chrome]] as const) {
        g.computeBoundingBox();
        const o = g.boundingBox!.getCenter(new THREE.Vector3());
        g.translate(-o.x, -o.y, 0);
        const k = add(g, m);
        k.position.set(o.x, o.y, 0);
        this.knobs.push(k);
      }
      const ears = [0.55, -0.42].map((a) => new THREE.CylinderGeometry(0.012, 0.02, w * 0.62, 8).translate(0, w * 0.31, 0).rotateZ(a).translate(0, c.top, -c.D * 0.35));
      add(merge(ears), chrome);
      this.target.add(this.screen.mesh);
      this.target.position.set(at.x, at.y - c.bottom, at.z);
      this.target.rotation.y = yaw;
      this.target.traverse((o) => (o.userData.slug = this.slug));
      this.anchor = this.target.position.clone().add(new THREE.Vector3(0, c.top + 0.35, 0));
      this.front = new THREE.Vector3(0, 0, w * 0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(this.target.position);
      scene.add(this.target);
    }
    private wave() { pulse.r = 0; pulse.k = 1; uni.uPulse.value.set(this.target.position.x, this.target.position.z + 1.5, 0, 1); }
    /** Each tap turns the dial one channel; the third one lands on the project. */
    hit() {
      if (this.found) return false;
      this.hits++;
      this.jolt = 1;
      this.spin += 1.15;
      shake = 0.4;
      this.wave();
      this.screen.load();
      this.screen.noise = 1 - this.hits * 0.27;
      this.screen.on = 0.25;
      if (this.hits >= 3) { this.found = true; return true; }
      return false;
    }
    reveal() { if (!this.found) { this.found = true; this.spin += 2.4; this.screen.load(); this.wave(); } }
    focus(out: Pose, aspect: number) { this.screen.focus(out, aspect); }
    browse(by: number) { this.screen.browse(by); }
    dispose() { this.screen.dispose(); }
    update(f: Frame, near: boolean) {
      if (near) this.screen.load();
      this.screen.update(f.time, f.dt, near);
      if (this.found) this.screen.noise = damp(this.screen.noise, 0, 3, f.dt);
      this.hover = damp(this.hover, this.hovered ? 1 : 0, 9, f.dt);
      this.jolt = damp(this.jolt, 0, 6, f.dt);
      this.knobs.forEach((k, i) => (k.rotation.z = damp(k.rotation.z, -this.spin * (i ? 0.6 : 1), 9, f.dt)));
      this.target.scale.setScalar(1 + this.hover * 0.03 - this.jolt * 0.035);
      this.target.rotation.z = Math.sin(f.time * 47) * this.jolt * 0.014;
      this.glow = 15 + (this.found ? 7 : 5 * Math.sin(f.time * 19) * Math.sin(f.time * 7)) + this.jolt * 40;
    }
  }

  /** A dead or static-filled set that only holds the tower up. */
  const filler: LiveScreen[] = [];
  const stacks = new Map<string, { m: THREE.Material; g: THREE.BufferGeometry[] }>();
  const prop = (x: number, y: number, z: number, yaw: number, w: number, shell: string, on: boolean) => {
    const c = cabinet(w, w / 1.36);
    const g = new THREE.Group();
    const mats: [THREE.BufferGeometry, THREE.Material][] = [[c.shell, plastic(shell)], [c.lip, charcoal], [c.trim, charcoal], [c.keys, cream], [c.knobA, chrome], [c.knobB, gold]];
    const s = new LiveScreen({ slug: "", image: "", aspect: 1.36 }, w, fog, { gain: on ? 0.8 : 1, crt: 0.2 });
    s.mesh.geometry.dispose();
    s.mesh.geometry = c.glass as THREE.PlaneGeometry;
    s.target = on ? 1 : 0;
    s.noise = on ? 1 : 0;
    filler.push(s);
    g.add(s.mesh);
    g.position.set(x, y - c.bottom, z);
    g.rotation.y = yaw;
    g.updateMatrix();
    // The cabinets never move: gathered by material and by stretch of the way, they are drawn in a few goes.
    for (const [geo, m] of mats) { const k = `${m.uuid}${Math.floor(z / 18)}`; if (!stacks.has(k)) stacks.set(k, { m, g: [] }); stacks.get(k)!.g.push(geo.applyMatrix4(g.matrix)); }
    scene.add(g);
    return y - c.bottom + c.top;
  };
  const RED = "#d94f34", TEAL = "#1d8f8a", SAND = "#e2d3b4", PLUM = "#5a3b6b", ROSE = "#c2497d";
  yield;
  const y1 = prop(-4.1 * nx, FLOOR, -13.2, 0.5, 2.5 * nw, SAND, true);
  yield;
  const y2 = prop(4.4 * nx, FLOOR, -25.4, -0.38, 2.7 * nw, PLUM, false);
  yield;
  const y3 = prop(-4 * nx, FLOOR, -37.4, 0.52, 2.4 * nw, RED, true);
  yield;
  const sets: Set[] = [];
  sets.push(new Set(src[0], new THREE.Vector3(-4.1 * nx, y1, -13), 0.42, 3.5 * nw, RED, [0.05 * WALK, 0.38 * WALK]));
  yield;
  sets.push(new Set(src[1], new THREE.Vector3(4.3 * nx, y2, -25.2), -0.44, 3.6 * nw, TEAL, [0.32 * WALK, 0.62 * WALK]));
  yield;
  sets.push(new Set(src[2], new THREE.Vector3(-3.9 * nx, y3, -37.2), 0.4, 3.5 * nw, SAND, [0.56 * WALK, 0.83 * WALK]));
  yield;
  // Neighbours: smaller towers that make the towers feel like a place.
  for (const [x, z, a, w, n] of [[-8.6, -10.5, 0.75, 1.9, 3], [7.6, -11.5, -0.6, 2.1, 2], [8.9, -20, -0.7, 1.8, 3], [-7.8, -23, 0.65, 2.2, 2], [-8.6, -31.5, 0.6, 1.8, 3], [8, -34.5, -0.55, 2.2, 2], [7.2, -43.5, -0.5, 1.9, 3], [-8.4, -45, 0.55, 2, 2]] as const) {
    yield;
    let y = FLOOR;
    // One cabinet at a time: two or three in a go would hold up a slow phone for several frames.
    for (let i = 0; i < n; i++) { yield; y = prop(x + rnd(-0.12, 0.12), y, z + rnd(-0.1, 0.1), a + rnd(-0.16, 0.16), w * (1 - i * 0.09), [RED, TEAL, SAND, PLUM, ROSE][Math.floor(r() * 5)], r() < 0.6); }
  }

  for (const { m, g } of stacks.values()) { yield; const x = new THREE.Mesh(merge(g), m); x.castShadow = x.receiveShadow = true; scene.add(x); }

  yield;
  // ---------- printed tape ----------
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const inks: [string, string, string][] = [["#e5583a", "#1a1016", "#f6c65a"], ["#f0b63c", "#1a1016", "#c2392b"], ["#1f9c96", "#f7edd8", "#0d4a50"], ["#efe4cc", "#1a1016", "#1f9c96"], ["#c94f86", "#1a1016", "#f6c65a"]];
  const tapes = inks.map(([a, b, c], i) => {
    const { t, ratio } = tapeTexture(words[i % words.length], a, b, c, family);
    return { t, ratio, m: new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.5, metalness: 0 }) };
  });
  yield;
  const lay = (k: number, w: number, tilt: THREE.Vector3, ...p: THREE.Vector3[]) => {
    const m = new THREE.Mesh(tapeGeometry(p, w, tapes[k].ratio, tilt), tapes[k].m);
    m.castShadow = true;
    m.frustumCulled = false;
    scene.add(m);
  };
  const up = V(0, 1, 0.12);
  lay(0, 0.95, up, V(-34, -3.6, -19), V(-15, 1.4, -16.8), V(-6, 3.9, -16), V(2, 6.6, -16.8), V(14, 10, -18.5), V(34, 16, -22));
  lay(1, 0.85, up, V(-34, 15.5, -19), V(-14, 9.6, -17.2), V(-3, 7.4, -17), V(5, 5.6, -18.6), V(15, 2.6, -20), V(34, -3.4, -23));
  lay(2, 1.05, up, V(-34, 9, -32), V(-13, 8, -29.5), V(-2, 7.2, -28.6), V(6, 4.8, -28.2), V(14, 1.4, -28.5), V(34, -5, -30));
  lay(3, 0.8, up, V(-34, -3, -26), V(-13, 1.8, -28), V(-3, 5.4, -30.2), V(8, 8.2, -29.4), V(15, 10, -28.4), V(34, 14, -27));
  lay(4, 1, up, V(-34, -4, -44), V(-14, 2.2, -41.5), V(-6, 4.6, -40.4), V(4, 7.8, -41.5), V(14, 10.4, -43), V(34, 16, -46));
  lay(0, 0.8, up, V(-34, 17, -45), V(-13, 10.4, -42.5), V(-2, 8, -42.8), V(7, 5.2, -42.8), V(15, 2.8, -44), V(34, -3, -47));

  yield;
  // ---------- wire globe ----------
  const globe = new THREE.Group();
  const R = 5.2;
  const beacon = new THREE.Group();
  const arcs: THREE.ShaderMaterial[] = [];
  const arcFade = { value: 1 };
  {
    const at = (lat: number, lon: number, rad = R) => { const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180; return V(Math.cos(a) * Math.sin(b) * rad, Math.sin(a) * rad, Math.cos(a) * Math.cos(b) * rad); };
    const wire: number[] = [];
    const line = (f: (t: number) => THREE.Vector3, n: number) => { for (let i = 0; i < n; i++) wire.push(...f(i / n).toArray(), ...f((i + 1) / n).toArray()); };
    for (let lat = -75; lat <= 75; lat += 15) line((t) => at(lat, t * 360), 96);
    for (let lon = 0; lon < 360; lon += 15) line((t) => at(-90 + t * 180, lon), 60);
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
    globe.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#e9dcc4", transparent: true, opacity: 0.42, fog: false })));
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32), new THREE.MeshStandardMaterial({ color: "#1b1220", roughness: 0.45, metalness: 0.3, fog: false })));
    // Tashkent: 41.3 N, 69.24 E.
    const home = at(41.3, 69.24);
    const n = home.clone().normalize();
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb84a").multiplyScalar(3), fog: false }));
    beacon.add(pin);
    for (const s of [0.36, 0.62]) {
      const star = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, q = i % 2 ? s * 0.74 : s; return V(Math.cos(a) * q, Math.sin(a) * q, 0.02); })), new THREE.LineBasicMaterial({ color: "#ffcf7a", transparent: true, fog: false }));
      beacon.add(star);
    }
    beacon.position.copy(home).multiplyScalar(1.008);
    beacon.quaternion.setFromUnitVectors(V(0, 0, 1), n);
    globe.add(beacon);
    // Signals leaving home, in no particular direction.
    for (let i = 0; i < 9; i++) {
      const end = at(rnd(-35, 65), 69 + rnd(-105, 95));
      const mid = home.clone().add(end).normalize().multiplyScalar(R * (1.12 + home.distanceTo(end) * 0.045));
      const tube = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(home, mid, end), 48, 0.022, 5);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: time, uK: arcFade, uO: { value: r() } }, vertexShader: "varying float vU; void main(){ vU=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying float vU; uniform float uT,uO,uK; void main(){ float h=fract(uT*.22+uO)*1.5; float a=smoothstep(h-.45,h,vU)*step(vU,h); gl_FragColor=vec4(vec3(1.6,.95,.36)*(a*1.6+.16)*uK,1.); }" });
      arcs.push(m);
      globe.add(new THREE.Mesh(tube, m));
    }
    // Turned so that home faces the visitor.
    globe.rotation.order = "XYZ";
    globe.position.copy(GLOBE);
    scene.add(globe);
    const plinth = new THREE.Mesh(merge([new THREE.CylinderGeometry(2.1, 2.5, 0.5, 48).translate(GLOBE.x, 0.05, GLOBE.z), new THREE.TorusGeometry(2.3, 0.06, 10, 64).rotateX(Math.PI / 2).translate(GLOBE.x, 0.32, GLOBE.z)]), charcoal);
    scene.add(plinth);
  }
  yield;
  const globeLight = new THREE.PointLight("#ffb765", 90, 26, 1.7);
  globeLight.position.copy(GLOBE).add(V(0, 1, 9));
  scene.add(globeLight);

  // The star itself: eight points, like the lattices in the city.
  const STAR_Z = GLOBE.z + R + 0.34;
  const star = new THREE.Group();
  star.position.set(0, GLOBE.y, STAR_Z);
  const starShape = (s: number) => new THREE.Shape(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, q = i % 2 ? s * 0.765 : s; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); }));
  const surface = makePortalSurface(1, 1, 2);
  surface.geometry.dispose();
  surface.geometry = new THREE.ShapeGeometry(starShape(1.7)) as unknown as THREE.PlaneGeometry;
  { const p = surface.geometry.attributes.position, uv = surface.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.4 + 0.5, p.getY(i) / 3.4 + 0.5); }
  surface.material.uniforms.uA.value.set("#5a2a10");
  surface.material.uniforms.uB.value.set("#ffb84a");
  const rimShape = starShape(1.86);
  rimShape.holes.push(new THREE.Path(starShape(1.68).getPoints()));
  const rimM = new THREE.MeshBasicMaterial({ color: "#ffc261", fog: false });
  const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(rimShape, { depth: 0.05, bevelEnabled: false }), rimM);
  star.add(surface, rim);
  if (withPortal) scene.add(star);

  const dust = makeMotes({ count: Math.round(260 * detail), box: V(22, 11, 22), size: 0.026, color: "#ffd9a6", color2: "#8fe6dc", fall: V(0.05, 0.05, 0.03), sway: 0.6, soft: true, additive: true, opacity: 0.6 });
  scene.add(dust);

  const K: [number, number][] = [[0, 0], [0.1, -2.6], [0.28, -6.2], [0.4, -14], [0.52, -18], [0.64, -26.5], [0.76, -30.2], [0.88, -42], [1, -48]];
  const zAt = (t: number) => {
    let i = 1;
    while (i < K.length - 1 && t > K[i][0]) i++;
    const [t0, z0] = K[i - 1], [t1, z1] = K[i];
    const m = (a: number) => { const [p0, q0] = K[Math.max(0, a - 1)], [p1, q1] = K[Math.min(K.length - 1, a + 1)]; return (q1 - q0) / (p1 - p0); };
    const d = t1 - t0, u = clamp((t - t0) / d), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * z0 + (u3 - 2 * u2 + u) * d * m(i - 1) + (-2 * u3 + 3 * u2) * z1 + (u3 - u2) * d * m(i);
  };
  const xAt = (z: number) => 0.7 * smooth(-3, -10, z) * (1 - smooth(-14, -20, z)) - 0.8 * smooth(-16, -22, z) * (1 - smooth(-26, -32, z)) + 0.7 * smooth(-28, -34, z) * (1 - smooth(-38, -46, z));
  const pose = (at: number, out: Pose) => {
    const t = Math.min(1, at / WALK), fly = clamp((at - WALK) / (1 - WALK));
    const z = zAt(t);
    const rise = smooth(-3, -9, z);
    const end = smooth(-38, -47, z);
    out.pos.set(xAt(z), EYE + rise * 1.15 + end * 1.5, z);
    const calm = smooth(0, -3, z);
    let lx = xAt(z - 9), ly = EYE + rise * 1.7;
    const glance = (a: number, b: number, c: number, d: number, p: THREE.Vector3) => {
      const w = smooth(a, b, z) * (1 - smooth(c, d, z)) * 0.6;
      const dir = p.clone().sub(out.pos).normalize().multiplyScalar(9);
      lx = lerp(lx, out.pos.x + dir.x, w);
      ly = lerp(ly, out.pos.y + dir.y, w);
    };
    glance(-1, -5, -8.5, -13, sets[0].target.position);
    glance(-13, -17, -20.5, -25.5, sets[1].target.position);
    glance(-25.5, -29.5, -32.5, -37.5, sets[2].target.position);
    lx = lerp(lx, GLOBE.x, end);
    ly = lerp(ly, lerp(out.pos.y, GLOBE.y, 0.42), end);
    out.look.set(lerp(out.pos.x, lx, calm), lerp(EYE, ly, calm), z - 9);
    // Up to the star over Tashkent and through it, level at the end.
    if (fly) {
      const e = fly * fly * (1.6 - 0.6 * fly), up = smooth(0, 0.8, fly);
      out.pos.lerp(new THREE.Vector3(0, GLOBE.y, STAR_Z), e);
      out.pos.y = lerp(EYE + 1.15 + 1.5, GLOBE.y, up);
      out.look.lerp(new THREE.Vector3(0, GLOBE.y, out.pos.z - 9), up);
    }
  };

  const world: Signal = {
    scene, pose, screens: sets,
    sounds: { tap: "dial", done: "tune", step: () => ["key", 0.42, 0.78] },
    poke(x, z) {
      const k = floor.userData.at(x, z);
      if (!k) return false;
      finger = (finger + 1) % pressed.length;
      uni.uPress.value[finger].set(k.x, k.z, 0);
      pressed[finger] = 0;
      const c = uni.uFoot.value, far = Math.hypot(k.x - c.x, k.z - c.z);
      cue("key", { gain: 1 / (1 + far * 0.05), pan: (k.x - c.x) / (6 + far) });
      return true;
    },
    envFrom: studio, envIntensity: 0.85,
    portal: withPortal ? { origin: V(0, GLOBE.y - ROOM_EYE, STAR_Z), surface, from: WALK + 0.03 } : undefined,
    grade: { lift: new THREE.Color(0.012, 0.006, 0.016), gain: new THREE.Color(1.02, 1, 0.98), saturation: 1.08, contrast: 1.08, exposure: 1.1, vignette: 0.24, grain: 0.006, bloom: 0.26, rays: 0, crt: 0.07, ao: 0.6 },
    shake: () => shake,
    setHover: (s) => sets.forEach((x) => (x.hovered = x.slug === s)),
    update(f) {
      time.value = f.time;
      const c = f.camera.position;
      uni.uFoot.value.set(c.x, 0, c.z - 1.6);
      pulse.r += f.dt * 11;
      pulse.k = damp(pulse.k, 0, 1.5, f.dt);
      uni.uPulse.value.z = pulse.r;
      uni.uPulse.value.w = pulse.k;
      // Down at once, held for a moment, then up on its spring.
      pressed.forEach((t, i) => { pressed[i] = t += f.dt; uni.uPress.value[i].z = t < 0.04 ? t / 0.04 : t < 0.11 ? 1 : Math.exp(-(t - 0.11) * 13) * Math.cos((t - 0.11) * 24); });
      const u = (dust.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = f.time;
      u.uCam.value.copy(c);
      // Seen through the gate the camera stands before the beginning; the map for the beginning is there already.
      const sz = Math.round((Math.min(c.z, 0) - 9) / 4) * 4;
      if (key.target.position.z !== sz) {
        key.target.position.set(0, 1, sz);
        key.position.set(7, 24, sz + 12);
        key.target.updateMatrixWorld();
        key.shadow.needsUpdate = true;
      }
      sets.forEach((s) => s.update(f, f.active && Math.abs(s.target.position.z - c.z) < 24));
      const next = sets.reduce((b, s, i) => (Math.abs(s.front.z - c.z + 5) < Math.abs(sets[b].front.z - c.z + 5) ? i : b), 0);
      if (lit < 0) lit = next;
      // It fades before it moves on.
      lamp.intensity = damp(lamp.intensity, lit === next ? sets[lit].glow : 0, lit === next ? 12 : 9, f.dt);
      if (lit !== next && lamp.intensity < 0.4) lit = next;
      lamp.position.copy(sets[lit].front);
      filler.forEach((s, i) => s.update(f.time + i * 3.1, f.dt, false));
      tapes.forEach((t, i) => (t.t.offset.x = f.time * 0.022 * (i % 2 ? -1 : 1)));
      // It stops swaying and turns Tashkent to the visitor as they come up to it.
      const come = withPortal ? smooth(WALK - 0.06, WALK + 0.02, f.t) : 0;
      globe.rotation.y = (-69.24 * Math.PI) / 180 + Math.sin(f.time * 0.17) * 0.32 * (1 - come);
      globe.rotation.x = lerp(0.36, (41.3 * Math.PI) / 180, come);
      const grown = smooth(WALK - 0.02, WALK + 0.05, f.t);
      arcFade.value = 1 - smooth(0.2, 0.8, grown);
      beacon.visible = grown < 0.6;
      star.visible = grown > 0.001;
      star.scale.setScalar(Math.max(0.001, grown));
      star.rotation.z = (1 - grown) * 1.2;
      rimM.color.set("#ffc261").multiplyScalar(1.5 + 0.35 * Math.sin(f.time * 2.6));
      surface.material.uniforms.uTime.value = f.time;
      surface.material.uniforms.uOpen.value = withPortal ? smooth(WALK + 0.04, WALK + 0.11, f.t) : 0;
      const b = 1 + 0.16 * Math.sin(f.time * 2.6);
      beacon.children.forEach((o, i) => { if (i) { o.scale.setScalar(b + (i - 1) * 0.1); o.rotation.z = f.time * (i === 1 ? 0.3 : -0.2); } });
      shake = damp(shake, 0, 6, f.dt);
    },
    dispose() { sets.forEach((s) => s.dispose()); filler.forEach((s) => s.dispose()); tapes.forEach((t) => t.t.dispose()); (floor.userData.sheet as THREE.Texture).dispose(); },
  };
  return world;
}
