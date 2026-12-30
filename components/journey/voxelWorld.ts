import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LiveScreen, type ScreenSource } from "./screens";
import { makeMotes, makePortalSurface } from "./parts";
import { cloudSky, Lamps, leafMaterial, type Glow } from "./nature";
import { Air, blockMaterial, detailTexture, stream, toolMaterial, turn, valleyLook } from "./voxelNature";
import { TILE, tileArray, tileCube } from "./voxelTiles";
import { borrowAtlas, Foliage } from "./weather";
import { boardsInView, buildTerrain, GLADE_Z, pathX, PORTAL_Z, WATER } from "./voxelTerrain";
import type { Quality } from "./quality";
import { backOut, canvas, chunked, clamp, damp, lent, lerp, rng, sliced, smooth, type Building, type Frame, type Later, type Pose, type ScreenHandle, type World } from "./util";

export interface PortalInfo {
  /** Threshold frame: camera poses relative to this carry over into the next world. */
  origin: THREE.Vector3;
  surface: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Local progress from which the next world is worth rendering. */
  from: number;
  /** Half the size of the gate, metres, where a star opens in it (crossing.ts). Without it `surface` itself is the window. */
  star?: number;
}

const EYE = 1.72;
const BASE = 9;

/** Mason's mallet: # head, + brass band, | handle. */
const PICK = [
  "..#########..", "..#+#####+#..", "..#+#####+#..", "..#+#####+#..", "..#########..", ".....|||.....",
  "......|......", "......|......", "......|......", "......|......", "......|......", ".....+++.....",
];

type Valley = World & { portal: PortalInfo };
export const createVoxelWorld = (src: [ScreenSource, ScreenSource, ScreenSource], ores: [string, string, string], quality: Quality, narrow = false) => lent((later, end) => valley(src, ores, quality, narrow, later, end));
function* valley(src: [ScreenSource, ScreenSource, ScreenSource], ores: [string, string, string], quality: Quality, narrow: boolean, later: Later, end: () => void): Building<Valley> {
  const { detail } = quality;
  // Upright phones see a narrow slice, so the three blocks stand closer and smaller.
  const spread = narrow ? 4 : 6;
  const size = narrow ? 0.76 : 1;
  const scene = new THREE.Scene();
  const air = new Air();
  const fog = new THREE.FogExp2(0xffffff, 0.0085);
  fog.color = air.fog;
  scene.fog = fog;
  const sunDir = new THREE.Vector3(-0.62, 0.42, -0.66).normalize();
  const time = { value: 0 };
  const hemi = new THREE.HemisphereLight("#ffffff", "#ffffff", 2.15);
  hemi.color = air.hemi;
  hemi.groundColor = air.bounce;
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#ffffff", 5.4);
  sun.color = air.sun;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality.shadow);
  const sc = sun.shadow.camera;
  Object.assign(sc, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  // Soft bounce from the visitor's side, so faces in shade keep their texture.
  const fill = new THREE.DirectionalLight("#d5e6f5", 0.8);
  fill.position.set(0.4, 0.5, 1);
  scene.add(fill);

  const tiles = tileArray(ores);
  later(() => tiles.dispose());
  yield;
  const grain = yield* detailTexture(quality.tier === "low" ? 256 : 512);
  later(() => grain.dispose());
  const { atlas, release } = yield* borrowAtlas(quality.tier === "low" ? 0.5 : 1);
  later(release);
  const skins = { tiles, detail: grain, atlas };
  const solidMat = blockMaterial(skins);
  const leafMat = blockMaterial(skins, true);
  const sky = cloudSky(air, sunDir, quality.tier === "low" ? 1024 : quality.tier === "mid" ? 2048 : 4096);
  scene.add(sky.dome);
  yield;
  const terrain = yield* buildTerrain(detail, spread);
  const gx = Math.round(pathX(GLADE_Z)) + 0.5;
  const px0 = Math.round(pathX(PORTAL_Z)) + 0.5;
  const glow = (color: string, intensity: number, reach: number, position: THREE.Vector3): Glow => ({ color: new THREE.Color(color), intensity, reach, position });
  const lanterns = terrain.lanterns.map((p) => glow("#ffb050", 16, 11, p));
  const oreGlow = [[-spread, 0.5], [0, -3.5], [spread, 0.5]].map(([x, z], k) => glow(ores[k], 26, 12, new THREE.Vector3(gx + x, 12.6, GLADE_Z + z + 1.8)));
  const gateGlow = glow("#4fe0cf", 90, 22, new THREE.Vector3(px0, 15, PORTAL_Z + 3));
  const lamps = new Lamps([...lanterns, ...oreGlow, gateGlow], quality.tier === "high" ? 5 : quality.tier === "mid" ? 4 : 3);
  scene.add(...lamps.lights);
  const ground = new THREE.Mesh(terrain.solid, solidMat);
  // Behind nearly everything that stands on it.
  ground.renderOrder = 1;
  ground.castShadow = ground.receiveShadow = true;
  const leaves = new THREE.Mesh(terrain.leaves, leafMat);
  leaves.castShadow = leaves.receiveShadow = true;
  yield;
  scene.add(yield* sliced(ground, 22), yield* sliced(leaves, 22));

  yield;
  // ---- stream ----
  const water = stream(air, sky, time, grain);
  water.position.set(0, WATER + 0.9, -27);
  scene.add(water);

  /** Where the visitor walks. */
  const xAt = (z: number) => lerp(pathX(z) + 0.5, px0, smooth(-96, -118, z)) + 3 * smooth(-54, -62, z) * smooth(-76, -68, z) + Math.sin(z * 0.11) * 0.25 * smooth(-118, -100, z);

  // ---- leaves, vines and grass: painted cards growing out of the blocks ----
  {
    const r = rng(3);
    const leaves = new Foliage(), grass = new Foliage();
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const faces = terrain.leafFaces;
    // Every exposed face of a leaf block may carry a tuft; most near the path, few on far hills.
    const near = lerp(0.3, 0.85, detail);
    for (let i = 0; i < faces.length; i += 6) {
      if (i % 18000 === 0) yield;
      const x = faces[i], y = faces[i + 1], z = faces[i + 2];
      const off = Math.abs(x - pathX(z));
      // Nothing may grow into the visitor's face.
      if (y < 14.5 && Math.abs(x - xAt(z)) < 3.4) continue;
      // Nor over the boards.
      if (boardsInView(x, y - (faces[i + 4] < 0 ? 1.6 : 0), z)) continue;
      if (off > 34 || r() > near * (1 - smooth(9, 32, off) * 0.86)) continue;
      const nx = faces[i + 3], ny = faces[i + 4];
      const kind = faces[i + 5] === 9 ? 1 : 0;
      const s = (1.05 + r() * 0.75) * lerp(1.22, 1, detail);
      const p = new THREE.Vector3(x + nx * 0.1 + (r() - 0.5) * 0.7, y + ny * 0.1 + (r() - 0.5) * 0.7, z + (r() - 0.5) * 0.7);
      if (ny < 0 && r() < 0.42) {
        // Vines hang from the underside of the crowns.
        q.setFromEuler(e.set(0, r() * 6.28, (r() - 0.5) * 0.2));
        const len = 0.9 + r() * 1.5;
        leaves.add(p.add(new THREE.Vector3(0, -len * 0.5, 0)), q.clone(), 0.75, len, 0, 0.15 + r() * 0.6 + 2 * kind, terrain.sunlit(p, sunDir));
      } else {
        q.setFromEuler(e.set((r() - 0.5) * 1.3, r() * 6.28, (r() - 0.5) * 1.3));
        leaves.add(p, q.clone(), s, s, 1, Math.min(0.98, 0.14 + r() * 0.6 + (ny > 0 ? 0.24 : 0)) + 2 * kind, terrain.sunlit(p, sunDir));
      }
    }
    const tufts = quality.tier === "high" ? 3 : 2;
    let n = 0;
    for (const c of terrain.spots) {
      if (++n % 700 === 0) yield;
      for (let k = 0; k < tufts; k++) {
        const pick = r(), h = (0.42 + r() * 0.5) * (tufts === 2 ? 1.2 : 1.05);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
        const p = new THREE.Vector3(c.x + (r() - 0.5) * 1.5, c.y + h * 0.4, c.z + (r() - 0.5) * 1.5);
        grass.add(p, q.clone(), h * (tufts === 3 ? 1.6 : 1.75), h, pick < 0.09 ? 5 : pick < 0.2 ? 4 : pick < 0.27 ? 3 : 2, Math.min(0.98, 0.2 + r() * 0.7) + 4, terrain.sunlit(p, sunDir));
      }
    }
    yield;
    const mat = leafMaterial(atlas, time, valleyLook(air, sunDir), lamps);
    const crowns = leaves.build(mat), meadow = grass.build(mat);
    meadow.castShadow = crowns.receiveShadow = meadow.receiveShadow = false;
    yield;
    scene.add(yield* chunked(crowns, 22), yield* chunked(meadow, 22));
  }

  yield;
  // ---- lamp foxes: long-eared critters with a glowing tail ----
  const critters: { g: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D; seed: number }[] = [];
  {
    const fur = new THREE.MeshStandardMaterial({ color: "#5a4f8c", roughness: 1 });
    const cream = new THREE.MeshStandardMaterial({ color: "#f3dfc4", roughness: 1 });
    const dark = new THREE.MeshBasicMaterial({ color: "#1b1626" });
    const lamp = new THREE.MeshStandardMaterial({ color: "#ffd48a", emissive: "#ffab3d", emissiveIntensity: 3 });
    // Boxes: size, middle, turn. Every stiff part is one mesh for each of its colours, and all five share them.
    type Box = [number, number, number, number, number, number, THREE.Euler?];
    const cut = (m: THREE.Material, list: Box[]) => ({ m, g: mergeGeometries(list.map(([w, h, d, x, y, z, turn]) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(turn ?? new THREE.Euler()), new THREE.Vector3(1, 1, 1)))))! });
    const two = [-1, 1];
    const body = [
      cut(fur, [[0.46, 0.42, 0.95, 0, 0.46, 0]]), cut(cream, [[0.38, 0.14, 0.8, 0, 0.24, 0.02]]),
      cut(dark, two.flatMap((sx) => two.map((sz): Box => [0.13, 0.3, 0.13, sx * 0.15, 0.15, sz * 0.34]))),
    ];
    const face = [
      cut(fur, [[0.5, 0.42, 0.4, 0, 0, 0], ...two.map((s): Box => [0.13, 0.62, 0.09, s * 0.17, 0.48, -0.08, new THREE.Euler(0, 0, -s * 0.22)])]),
      cut(cream, [[0.26, 0.18, 0.2, 0, -0.1, 0.28]]), cut(dark, two.map((s): Box => [0.07, 0.1, 0.02, s * 0.15, 0.04, 0.21])),
    ];
    const brush = [cut(fur, [[0.14, 0.14, 0.5, 0, 0.12, -0.22, new THREE.Euler(0.7, 0, 0)]]), cut(lamp, [[0.26, 0.26, 0.26, 0, 0.36, -0.46]])];
    const made = (parts: typeof body) => { const o = new THREE.Group(); for (const { m, g } of parts) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; o.add(mesh); } return o; };
    for (const [x, z, a] of [[4.5, -9, -2.2], [-5.5, -40, 2.2], [7, -84, -2.4], [-6, -92, 1.6], [10.5, -56, -1.9]] as const) {
      const g = made(body), head = made(face), tail = made(brush);
      head.position.set(0, 0.74, 0.55);
      tail.position.set(0, 0.6, -0.48);
      g.add(head, tail);
      const wx = pathX(z) + x;
      g.position.set(wx, terrain.ground(wx, z), z);
      g.rotation.y = a;
      critters.push({ g, head, tail, seed: Math.abs(x * z) });
      scene.add(g);
    }
  }

  const petals = makeMotes({ count: Math.round(420 * detail), box: new THREE.Vector3(36, 16, 36), size: 0.085, color: "#eaf5ff", color2: "#a9d2f5", fall: new THREE.Vector3(0.5, -0.75, 0.2), sway: 0.6 });
  const pollen = makeMotes({ count: Math.round(260 * detail), box: new THREE.Vector3(24, 10, 24), size: 0.05, color: "#fff0c2", color2: "#b8f0e6", fall: new THREE.Vector3(0.1, 0.06, 0), sway: 0.9, soft: true, additive: true, opacity: 0.8 });
  scene.add(petals, pollen);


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
    private light: Glow;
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
      this.light = oreGlow[i];
      this.bits = new THREE.InstancedMesh(tileCube(0.3, layer, 0.9), solidMat, DEBRIS);
      this.bits.visible = false;
      this.bits.frustumCulled = false;
      this.screen = new LiveScreen(src[i], 4.7, fog, { gain: 1.08 });
      this.screen.mesh.position.z = 0.17;
      const h = 4.7 / src[i].aspect;
      // Frame of small plank cubes, with gold corners.
      const parts: THREE.BufferGeometry[] = [];
      const u = 0.235;
      const nx = Math.round(4.7 / u) + 2, ny = Math.round(h / u) + 2;
      for (let x = 0; x < nx; x++) for (const y of [0, ny - 1]) parts.push(tileCube(u, x < 2 || x > nx - 3 ? TILE.lantern : TILE.planks, x < 2 || x > nx - 3 ? 0.6 : 0).translate((x - (nx - 1) / 2) * u, (y - (ny - 1) / 2) * u, 0));
      for (let y = 1; y < ny - 1; y++) for (const x of [0, nx - 1]) parts.push(tileCube(u, y < 2 || y > ny - 3 ? TILE.lantern : TILE.planks, y < 2 || y > ny - 3 ? 0.6 : 0).translate((x - (nx - 1) / 2) * u, (y - (ny - 1) / 2) * u, 0));
      const back = new THREE.Mesh(new THREE.BoxGeometry(4.75, h + 0.05, 0.16), new THREE.MeshStandardMaterial({ color: "#1a1512", roughness: 0.6 }));
      const fr = new THREE.Mesh(mergeGeometries(parts)!, solidMat);
      fr.castShadow = back.castShadow = true;
      this.frame.add(back, fr, this.screen.mesh);
      this.frame.position.copy(this.spot.p).add(new THREE.Vector3(0, 2.1, 0));
      this.frame.rotation.y = this.spot.ry;
      this.frame.visible = false;
      this.frame.traverse((o) => (o.userData.slug = this.slug));
      this.target.traverse((o) => (o.userData.slug = this.slug));
      scene.add(this.target, this.bits, this.frame);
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
    browse(by: number) { this.screen.browse(by); }
    update(f: Frame, near: boolean) {
      const { time: tm, dt } = f;
      // Found on an earlier visit, and the valley built again since: it is open, not opening.
      if (this.found && !f.active) this.since = 9;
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
        this.light.intensity = 14 + 70 * Math.exp(-this.since * 4);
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
      // A hair larger than their places, or what lies behind shines through the seams.
      const b = new THREE.BoxGeometry(1.012, 1.012, 1.15).translate(x, -y, 0);
      const c = new THREE.Color(ch === "#" ? "#2c6f78" : ch === "+" ? "#e6b04a" : "#7a4a30");
      b.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: 24 }, () => [c.r, c.g, c.b]).flat(), 3));
      px.push(b);
    }));
    const pick = new THREE.Mesh(mergeGeometries(px)!, toolMaterial(grain, { vertexColors: true }));
    pick.scale.setScalar(0.021);
    pick.position.set(-0.05, 0.13, -0.05);
    pick.rotation.set(-0.25, -0.75, 0.16);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), toolMaterial(grain, { color: "#2f4a63", weave: true }));
    sleeve.position.set(0.05, -0.12, 0.26);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.115, 0.13), toolMaterial(grain, { color: "#6d4630", weave: true }));
    fist.position.set(0.05, -0.12, -0.01);
    hand.add(pick, sleeve, fist);
    scene.add(hand);
  }

  yield;
  // ---- portal ----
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
  const portal: PortalInfo = { origin, surface, from: 0.82, star: 3 };

  // ---- walk ----
  const zAt = (t: number) => (t < 0.3 ? lerp(12, -47, t / 0.3) : t < 0.66 ? lerp(-47, -53.5, smooth(0.3, 0.66, t)) : lerp(-53.5, PORTAL_Z, Math.pow((t - 0.66) / 0.34, 1.35)));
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
    sounds: { tap: "dig", done: "break", step: () => ["stone", 1, 0.9] },
    portal,
    screens: blocks,
    sun: sunDir,
    bake: [sky.bake],
    grade: { lift: new THREE.Color(0.002, 0.005, 0.012), gain: air.gain, saturation: 1.1, contrast: 1.18, exposure: 1.12, vignette: 0.16, grain: 0.004, bloom: 0.26, rays: 0.6, crt: 0, ao: 0.55 },
    update(f) {
      time.value = f.time;
      const c = f.camera.position;
      sky.dome.position.copy(c);
      sky.drift.value = (f.time * 0.0004) % 1;
      // Blue at the start, green by the time the gate is in sight.
      air.at(turn(c.z - 14));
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
      lanterns.forEach((l, i) => (l.intensity = 15 + Math.sin(f.time * 9 + i * 4) * 1.4));
      for (const s of critters) { s.head.rotation.y = 0.7 * Math.sin(f.time * 0.5 + s.seed); s.tail.rotation.y = 0.45 * Math.sin(f.time * 2.1 + s.seed); }
      blocks.forEach((b) => b.update(f, f.t > 0.1 && f.t < 0.86));
      swing.v = damp(swing.v, 0, 7.5, f.dt);
      shake = f.active ? damp(shake, 0, 6, f.dt) : 0;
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
      gateGlow.intensity = 80 + Math.sin(f.time * 3) * 18;
      lamps.update(c);
    },
    dispose() {
      blocks.forEach((b) => b.dispose());
      sky.dispose();
      end();
    },
  };
  return Object.assign(world, { shake: () => shake, setHover: (slug: string | null) => blocks.forEach((b) => (b.hovered = b.slug === slug)) });
}
