import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LiveScreen, type ScreenSource } from "./screens";
import { makeMotes, makePortalSurface, makeSky } from "./parts";
import { TILE, tileArray, tileCube, tileMaterial } from "./voxelTiles";
import { buildTerrain, GLADE_Z, pathX, PORTAL_Z, WATER } from "./voxelTerrain";
import type { Quality } from "./quality";
import { backOut, canvas, chunked, clamp, damp, lerp, rng, sliced, smooth, type Building, type Frame, type Pose, type ScreenHandle, type World } from "./util";

export interface PortalInfo {
  /** Threshold frame: camera poses relative to this carry over into the next world. */
  origin: THREE.Vector3;
  surface: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Local progress from which the next world is worth rendering. */
  from: number;
}

const EYE = 1.72;
const BASE = 9;

/** Mason's mallet: # head, + brass band, | handle. */
const PICK = [
  "..#########..", "..#+#####+#..", "..#+#####+#..", "..#+#####+#..", "..#########..", ".....|||.....",
  "......|......", "......|......", "......|......", "......|......", "......|......", ".....+++.....",
];

export function* createVoxelWorld(src: [ScreenSource, ScreenSource, ScreenSource], ores: [string, string, string], quality: Quality, narrow = false): Building<World & { portal: PortalInfo }> {
  const { detail } = quality;
  // Upright phones see a narrow slice, so the three blocks stand closer and smaller.
  const spread = narrow ? 4 : 6;
  const size = narrow ? 0.76 : 1;
  const scene = new THREE.Scene();
  const fogC = new THREE.Color("#f0c79c");
  const fog = new THREE.FogExp2(fogC, 0.0105);
  scene.fog = fog;
  const sunDir = new THREE.Vector3(-0.62, 0.42, -0.66).normalize();
  const time = { value: 0 };

  const sky = makeSky({ top: "#3c78c4", mid: "#a9c4d8", low: "#ffcf98", sunColor: "#ffb765", sun: sunDir, sunSize: 0.045 });
  scene.add(sky);
  scene.add(new THREE.HemisphereLight("#cfe0ff", "#a07a4e", 1.75));
  const sun = new THREE.DirectionalLight("#ffc987", 4.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality.shadow);
  const sc = sun.shadow.camera;
  Object.assign(sc, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  // Soft bounce from the visitor's side, so faces in shade keep their texture.
  const fill = new THREE.DirectionalLight("#ffd9c0", 0.95);
  fill.position.set(0.4, 0.5, 1);
  scene.add(fill);

  const tiles = tileArray(ores);
  const solidMat = tileMaterial(tiles, { time });
  const leafMat = tileMaterial(tiles, { cutout: true, time });
  yield;
  const terrain = yield* buildTerrain(detail, spread);
  const ground = new THREE.Mesh(terrain.solid, solidMat);
  ground.castShadow = ground.receiveShadow = true;
  const leaves = new THREE.Mesh(terrain.leaves, leafMat);
  leaves.castShadow = leaves.receiveShadow = true;
  yield;
  scene.add(yield* sliced(ground, 22), yield* sliced(leaves, 22));

  yield;
  // ---- stream ----
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 34).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uTime: time, uFogC: { value: fogC }, uFogD: { value: fog.density }, uSun: { value: sunDir }, uSky: { value: new THREE.Color("#9cc3dd") }, uLow: { value: new THREE.Color("#ffd3a0") } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform float uTime,uFogD; uniform vec3 uFogC,uSun,uSky,uLow;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=floor(vW.xz*8.)/8.; float a=n(p*1.3+vec2(uTime*.7,uTime*.2)), b=n(p*1.3+vec2(9.-uTime*.5,uTime*.4));
          vec3 N=normalize(vec3((a-.5)*.55,1.,(b-.5)*.55)); vec3 V=normalize(cameraPosition-vW); float fr=.12+.88*pow(1.-max(dot(N,V),0.),4.);
          vec3 R=reflect(-V,N); vec3 s=mix(uLow,uSky,smoothstep(0.,.5,R.y)); float sp=pow(max(dot(R,uSun),0.),140.);
          vec3 c=mix(vec3(.05,.24,.27),s,fr)+vec3(1.,.8,.5)*sp*5.+step(.8,a*b*2.2)*.12;
          float d=length(cameraPosition-vW); c=mix(c,uFogC,1.-exp(-uFogD*uFogD*d*d)); gl_FragColor=vec4(c,.84); }`,
    }),
  );
  water.position.set(0, WATER + 0.9, -27);
  scene.add(water);

  // ---- grass tufts and flowers: crossed cards ----
  {
    const { c, g } = canvas(64, 16);
    const r = rng(3);
    const px = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const greens = ["#2f8577", "#4fa287", "#a5c983"];
    for (let k = 0; k < 9; k++) { let x = 2 + r() * 12; const hh = 6 + r() * 9; const lean = (r() - 0.5) * 0.5; for (let y = 0; y < hh; y++) { px(Math.floor(x), 15 - y, greens[Math.min(2, Math.floor((y / hh) * 3))]); x += lean; } }
    [["#f6c945", "#e8993a"], ["#e8503f", "#b52f2a"], ["#ffffff", "#f6c945"]].forEach(([a, b], i) => {
      const o = 16 * (i + 1) + 8;
      for (let y = 0; y < 8; y++) px(o, 15 - y, greens[y % 2]);
      px(o + 1, 12, greens[1]); px(o - 1, 11, greens[1]);
      for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, -2]]) px(o + dx, 7 + dy, a);
      px(o, 7, b);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.PlaneGeometry(0.95, 0.95).translate(0, 0.475, 0);
    const cross = mergeGeometries([card.clone().rotateY(Math.PI / 4), card.clone().rotateY(-Math.PI / 4)])!;
    cross.attributes.normal.array.fill(0);
    for (let i = 0; i < cross.attributes.normal.count; i++) cross.attributes.normal.setY(i, 1);
    const n = terrain.spots.length;
    const kind = new Float32Array(n);
    const inst = new THREE.InstancedMesh(cross, undefined, n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    terrain.spots.forEach((p, i) => {
      kind[i] = r() < 0.86 ? 0 : 1 + Math.floor(r() * 3);
      const s = 0.75 + r() * 0.5;
      inst.setMatrixAt(i, m4.compose(p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 3), new THREE.Vector3(s, s, s)));
    });
    cross.setAttribute("kind", new THREE.InstancedBufferAttribute(kind, 1));
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = time;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float kind; uniform float uTime;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv=vec2((uv.x+kind)*.25,uv.y);")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.x+=uv.y*.12*sin(uTime*1.8+instanceMatrix[3].x*.6+instanceMatrix[3].z*.4);");
    };
    // Both sides of a blade take the light from above.
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (s, r) => { prev.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=normalize(vNormal);"); };
    inst.material = mat;
    inst.receiveShadow = true;
    scene.add(yield* chunked(inst, 22));
  }

  yield;
  // ---- blocky clouds ----
  const clouds = new THREE.Group();
  {
    const r = rng(21);
    const boxes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 15; i++) {
      const cx = (r() - 0.5) * 260, cz = 30 - r() * 290;
      for (let k = 0; k < 7; k++) {
        const w = 6 + Math.floor(r() * 5) * 3, d = 6 + Math.floor(r() * 4) * 3;
        boxes.push(new THREE.BoxGeometry(w, 3, d).translate(cx + Math.round((r() - 0.5) * 8) * 3, 62 + Math.floor(r() * 2) * 3, cz + Math.round((r() - 0.5) * 5) * 3));
      }
    }
    const m = new THREE.Mesh(mergeGeometries(boxes)!, new THREE.MeshLambertMaterial({ color: "#fff4ea", emissive: "#d9a98a", emissiveIntensity: 0.42, transparent: true, opacity: 0.93, fog: false }));
    clouds.add(m);
    scene.add(clouds);
  }

  yield;
  // ---- lamp foxes: long-eared critters with a glowing tail ----
  const critters: { g: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D; seed: number }[] = [];
  for (const [x, z, a] of [[4.5, -9, -2.2], [-5.5, -40, 2.2], [7, -84, -2.4], [-6, -92, 1.6], [10.5, -56, -1.9]] as const) {
    const g = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: "#5a4f8c", roughness: 1 });
    const cream = new THREE.MeshStandardMaterial({ color: "#f3dfc4", roughness: 1 });
    const dark = new THREE.MeshBasicMaterial({ color: "#1b1626" });
    const lamp = new THREE.MeshStandardMaterial({ color: "#ffd48a", emissive: "#ffab3d", emissiveIntensity: 3 });
    const add = (p: THREE.Object3D, w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(px, py, pz);
      b.castShadow = true;
      p.add(b);
      return b;
    };
    add(g, 0.46, 0.42, 0.95, 0, 0.46, 0, fur);
    add(g, 0.38, 0.14, 0.8, 0, 0.24, 0.02, cream);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, 0.13, 0.3, 0.13, sx * 0.15, 0.15, sz * 0.34, dark);
    const head = new THREE.Group();
    head.position.set(0, 0.74, 0.55);
    add(head, 0.5, 0.42, 0.4, 0, 0, 0, fur);
    add(head, 0.26, 0.18, 0.2, 0, -0.1, 0.28, cream);
    for (const s of [-1, 1]) {
      add(head, 0.13, 0.62, 0.09, s * 0.17, 0.48, -0.08, fur).rotation.z = -s * 0.22;
      add(head, 0.07, 0.1, 0.02, s * 0.15, 0.04, 0.21, dark);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.6, -0.48);
    add(tail, 0.14, 0.14, 0.5, 0, 0.12, -0.22, fur).rotation.x = 0.7;
    add(tail, 0.26, 0.26, 0.26, 0, 0.36, -0.46, lamp);
    g.add(head, tail);
    const wx = pathX(z) + x;
    g.position.set(wx, terrain.ground(wx, z), z);
    g.rotation.y = a;
    critters.push({ g, head, tail, seed: Math.abs(x * z) });
    scene.add(g);
  }

  const petals = makeMotes({ count: Math.round(420 * detail), box: new THREE.Vector3(36, 16, 36), size: 0.085, color: "#ffc4da", color2: "#ff9dbf", fall: new THREE.Vector3(0.5, -0.75, 0.2), sway: 0.6 });
  const pollen = makeMotes({ count: Math.round(260 * detail), box: new THREE.Vector3(24, 10, 24), size: 0.05, color: "#ffe2a8", fall: new THREE.Vector3(0.1, 0.06, 0), sway: 0.9, soft: true, additive: true, opacity: 0.8 });
  scene.add(petals, pollen);

  const lamps = terrain.lanterns.slice(0, 3).map(() => {
    const l = new THREE.PointLight("#ffb050", 16, 11, 2);
    scene.add(l);
    return l;
  });

  // ---- the three project blocks ----
  const cracks = [1, 2].map((stage) => {
    const { c, g } = canvas(16, 16);
    const r = rng(40);
    g.fillStyle = "rgba(8,6,10,.92)";
    for (let k = 0; k < 4 + stage * 4; k++) {
      let x = 7.5, y = 7.5;
      const a = (k / (4 + stage * 4)) * Math.PI * 2 + r();
      for (let i = 0; i < 3 + stage * 4; i++) { g.fillRect(Math.round(x), Math.round(y), 1, 1); x += Math.cos(a) + (r() - 0.5) * 1.5; y += Math.sin(a) + (r() - 0.5) * 1.5; }
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    return t;
  });
  const gx = Math.round(pathX(GLADE_Z)) + 0.5;
  const spots = [
    { p: new THREE.Vector3(gx - spread, 11, GLADE_Z + 0.5), ry: 0.42, w: [0.27, 0.7] as [number, number] },
    { p: new THREE.Vector3(gx, 11, GLADE_Z - 3.5), ry: 0, w: [0.27, 0.72] as [number, number] },
    { p: new THREE.Vector3(gx + spread, 11, GLADE_Z + 0.5), ry: -0.42, w: [0.27, 0.7] as [number, number] },
  ];
  const DEBRIS = Math.round(lerp(40, 110, detail));
  const swing = { v: 0 };
  let shake = 0;

  class Block implements ScreenHandle {
    slug: string;
    target = new THREE.Group();
    anchor: THREE.Vector3;
    window: [number, number];
    found = false;
    hover = 0;
    hovered = false;
    private hits = 0;
    private since = 0;
    private jolt = 0;
    private cube: THREE.Mesh;
    private crack: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    private edge: THREE.LineSegments;
    private light: THREE.PointLight;
    private bits: THREE.InstancedMesh;
    private vel: THREE.Vector3[] = [];
    private pos: THREE.Vector3[] = [];
    private rot: THREE.Vector3[] = [];
    screen: LiveScreen;
    frame = new THREE.Group();
    private spot;
    constructor(i: number) {
      this.spot = spots[i];
      this.slug = src[i].slug;
      this.window = this.spot.w;
      this.anchor = this.spot.p.clone().add(new THREE.Vector3(0, 3, 0));
      const layer = TILE.oreA + i;
      this.cube = new THREE.Mesh(tileCube(2.1, layer, 1.5), solidMat);
      this.cube.castShadow = true;
      this.crack = new THREE.Mesh(new THREE.BoxGeometry(2.13, 2.13, 2.13), new THREE.MeshBasicMaterial({ transparent: true, map: cracks[0], opacity: 0, depthWrite: false }));
      this.edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.16, 2.16, 2.16)), new THREE.LineBasicMaterial({ color: "#fff6e6", transparent: true, opacity: 0 }));
      this.target.add(this.cube, this.crack, this.edge);
      this.target.position.copy(this.spot.p);
      this.light = new THREE.PointLight(ores[i], 26, 12, 1.8);
      this.light.position.copy(this.spot.p).add(new THREE.Vector3(0, 1.6, 1.8));
      this.bits = new THREE.InstancedMesh(tileCube(0.3, layer, 0.9), solidMat, DEBRIS);
      this.bits.visible = false;
      this.bits.frustumCulled = false;
      this.screen = new LiveScreen(src[i], 4.7, fog, { gain: 1.08, phase: i * 0.9 });
      this.screen.mesh.position.z = 0.17;
      const wood = tileMaterial(tiles);
      const h = 4.7 / src[i].aspect;
      // Frame of small plank cubes, with gold corners.
      const parts: THREE.BufferGeometry[] = [];
      const u = 0.235;
      const nx = Math.round(4.7 / u) + 2, ny = Math.round(h / u) + 2;
      for (let x = 0; x < nx; x++) for (const y of [0, ny - 1]) parts.push(tileCube(u, x < 2 || x > nx - 3 ? TILE.lantern : TILE.planks, x < 2 || x > nx - 3 ? 0.6 : 0).translate((x - (nx - 1) / 2) * u, (y - (ny - 1) / 2) * u, 0));
      for (let y = 1; y < ny - 1; y++) for (const x of [0, nx - 1]) parts.push(tileCube(u, y < 2 || y > ny - 3 ? TILE.lantern : TILE.planks, y < 2 || y > ny - 3 ? 0.6 : 0).translate((x - (nx - 1) / 2) * u, (y - (ny - 1) / 2) * u, 0));
      const back = new THREE.Mesh(new THREE.BoxGeometry(4.75, h + 0.05, 0.16), new THREE.MeshStandardMaterial({ color: "#1a1512", roughness: 0.6 }));
      const fr = new THREE.Mesh(mergeGeometries(parts)!, wood);
      fr.castShadow = back.castShadow = true;
      this.frame.add(back, fr, this.screen.mesh);
      this.frame.position.copy(this.spot.p).add(new THREE.Vector3(0, 2.1, 0));
      this.frame.rotation.y = this.spot.ry;
      this.frame.visible = false;
      this.frame.traverse((o) => (o.userData.slug = this.slug));
      this.target.traverse((o) => (o.userData.slug = this.slug));
      scene.add(this.target, this.light, this.bits, this.frame);
    }
    hit() {
      if (this.found) return false;
      swing.v = 1;
      this.hits++;
      this.jolt = 1;
      shake = 0.5;
      if (this.hits >= 3) { this.burst(); return true; }
      this.crack.material.map = cracks[this.hits - 1];
      this.crack.material.opacity = 1;
      this.crack.material.needsUpdate = true;
      this.spray(8);
      return false;
    }
    reveal() { if (!this.found) this.burst(); }
    private spray(n: number) {
      const r = Math.random;
      this.bits.visible = true;
      for (let k = 0; k < n; k++) {
        const i = this.found ? k : (this.pos.length < DEBRIS ? this.pos.length : k);
        this.pos[i] = this.target.position.clone().add(new THREE.Vector3((r() - 0.5) * 2, (r() - 0.5) * 2, (r() - 0.5) * 2 + (this.found ? 0 : 1)));
        this.vel[i] = new THREE.Vector3((r() - 0.5) * 9, 2.5 + r() * 7, (r() - 0.3) * 8).multiplyScalar(this.found ? 1 : 0.5);
        this.rot[i] = new THREE.Vector3(r() * 6, r() * 6, 0.45 + r() * 0.9);
      }
    }
    private burst() {
      this.found = true;
      this.since = 0;
      shake = 1;
      this.spray(DEBRIS);
      this.target.visible = false;
      this.frame.visible = true;
      this.screen.load();
      this.screen.target = 1;
      this.target = this.frame;
      sun.shadow.needsUpdate = true;
    }
    focus(out: Pose, aspect: number) { this.screen.focus(out, aspect); }
    update(f: Frame, near: boolean) {
      const { time: tm, dt } = f;
      if (near) this.screen.load();
      this.screen.update(tm, dt, near);
      this.hover = damp(this.hover, this.hovered ? 1 : 0, 10, dt);
      this.jolt = damp(this.jolt, 0, 7, dt);
      if (!this.found) {
        const s = 1 + this.hover * 0.06 - this.jolt * 0.14;
        this.target.scale.setScalar(s * size);
        this.target.position.y = this.spot.p.y + 1.5 + Math.sin(tm * 1.4 + this.spot.p.x) * 0.12;
        this.target.rotation.y = this.spot.ry + Math.sin(tm * 0.5 + this.spot.p.x) * 0.22 + Math.sin(tm * 55) * this.jolt * 0.06;
        (this.edge.material as THREE.LineBasicMaterial).opacity = 0.25 + this.hover * 0.75;
        this.light.intensity = 24 + Math.sin(tm * 2.2 + this.spot.p.x) * 6 + this.jolt * 60;
      } else {
        this.since += dt;
        const k = backOut(clamp(this.since / 0.75));
        this.frame.scale.setScalar(Math.max(0.001, k) * (1 + this.hover * 0.025) * size);
        this.frame.position.y = this.spot.p.y + 2.35 + (1 - k) * -1.2 + Math.sin(tm * 1.1 + this.spot.p.x) * 0.07;
        this.frame.rotation.y = this.spot.ry + (1 - k) * 2.4 + Math.sin(tm * 0.6 + this.spot.p.x) * 0.03;
        this.light.intensity = 14 + 170 * Math.exp(-this.since * 4);
      }
      if (this.bits.visible) {
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
        for (let i = 0; i < DEBRIS; i++) {
          const p = this.pos[i], v = this.vel[i], ro = this.rot[i];
          if (!p) { this.bits.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
          v.y -= 21 * dt;
          p.addScaledVector(v, dt);
          const size = ro.z;
          if (p.y < BASE + 0.15 * size) { p.y = BASE + 0.15 * size; v.y *= -0.36; v.x *= 0.62; v.z *= 0.62; }
          const spin = Math.min(1, v.length() * 0.4);
          ro.x += dt * 5 * spin; ro.y += dt * 4 * spin;
          const fade = this.found ? 1 - smooth(5, 6.5, this.since) : 1;
          this.bits.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(ro.x, ro.y, 0)), new THREE.Vector3().setScalar(size * fade)));
        }
        this.bits.instanceMatrix.needsUpdate = true;
        if (this.found && this.since > 6.6) this.bits.visible = false;
      }
    }
    dispose() { this.screen.dispose(); }
  }
  const blocks: Block[] = [];
  for (const i of [0, 1, 2]) { yield; blocks.push(new Block(i)); }
  yield;

  // ---- the hand and its pickaxe ----
  const hand = new THREE.Group();
  {
    const px: THREE.BufferGeometry[] = [];
    PICK.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return;
      const b = new THREE.BoxGeometry(1, 1, 1.15).translate(x, -y, 0);
      const c = new THREE.Color(ch === "#" ? "#2c6f78" : ch === "+" ? "#e6b04a" : "#7a4a30");
      b.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: 24 }, () => [c.r, c.g, c.b]).flat(), 3));
      px.push(b);
    }));
    const pick = new THREE.Mesh(mergeGeometries(px)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
    pick.scale.setScalar(0.021);
    pick.position.set(-0.05, 0.13, -0.05);
    pick.rotation.set(-0.25, -0.75, 0.16);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), new THREE.MeshStandardMaterial({ color: "#26323b", roughness: 0.95 }));
    sleeve.position.set(0.05, -0.12, 0.26);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.115, 0.13), new THREE.MeshStandardMaterial({ color: "#c98f66", roughness: 0.9 }));
    fist.position.set(0.05, -0.12, -0.01);
    hand.add(pick, sleeve, fist);
    scene.add(hand);
  }

  yield;
  // ---- portal ----
  const px0 = Math.round(pathX(PORTAL_Z)) + 0.5;
  const origin = new THREE.Vector3(px0, 12, PORTAL_Z);
  const surface = makePortalSurface(6.3, 6.3, 0);
  surface.position.copy(origin).add(new THREE.Vector3(0, 3, -0.08));
  scene.add(surface);
  {
    // Two counter-set rings of carved stone; the outer one has three missing teeth.
    const fr: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const stone = (rad: number, size: number, z: number, glow: number) => fr.push(tileCube(size, TILE.gate, glow).rotateZ(a).translate(px0 + Math.cos(a) * rad, 15 + Math.sin(a) * rad, PORTAL_Z + z));
      stone(3.45, 0.92, 0, 1.5);
      if (i % 2 === 0 && ![2, 4, 14].includes(i)) stone(4.35, 0.8, -0.25, 0.7);
    }
    const m = new THREE.Mesh(mergeGeometries(fr)!, solidMat);
    m.castShadow = true;
    scene.add(m);
  }
  const portalLight = new THREE.PointLight("#4fe0cf", 90, 22, 1.7);
  portalLight.position.copy(origin).add(new THREE.Vector3(0, 3, 3));
  scene.add(portalLight);
  // The veil starts to open at 0.8; before that the next world would be drawn for nobody.
  const portal: PortalInfo = { origin, surface, from: 0.79 };

  // ---- walk ----
  const zAt = (t: number) => (t < 0.3 ? lerp(12, -47, t / 0.3) : t < 0.66 ? lerp(-47, -53.5, smooth(0.3, 0.66, t)) : lerp(-53.5, PORTAL_Z, Math.pow((t - 0.66) / 0.34, 1.35)));
  const xAt = (z: number) => lerp(pathX(z) + 0.5, px0, smooth(-96, -118, z)) + 3 * smooth(-54, -62, z) * smooth(-76, -68, z) + Math.sin(z * 0.11) * 0.25 * smooth(-118, -100, z);
  const pose = (t: number, out: Pose) => {
    const z = zAt(t);
    const y = BASE + EYE + 3 * smooth(PORTAL_Z + 8.5, PORTAL_Z + 2, z);
    out.pos.set(xAt(z), y, z);
    const end = smooth(-104, -119, z);
    const la = z - 9;
    out.look.set(lerp(xAt(la), out.pos.x, end), lerp(lerp(BASE + 2.1, 12.2, smooth(-36, -50, z) * smooth(-72, -58, z)), y, end) + 2.2 * smooth(-92, -108, z) * (1 - end), la);
  };

  const world: World & { portal: PortalInfo } = {
    scene,
    pose,
    portal,
    screens: blocks,
    sun: sunDir,
    grade: { lift: new THREE.Color(0.012, 0.01, 0.022), gain: new THREE.Color(1.05, 1.0, 0.95), saturation: 1.12, contrast: 1.16, exposure: 0.9, vignette: 0.34, grain: 0.012, bloom: 0.42, rays: 0.5, crt: 0, ao: 0.35 },
    update(f) {
      time.value = f.time;
      const c = f.camera.position;
      sky.position.copy(c);
      clouds.position.x = ((f.time * 0.7) % 260) - 60;
      (petals.material as THREE.ShaderMaterial).uniforms.uTime.value = f.time;
      (pollen.material as THREE.ShaderMaterial).uniforms.uTime.value = f.time;
      (petals.material as THREE.ShaderMaterial).uniforms.uCam.value.copy(c);
      (pollen.material as THREE.ShaderMaterial).uniforms.uCam.value.copy(c);
      // The shadow box follows in 8 m steps, so the map is redrawn rarely.
      const sz = Math.round((c.z - 16) / 8) * 8;
      if (sun.target.position.z !== sz) {
        sun.target.position.set(0, 9, sz);
        sun.position.copy(sun.target.position).addScaledVector(sunDir, 90);
        sun.target.updateMatrixWorld();
        sun.shadow.needsUpdate = true;
      }
      const near = [...terrain.lanterns].sort((a, b) => a.distanceToSquared(c) - b.distanceToSquared(c));
      lamps.forEach((l, i) => { l.position.copy(near[i]); l.intensity = 15 + Math.sin(f.time * 9 + i * 4) * 1.4; });
      for (const s of critters) { s.head.rotation.y = 0.7 * Math.sin(f.time * 0.5 + s.seed); s.tail.rotation.y = 0.45 * Math.sin(f.time * 2.1 + s.seed); }
      blocks.forEach((b) => b.update(f, f.t > 0.1 && f.t < 0.86));
      swing.v = damp(swing.v, 0, 7.5, f.dt);
      shake = damp(shake, 0, 6, f.dt);
      const k = Math.sin(clamp(swing.v) * Math.PI);
      const bob = f.time * 1.6;
      hand.position.set(0.43 - k * 0.24, -0.27 + Math.sin(bob) * 0.006 + k * 0.1, -0.62 - k * 0.12);
      hand.rotation.set(-k * 0.95, 0.12 + k * 0.55, 0);
      const asp = f.camera.aspect;
      hand.position.x *= clamp(asp / 1.6, 0.5, 1.15);
      hand.position.applyMatrix4(f.camera.matrixWorld);
      hand.quaternion.premultiply(f.camera.quaternion);
      hand.visible = f.active && f.t < 0.985;
      const u = surface.material.uniforms;
      u.uTime.value = f.time;
      u.uOpen.value = smooth(0.8, 0.965, f.t) * 1.02;
      portalLight.intensity = 80 + Math.sin(f.time * 3) * 18;
    },
    dispose() {
      blocks.forEach((b) => b.dispose());
      tiles.dispose();
    },
  };
  return Object.assign(world, { shake: () => shake, setHover: (slug: string | null) => blocks.forEach((b) => (b.hovered = b.slug === slug)) });
}
