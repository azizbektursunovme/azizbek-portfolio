import * as THREE from "three";
import { box, lattice, merge } from "./cityParts";
import { mountains } from "./cityNature";
import { makeMotes } from "./parts";
import { TAKEOFF } from "./flight";
import { RoomPhotos } from "./photo";
import type { PortalInfo } from "./voxelWorld";
import type { Quality } from "./quality";
import { LAMP, RING, ROOM, adras, carpet, glaze, roomMaterials, surfaces } from "./roomLight";
import { ROOM_SHEET } from "./roomShots";
import { contactScreen, homeScreen, sketchPage, toolBoard, type Fonts, type RoomText } from "./roomPages";
import * as parts from "./roomParts";
import { Display, Print, budget, type Sample } from "./roomScreens";
import { Views, outlook, shafts, starDoor } from "./roomView";
import type { View } from "./screens";
import { cue, type Cue } from "./sound";
import { BODY, EYES, Stroll, type Roller, type Spot } from "./stroll";
import { canvas, ROOM_EYE, clamp, damp, handOver, lerp, smooth, type Building, type Frame, type Grade, type Pose, type ScreenHandle, type World } from "./util";

/*
 * The last world: the workshop the signal comes from. A room on an upper floor
 * in Tashkent, late sun through a star lattice. Every device and piece of
 * furniture answers a tap, and what it holds is real work.
 */
export type RoomThing = "monitor" | "laptop" | "tablet" | "phone" | "film" | "cards" | "truck" | "frames" | "rollup" | "tv" | "coffee" | "guides" | "sketchbook" | "resume" | "clients" | "tools";
export type RoomToy = "lamp" | "chair" | "tea" | "plant" | "china" | "door" | "gate";
export const roomSlug = (id: RoomThing | RoomToy) => `room-${id}`;
export interface RoomSource { samples: Record<RoomThing, Sample[]>; text: RoomText }
type Room = World & { stroll: Stroll; setHover: (s: string | null) => void };

const EYE = ROOM_EYE;
const DESK = 0.76, DESK_Z = -5.75;
/** Toes at the desk. */
const FRONT = DESK_Z + 0.4 + BODY + 0.01;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const turn = (yaw: number, pitch = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));

/** From how many metres the names of the small things show; the rest can be read from anywhere. */
const NEAR: Partial<Record<RoomThing | RoomToy, number>> = { laptop: 3.4, tablet: 3.2, phone: 3.4, resume: 3, sketchbook: 3, cards: 2.6, lamp: 3.6, coffee: 4.2, tea: 3.8, guides: 4.2, china: 3.6, plant: 4, chair: 4.4 };

/**
 * How a person looks at something: they stand a comfortable step away, bend
 * towards it and narrow their gaze on it. `foot` is where they stand, when the
 * thing itself does not decide that.
 */
function gaze(v: View, aspect: number, free: (x: number, z: number) => { x: number; z: number }, foot?: { x: number; z: number }) {
  // Wider than this there is room to spare beside the card; turned further aside from so close, the rounds below would run away.
  aspect = Math.min(aspect, 2.6);
  const n = V(0, 0, 1).applyQuaternion(v.q), flat = Math.hypot(n.x, n.z) || 1, wide = aspect > 1;
  // Half the height of the picture at one metre that shows all of it beside the card.
  const need = Math.max(v.h / (wide ? 0.78 : 0.42), v.w / (wide ? 0.58 : 0.92) / aspect) / 2;
  const off = clamp(need / 0.44, 0.46, 2.4);
  const f = foot ?? free(v.p.x + (n.x / flat) * off, v.p.z + (n.z / flat) * off);
  const dx = v.p.x - f.x, dz = v.p.z - f.z, d = Math.hypot(dx, dz) || 1, bend = clamp(d - off, 0, 0.36);
  const eye = V(f.x + (dx / d) * bend, clamp(lerp(EYES, v.p.y, 0.6), 1.08, EYES), f.z + (dz / d) * bend);
  const far = eye.distanceTo(v.p), look = v.p.clone();
  let half = clamp(need / far, 0.15, wide ? 0.62 : 0.76);
  // Seen at a slant the nearer edge reaches further out than the one behind: the gaze opens and turns until all four
  // corners are in; in a wide window in the part that the card leaves free, from 3 to 63 hundredths of the width.
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => V((x * v.w) / 2, (y * v.h) / 2, 0).applyQuaternion(v.q).add(v.p).sub(eye));
  const spread = () => {
    const to = look.clone().sub(eye), l = to.length();
    to.divideScalar(l);
    const r = V(0, 0, 0).crossVectors(to, V(0, 1, 0)).normalize(), u = V(0, 0, 0).crossVectors(r, to), xs = corners.map((c) => c.dot(r) / c.dot(to));
    return { l, to, r, u, left: Math.min(...xs), right: Math.max(...xs) };
  };
  if (!wide) {
    look.y -= 0.38 * half * far;
    const { left, right } = spread();
    half = clamp(Math.max(half, Math.max(-left, right) / (0.98 * aspect)), 0.15, 0.8);
  } else {
    look.add(V(-dz / d, 0, dx / d).multiplyScalar(0.34 * half * aspect * far));
    for (let n = 0; n < 5; n++) {
      const { l, to, r, u, left, right } = spread();
      half = clamp(Math.max((right - left) / (1.2 * aspect), Math.max(...corners.map((c) => Math.abs(c.dot(u) / c.dot(to)))) / 0.8), 0.15, 0.76);
      look.addScaledVector(r, ((left + right) / 2 + 0.34 * half * aspect) * l);
    }
  }
  const spot: Spot = { ...f, yaw: Math.atan2(-dx, -dz), pitch: clamp(Math.atan2(v.p.y - EYES, d) * 0.8, -0.8, 0.5) };
  return { eye, look, fov: (Math.atan(half) * 360) / Math.PI, spot };
}

const SAYS: Partial<Record<RoomThing | RoomToy, Cue>> = {
  lamp: "switch", chair: "roll", tea: "cup", coffee: "cup", china: "china", plant: "leaves", door: "door", gate: "switch", monitor: "switch", laptop: "switch", tv: "switch", film: "switch", tablet: "type", phone: "type", resume: "paper", sketchbook: "paper", cards: "paper", guides: "paper",
};

interface ThingOpts {
  id: RoomThing | RoomToy;
  anchor: THREE.Vector3;
  /** Boxes to tap: size, middle, yaw, and which sample that part stands for. */
  hits: { s: [number, number, number]; at: THREE.Vector3; yaw?: number; sample?: number }[];
  /** What the camera looks at; one per sample, or one for all. */
  views?: View[];
  /** Where one stands to use it, when that does not follow from the view. */
  foot?: { x: number; z: number };
  /** The part that leaves its place when picked up, and where to. */
  body?: THREE.Object3D;
  held?: { p: THREE.Vector3; q: THREE.Quaternion; s?: number };
  show?: (i: number) => void;
  engage?: (on: boolean) => void;
  browse?: (by: number) => void;
  /** For things that only react. */
  tap?: () => void;
  /** How close one has to come to touch it. */
  near?: number;
  /** It moves about, and what is tapped moves with it. */
  rides?: () => { x: number; z: number };
  /** Out of reach for now: its label is not shown. */
  away?: () => boolean;
  update?: (f: Frame, open: number, near: boolean) => void;
  dispose?: () => void;
}
class Thing implements ScreenHandle {
  slug: string;
  found: boolean;
  target = new THREE.Group();
  anchor: THREE.Vector3;
  window: [number, number] = [0.02, 2];
  near?: number;
  hovered = false;
  sound?: Cue;
  private index = 0;
  private open = false;
  private k = 0;
  private hover = 0;
  private rest?: { p: THREE.Vector3; q: THREE.Quaternion; s: number };
  constructor(private o: ThingOpts) {
    this.slug = roomSlug(o.id);
    this.found = !o.tap;
    this.anchor = o.anchor;
    this.near = NEAR[o.id];
    this.sound = SAYS[o.id];
    const air = new THREE.MeshBasicMaterial({ visible: false });
    for (const h of o.hits) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...h.s), air);
      m.position.copy(h.at);
      m.rotation.y = h.yaw ?? 0;
      m.userData.sample = h.sample ?? 0;
      this.target.add(m);
    }
    this.target.userData.slug = this.slug;
    // Only ever asked by the ray, never drawn, so it stays out of the scene.
    this.target.updateMatrixWorld(true);
    if (o.body) this.rest = { p: o.body.position.clone(), q: o.body.quaternion.clone(), s: o.body.scale.x };
  }
  hit() { this.o.tap?.(); return false; }
  reveal() {}
  engage(on: boolean) { this.open = on; this.o.engage?.(on); }
  show(i: number) { this.index = i; this.o.show?.(i); }
  browse(by: number) { this.o.browse?.(by); }
  private free: (x: number, z: number) => { x: number; z: number } = (x, z) => ({ x, z });
  private view(i: number) { const v = this.o.views!; return v[Math.min(i, v.length - 1)]; }
  focus(out: Pose, aspect: number) {
    const g = gaze(this.view(this.index), aspect, this.free, this.o.foot);
    out.pos.copy(g.eye);
    out.look.copy(g.look);
    out.fov = g.fov;
  }
  approach(from: Stroll, i: number, aspect: number): Spot | null {
    // Chairs may stand anywhere; the place to look from should not depend on that.
    this.free = (x, z) => from.free(x, z, BODY, false);
    if (this.o.views) {
      const { spot } = gaze(this.view(i), aspect, this.free, this.o.foot);
      return Math.hypot(spot.x - from.x, spot.z - from.z) < 0.15 ? null : spot;
    }
    const a = this.anchor, dx = from.x - a.x, dz = from.z - a.z, d = Math.hypot(dx, dz) || 1, near = this.o.near ?? 1.15;
    if (d < near + 0.35) return null;
    return { x: a.x + (dx / d) * near, z: a.z + (dz / d) * near, yaw: Math.atan2(dx, dz), pitch: clamp(Math.atan2(a.y - 0.25 - EYES, near), -0.6, 0.4) };
  }
  update(f: Frame, near: boolean) {
    this.k = damp(this.k, this.open ? 1 : 0, 5, f.dt);
    if (this.k < 0.001) this.k = 0;
    this.hover = damp(this.hover, this.hovered && !this.open ? 1 : 0, 10, f.dt);
    const { body, held } = this.o, r = this.rest;
    if (body && r) {
      const e = held ? smooth(0, 1, this.k) : 0;
      body.position.lerpVectors(r.p, held?.p ?? r.p, e);
      body.position.y += this.hover * 0.012 + Math.sin(Math.PI * e) * 0.05;
      body.quaternion.slerpQuaternions(r.q, held?.q ?? r.q, e);
      body.scale.setScalar(lerp(r.s, held?.s ?? r.s, e) * (1 + this.hover * 0.02));
    }
    if (this.o.away) this.near = this.o.away() ? 0 : NEAR[this.o.id];
    const at = this.o.rides?.();
    if (at) {
      this.anchor.set(at.x, this.anchor.y, at.z);
      for (const m of this.target.children) m.position.set(at.x, m.position.y, at.z);
      this.target.updateMatrixWorld(true);
    }
    this.o.update?.(f, this.k, near);
  }
  dispose() { this.target.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); this.o.dispose?.(); }
}

export function* createRoomWorld(src: RoomSource, fonts: Fonts, quality: Quality, still = false): Building<Room> {
  const fine = quality.tier !== "low";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0b0a0c");
  const time = { value: 0 };
  const chair: Roller = { x: -1.5, z: -4.6, r: 0.33, yaw: 2.5, vx: 0, vz: 0, spin: 0 };
  const light = { uDay: { value: 1 }, uLamp: { value: 0 }, uRing: { value: 0.5 }, uChair: { value: new THREE.Vector2(chair.x, chair.z) } };
  const grade: Grade = { lift: new THREE.Color(0.01, 0.007, 0.006), gain: new THREE.Color(1.02, 1, 0.96), saturation: 1.06, contrast: 1.12, exposure: 1.12, vignette: 0.14, grain: 0.004, bloom: 0.14, rays: 0, crt: 0, ao: 0.12 };
  const photos = new RoomPhotos(ROOM_SHEET, grade, quality.tier === "low"), walls = photos.first();
  const views = new Views(grade, quality.tier === "low");
  const mat = roomMaterials(light, photos);
  const skin = surfaces(fine);
  const range = mountains(fine ? 3072 : 1536);
  const own = (id: RoomThing, draw: HTMLCanvasElement) => src.samples[id].map((x, i) => (i ? x : { ...x, draw }));
  const samples = { ...src.samples };
  samples.monitor = own("monitor", homeScreen(src.text, fonts));
  yield;
  samples.phone = own("phone", contactScreen(src.text, fonts));
  yield;
  samples.sketchbook = own("sketchbook", sketchPage(src.text, fonts));
  yield;
  samples.tools = own("tools", toolBoard(src.text, fonts));
  yield;

  // ---------- light ----------
  const sunDir = V(-0.34, 0.52, -0.86).normalize();
  const sun = new THREE.DirectionalLight("#ffc183", 9);
  sun.target.position.set(0, 1.5, -3);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality.tier === "low" ? 1024 : 2048);
  {
    // Just wide enough for the whole room, seen from the sun.
    const eye = new THREE.Matrix4().lookAt(sun.position, sun.target.position, V(0, 1, 0)).setPosition(sun.position).invert(), b = new THREE.Box3();
    for (const x of [-ROOM.x, ROOM.x]) for (const y of [0, ROOM.top]) for (const z of [ROOM.far - 0.4, ROOM.near]) b.expandByPoint(V(x, y, z).applyMatrix4(eye));
    Object.assign(sun.shadow.camera, { left: b.min.x, right: b.max.x, top: b.max.y, bottom: b.min.y, near: -b.max.z - 0.5, far: -b.min.z + 0.5 });
  }
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.012;
  scene.add(sun, sun.target);
  const studio = new THREE.Group();
  {
    const lit = (c: string, k: number, w: number, h: number, p: THREE.Vector3) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.copy(p); m.lookAt(0, 0, 0); studio.add(m); };
    studio.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: "#3a2a1f", side: THREE.BackSide })));
    lit("#ffe2ba", 9, 9, 7, V(0, 3, -12)); lit("#ffb679", 2.6, 9, 9, V(4, -10, 2)); lit("#a5c4c0", 0.9, 18, 9, V(-14, 2, 2)); lit("#e9c8a0", 0.8, 14, 14, V(0, 13, 0));
  }

  // ---------- materials ----------
  const timber = (color: string, rough = 0.55, o: Parameters<typeof mat>[0] = {}) => mat({ color, map: skin.wood, bumpMap: skin.woodUp, bumpScale: 0.28, roughness: rough, ...o });
  const walnut = timber("#8f6a4c"), dark = timber("#4a3222", 0.7, { real: true }), cabinet = timber("#8f6a4c", 0.55, { real: true });
  const ivory = mat({ color: "#ece3d0", bumpMap: skin.plaster, bumpScale: 1.5, roughness: 0.95, real: true });
  const teal = mat({ color: "#3f8b92", bumpMap: skin.plaster, bumpScale: 1.6, roughness: 0.88, real: true });
  const black = mat({ color: "#17181a", roughness: 0.5 }), graphite = mat({ color: "#2c2f33", roughness: 0.42, metalness: 0.3 });
  const steel = mat({ color: "#c9c6c0", roughness: 0.28, metalness: 0.95 }), silver = mat({ color: "#b9bcc0", roughness: 0.36, metalness: 0.85 }), brass = mat({ color: "#c79a4b", roughness: 0.3, metalness: 0.9 });
  const legs = mat({ color: "#2c2f33", roughness: 0.42, metalness: 0.3, real: true }), gilt = mat({ color: "#c79a4b", roughness: 0.3, metalness: 0.9, real: true });
  const cream = mat({ color: "#e8dfcc", roughness: 0.55 }), rubber = mat({ color: "#121213", roughness: 0.85 });
  const linen = mat({ color: "#e9dcc4", roughness: 0.95, side: THREE.DoubleSide, through: 0.42, real: true });
  yield;
  const ikat = adras();
  yield;
  const blue = glaze();
  yield;
  const rugMap = carpet();
  yield;
  const silk = mat({ map: ikat, roughness: 0.62 }), ware = mat({ map: blue, roughness: 0.14 }), white = mat({ color: "#f4f1e8", roughness: 0.16 });
  yield;

  /** Standing things, gathered per material and drawn in one go. */
  const pile = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const M4 = (x: number, y: number, z: number, yaw = 0, pitch = 0) => new THREE.Matrix4().compose(V(x, y, z), turn(yaw, pitch), V(1, 1, 1));
  const put = (m: THREE.Material, g: THREE.BufferGeometry, at?: THREE.Matrix4) => { const x = at ? g.applyMatrix4(at) : g; if (!pile.has(m)) pile.set(m, []); pile.get(m)!.push(x); };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = scene, cast = true) => { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; to.add(x); return x; };
  /** The side walls as seen by someone facing them: x to the right, z out of the wall. */
  const west = M4(-ROOM.x, 0, -3.2, Math.PI / 2), east = M4(ROOM.x, 0, -3.2, -Math.PI / 2);
  const on = (wall: THREE.Matrix4, x: number, y: number, z: number, yaw = 0, pitch = 0) => wall.clone().multiply(M4(x, y, z, yaw, pitch));
  const spot = (m: THREE.Matrix4) => { const p = V(0, 0, 0), q = new THREE.Quaternion(); m.decompose(p, q, V(1, 1, 1)); return { p, q }; };
  const view = (m: THREE.Matrix4, w: number, h: number): View => ({ ...spot(m), w, h });
  const things: Thing[] = [];
  const near = (f: Frame) => f.active || f.dt > 0.002;

  // ---------- shell ----------
  const depth = ROOM.near - ROOM.far, mid = (ROOM.near + ROOM.far) / 2;
  const metres = (g: THREE.BufferGeometry, k: number) => { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)); uv.setXY(i, (a > 0.7 ? p.getZ(i) : p.getX(i)) * k, (b > 0.7 ? p.getZ(i) : p.getY(i)) * k); } return g; };
  const floorMat = mat({
    map: skin.floor, bumpMap: skin.floorUp, bumpScale: 0.7, roughness: 0.42, soft: 0.34,
    under: [[0, DESK_Z, 1.2, 0.3], [-3.42, -3.2, 0.2, 1.3], [3.42, -2.05, 0.18, 0.9]], stand: [[2.75, -5.85, 0.34, 0.06], [RING.x, RING.z, 0.12, 0.12], [-3.1, -5.75, 0.08, 0.08]], chair: true, real: true,
  });
  const floor = add(metres(new THREE.PlaneGeometry(ROOM.x * 2, depth).rotateX(-Math.PI / 2).translate(0, 0, mid), 1 / 2.4), floorMat, scene, false);
  floor.name = "floor";
  const rug = new THREE.PlaneGeometry(2.9, 2.04, 1, 1).rotateX(-Math.PI / 2).translate(0.35, 0.012, -3.05);
  add(rug, mat({ map: rugMap, bumpMap: rugMap, bumpScale: 0.5, roughness: 1, chair: true, real: true }), scene, false);
  put(mat({ color: "#5b1f18", roughness: 1, real: true }), box(2.94, 0.01, 2.08, 0.35, 0.005, -3.05));
  // Window wall, thick enough to show in the opening.
  const WX = 1.75, WY0 = 0.95, WY1 = 2.85, T = 0.32;
  {
    const s = new THREE.Shape([new THREE.Vector2(-ROOM.x, 0), new THREE.Vector2(ROOM.x, 0), new THREE.Vector2(ROOM.x, ROOM.top), new THREE.Vector2(-ROOM.x, ROOM.top)]);
    s.holes.push(new THREE.Path([new THREE.Vector2(-WX, WY0), new THREE.Vector2(-WX, WY1), new THREE.Vector2(WX, WY1), new THREE.Vector2(WX, WY0)]));
    put(ivory, metres(new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }), 0.7), M4(0, 0, ROOM.far - T));
  }
  add(metres(new THREE.PlaneGeometry(ROOM.x * 2 + 1, depth + 1).rotateX(Math.PI / 2).translate(0, ROOM.top, mid), 0.7), ivory);
  put(teal, metres(new THREE.PlaneGeometry(depth + 1, ROOM.top + 0.3).translate(3.2 + mid, ROOM.top / 2, 0), 0.7), east);
  for (let i = 0; i < 9; i++) put(dark, parts.grain(box(0.12, 0.15, depth, -3.2 + i * 0.8, ROOM.top - 0.075, mid), "z", i * 0.31));
  for (const [w, s] of [[west, -1], [east, 1]] as const) put(ivory, metres(box(depth, 0.1, 0.02, s * (3.2 + mid), 0.05, 0.01), 0.7), w);
  put(ivory, metres(box(ROOM.x * 2, 0.1, 0.02, 0, 0.05, ROOM.far + 0.01), 0.7));
  yield;

  // The wall behind the visitor: the star they came in by, the brands and the tools beside it.
  {
    const south = M4(0, 0, ROOM.near, Math.PI), R = 1.22, Y = 1.58;
    const star = (r: number) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, q = i % 2 ? r * 0.765 : r; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); });
    const wall = new THREE.Shape([new THREE.Vector2(-ROOM.x, 0), new THREE.Vector2(ROOM.x, 0), new THREE.Vector2(ROOM.x, ROOM.top), new THREE.Vector2(-ROOM.x, ROOM.top)]);
    wall.holes.push(new THREE.Path(star(R).map((p) => new THREE.Vector2(p.x, p.y + Y))));
    put(ivory, metres(new THREE.ShapeGeometry(wall), 0.7), south.clone());
    put(ivory, parts.niche(star(R).reverse(), 0.14), on(south, 0, Y, 0));
    const rim = new THREE.Shape(star(R + 0.09));
    rim.holes.push(new THREE.Path(star(R)));
    put(gilt, new THREE.ExtrudeGeometry(rim, { depth: 0.025, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 }), on(south, 0, Y, 0));
    // A little larger than the opening, so that nothing shows past it from the side.
    const glass = starDoor(new THREE.Shape(star(R * 1.12)), light.uDay, time, views);
    on(south, 0, Y, -0.13).decompose(glass.position, glass.quaternion, glass.scale);
    glass.name = "glass";
    scene.add(glass);
    put(ivory, metres(box(ROOM.x * 2, 0.1, 0.02, 0, 0.05, 0.01), 0.7), south.clone());
    things.push(new Thing({ id: "door", anchor: spot(on(south, 0, Y + 0.42, 0)).p, hits: [{ s: [R * 1.7, R * 1.7, 0.1], at: spot(on(south, 0, Y, -0.05)).p }], tap: () => {} }));
    for (const [id, x] of [["clients", -2.42], ["tools", 2.42]] as const) {
      const w = 1.38, h = 0.966, at = on(south, x, 1.62, 0.035), t = 0.045;
      put(walnut, merge([parts.grain(parts.soft(w + t * 2, t, 0.05, 0.006, [0, h / 2 + t / 2, 0]), "x"), parts.grain(parts.soft(w + t * 2, t, 0.05, 0.006, [0, -h / 2 - t / 2, 0]), "x"), parts.grain(parts.soft(t, h, 0.05, 0.006, [w / 2 + t / 2, 0, 0]), "y"), parts.grain(parts.soft(t, h, 0.05, 0.006, [-w / 2 - t / 2, 0, 0]), "y")]), at.clone());
      const paper = mat({ roughness: 0.7 }), p = new Print(samples[id], [paper]);
      add(new THREE.PlaneGeometry(w, h).applyMatrix4(at), paper, scene, false);
      things.push(new Thing({ id, anchor: spot(on(south, x, 1.62 + h / 2 + 0.1, 0.05)).p, hits: [{ s: [w + 0.1, h + 0.1, 0.1], at: spot(at).p }], views: [view(at, w + 0.1, h + 0.1)], show: (i) => p.show(i), update: (f, k, n) => p.update(f.dt, n, k), dispose: () => p.dispose() }));
    }
  }
  yield;

  // Niches in the left wall, plastered white inside, the way old houses keep their china.
  const NICHES: [number, number, number, number][] = [[-1.5, 0.86, 1.4, 2.5], [0, 1.6, 1.4, 2.62], [1.5, 0.86, 1.4, 2.5]];
  {
    const s = new THREE.Shape([new THREE.Vector2(-depth / 2 - 0.5, 0), new THREE.Vector2(depth / 2 + 0.5, 0), new THREE.Vector2(depth / 2 + 0.5, ROOM.top + 0.15), new THREE.Vector2(-depth / 2 - 0.5, ROOM.top + 0.15)].map((p) => p.add(new THREE.Vector2(-3.2 - mid, 0))));
    for (const [x, w, y0, y1] of NICHES) {
      const p = parts.archPoints(w, y0, y1);
      s.holes.push(new THREE.Path(p.map((q) => new THREE.Vector2(q.x + x, q.y))));
      put(ivory, parts.niche(p, 0.3), on(west, x, 0, 0));
      put(ivory, metres(parts.archTrim(w, y0, y1, 0.06, 0.012), 0.7), on(west, x, 0, 0));
      put(ivory, parts.soft(w + 0.18, 0.035, 0.36, 0.01, [0, y0 - 0.012, -0.13]), on(west, x, 0, 0));
      yield;
    }
    put(teal, metres(new THREE.ShapeGeometry(s), 0.7), west);
  }
  yield;

  // ---------- window ----------
  {
    const z = ROOM.far - 0.12, frame: THREE.BufferGeometry[] = [];
    for (const x of [-WX + 0.03, -0.82, 0.82, WX - 0.03]) frame.push(parts.grain(box(0.06, WY1 - WY0, 0.08, x, (WY0 + WY1) / 2, z), "y", x));
    for (const y of [WY0 + 0.03, WY1 - 0.03]) frame.push(parts.grain(box(WX * 2, 0.06, 0.08, 0, y, z), "x", y));
    // Thin bars seen from a few steps and from close by: no one picture serves both.
    put(timber("#5a3a26", 0.7), merge(frame));
    put(ivory, parts.soft(WX * 2 + 0.16, 0.04, 0.42, 0.012, [0, WY0 - 0.02, ROOM.far - 0.1]));
    const screen = merge([-1, 1].map((s) => lattice(0.86, WY1 - WY0 - 0.1, 2, 4, 0.03, 0.03).translate(s * 1.29, (WY0 + WY1) / 2, z)));
    const m = add(screen, timber("#6b4630", 0.65, { shadowSide: THREE.DoubleSide }));
    m.name = "lattice";
    yield;
    for (const s of [-1, 1]) add(parts.curtain(0.74, 2.7, s), linen, scene).position.set(s * 2.12, 0.1, ROOM.far + 0.14);
    put(gilt, parts.bar([-2.62, 2.86, ROOM.far + 0.14], [2.62, 2.86, ROOM.far + 0.14], 0.012));
    scene.add(Object.assign(outlook(range.horizon, light.uDay, views), { name: "outlook" }));
    if (fine) scene.add(shafts(1.6, WY0, WY1, ROOM.far, sunDir, light.uDay, time));
  }
  yield;

  // ---------- desk ----------
  const d = parts.desk(2.7, 0.8, DESK);
  put(legs, d.metal, M4(0, 0, DESK_Z));
  add(d.wood.translate(0, 0, DESK_Z), timber("#a57a55", 0.48, { real: true, soft: 0.05, stand: [[0, -6.03, 0.17, 0.12], [-0.74, -5.72, 0.17, 0.1], [0.76, -5.9, 0.13, 0.03], [0, -5.6, 0.2, 0.06], [0.33, -5.58, 0.02, 0.04], [0.5, -5.66, 0.03, 0.03], [-0.36, -5.52, 0.09, 0.13], [0.9, -5.53, 0.13, 0.09], [1.18, -5.62, 0.04, 0.02], [-1.15, -5.98, 0.07, 0.07]] }));

  const show = (id: RoomThing, ratio: number, g: THREE.BufferGeometry, to: THREE.Object3D, gain = 1) => { const s = new Display(samples[id], ratio, g, { gain }); to.add(s.mesh); return s; };
  const lit = (s: Display) => ({ show: (i: number) => s.show(i), engage: (o: boolean) => s.engage(o), browse: (by: number) => s.browse(by), update: (f: Frame, _: number, n: boolean) => s.update(f.dt, n), dispose: () => s.dispose() });
  const thing = (o: ThingOpts) => { const t = new Thing(o); things.push(t); return t; };

  {
    const w = 0.96, h = 0.54, m = parts.monitor(w, h), at = M4(0, DESK, -5.94);
    const g = new THREE.Group();
    at.decompose(g.position, g.quaternion, g.scale);
    add(m.shell, black, g);
    scene.add(g);
    thing({ id: "monitor", anchor: V(0, DESK + m.y + h / 2 + 0.05, -5.94), hits: [{ s: [w, h + 0.05, 0.08], at: V(0, DESK + m.y, -5.95) }, { s: [0.5, 0.06, 0.2], at: V(0.02, DESK + 0.02, -5.6) }, { s: [0.09, 0.07, 0.14], at: V(0.33, DESK + 0.02, -5.58) }], views: [view(M4(0, DESK + m.y, -5.94), w, h)], body: g, ...lit(show("monitor", 16 / 9, m.screen, g)) });
    yield;
    const k = parts.keyboard(), km = M4(0, DESK, -5.6);
    put(graphite, k.base, km); put(cream, k.cream, km); put(mat({ color: "#7d5a86", roughness: 0.6 }), k.dark, km); put(mat({ color: "#e25a3c", roughness: 0.5 }), k.accent, km);
    put(cream, parts.mouse(), M4(0.33, DESK, -5.58, -0.1));
  }
  yield;
  {
    const w = 0.37, h = 0.231, l = parts.laptop(w, h), g = new THREE.Group(), lid = new THREE.Group();
    g.position.set(-0.74, DESK, -5.72); g.rotation.y = 0.36;
    add(l.base, silver, g); add(l.keys, black, g, false); add(l.pad, steel, g, false);
    lid.position.set(0, 0.012, l.hinge); lid.rotation.x = -0.3;
    add(l.lid, silver, lid);
    g.add(lid);
    scene.add(g);
    g.updateMatrixWorld(true);
    const v = view(new THREE.Matrix4().multiplyMatrices(lid.matrixWorld, M4(0, h / 2 + 0.009, 0.0012)), w, h);
    thing({ id: "laptop", anchor: v.p.clone().add(V(0, h / 2 + 0.05, 0)), hits: [{ s: [w, 0.27, 0.27], at: V(-0.74, DESK + 0.13, -5.74), yaw: 0.36 }], views: [v], body: g, ...lit(show("laptop", w / h, l.screen, lid)) });
  }
  {
    const w = 0.31, h = 0.213, t = parts.tablet(w, h), g = new THREE.Group();
    const at = M4(0.76, DESK + 0.128, -5.9, -0.3, -0.26);
    at.decompose(g.position, g.quaternion, g.scale);
    add(t.shell, black, g);
    scene.add(g);
    put(walnut, parts.grain(parts.soft(0.2, 0.025, 0.09, 0.006, [0, 0.0125, 0]), "x"), M4(0.77, DESK, -5.9, -0.3));
    put(walnut, parts.grain(box(0.14, 0.11, 0.012, 0, 0.055, 0), "x"), M4(0.78, DESK + 0.01, -5.945, -0.3, -0.26));
    put(white, t.pencil, M4(0.62, DESK + 0.005, -5.77, 0.1));
    thing({ id: "tablet", anchor: V(0.76, DESK + 0.3, -5.9), hits: [{ s: [w, 0.27, 0.12], at: V(0.76, DESK + 0.13, -5.9), yaw: -0.3 }], views: [view(at, w, h)], body: g, ...lit(show("tablet", w / h, t.screen, g)) });
  }
  const PW = 0.09, PH = 0.195;
  {
    const p = parts.phone(PW, PH), g = new THREE.Group(), at = M4(0.5, DESK + 0.122, -5.64, -0.12, -0.24);
    at.decompose(g.position, g.quaternion, g.scale);
    add(p.shell, graphite, g);
    scene.add(g);
    put(brass, merge([parts.soft(0.075, 0.01, 0.075, 0.004, [0, 0.005, 0]), box(0.05, 0.1, 0.006, 0, 0.05, -0.022).applyMatrix4(M4(0, 0, 0, 0, -0.24)), box(0.06, 0.012, 0.03, 0, 0.018, 0.01)]), M4(0.5, DESK, -5.655, -0.12));
    thing({ id: "phone", anchor: V(0.5, DESK + 0.26, -5.64), hits: [{ s: [0.12, 0.25, 0.1], at: V(0.5, DESK + 0.12, -5.64) }], views: [view(at, PW, PH)], body: g, ...lit(show("phone", PW / PH, parts.fitUv(p.screen, PW, PH), g)) });
  }
  yield;

  /** A flat thing lying on the desk that comes up to meet the reader. */
  const sheet = (id: RoomThing, w: number, h: number, at: [number, number], yaw: number, thick: number, edge: THREE.Material, extra?: (g: THREE.Group) => void) => {
    const g = new THREE.Group();
    g.position.set(at[0], DESK + thick + 0.001, at[1]);
    g.quaternion.copy(turn(yaw)).multiply(turn(0, -Math.PI / 2));
    add(box(w, h, thick, 0, 0, -thick / 2 - 0.0005), edge, g);
    const paper = mat({ roughness: 0.92 });
    const p = new Print(samples[id], [paper]);
    add(new THREE.PlaneGeometry(w - 0.004, h - 0.004), paper, g);
    extra?.(g);
    scene.add(g);
    const foot = { x: at[0] * 0.9, z: FRONT }, held = { p: V(foot.x, 1.4, FRONT - 0.43), q: turn(0, -0.24) };
    thing({
      id, anchor: V(at[0], DESK + 0.06, at[1]), hits: [{ s: [w, 0.04, h], at: V(at[0], DESK + 0.02, at[1]), yaw }], views: [{ ...held, w, h }], foot, body: g, held,
      show: (i) => p.show(i), update: (f, k, n) => p.update(f.dt, n, k), dispose: () => p.dispose(),
    });
  };
  sheet("resume", 0.21, 0.297, [-0.36, -5.52], 0.14, 0.002, white);
  sheet("sketchbook", 0.3, 0.21, [0.9, -5.53], -0.1, 0.012, black, (g) => {
    const rings: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) rings.push(new THREE.TorusGeometry(0.007, 0.0012, 6, 12).rotateY(Math.PI / 2).translate(-0.13 + (i * 0.26) / 15, 0.105, -0.004));
    add(merge(rings), steel, g, false);
  });
  {
    const w = 0.09, h = 0.0525, x = 1.18, z = -5.62;
    put(walnut, parts.grain(parts.soft(0.11, 0.022, 0.05, 0.004, [0, 0.011, 0]), "x"), M4(x, DESK, z, -0.3));
    put(white, box(w, h, 0.012, 0, 0.042, -0.012), M4(x, DESK, z, -0.3, -0.18));
    const g = new THREE.Group();
    M4(x, DESK + 0.044, z + 0.006, -0.3, -0.18).decompose(g.position, g.quaternion, g.scale);
    const paper = mat({ roughness: 0.6 }), p = new Print(samples.cards, [paper]), inner = new THREE.Group();
    add(box(w, h, 0.0008, 0, 0, -0.0006), white, inner);
    add(new THREE.PlaneGeometry(w, h), paper, inner);
    g.add(inner);
    scene.add(g);
    const s = 1.5, foot = { x: 1.05, z: FRONT }, held = { p: V(foot.x, 1.44, FRONT - 0.34), q: turn(0, -0.24), s };
    thing({
      id: "cards", anchor: V(x, DESK + 0.11, z), hits: [{ s: [0.14, 0.11, 0.09], at: V(x, DESK + 0.05, z), yaw: -0.3 }], views: [{ p: held.p, q: held.q, w: w * s, h: h * s }], foot, body: g, held,
      show: (i) => p.show(i), update: (f, k, n) => { p.update(f.dt, n, k); inner.rotation.y = p.turn < 0.5 ? p.turn * Math.PI : (p.turn - 1) * Math.PI; }, dispose: () => p.dispose(),
    });
  }
  yield;

  // ---------- ring light with the phone that films ----------
  {
    const r = parts.ringLight(RING.y), yaw = 0.42, at = M4(RING.x, 0, RING.z, yaw);
    put(graphite, r.metal, at);
    const glow = new THREE.MeshBasicMaterial({ color: "#fff1dc" });
    add(r.glow.applyMatrix4(at), glow, scene, false);
    const w = 0.15, h = 0.267, g = new THREE.Group(), p = parts.phone(w, h);
    M4(RING.x, RING.y, RING.z + 0.02, yaw).decompose(g.position, g.quaternion, g.scale);
    add(p.shell, black, g);
    scene.add(g);
    const s = lit(show("film", w / h, parts.fitUv(p.screen, w, h), g));
    thing({
      id: "film", anchor: V(RING.x, RING.y + 0.3, RING.z), hits: [{ s: [0.52, 0.52, 0.12], at: V(RING.x, RING.y, RING.z), yaw }, { s: [0.2, 1.2, 0.2], at: V(RING.x, 0.65, RING.z) }],
      views: [view(M4(RING.x, RING.y, RING.z + 0.02, yaw), 0.3, h * 1.15)], ...s,
      update: (f, k, n) => { s.update(f, k, n); light.uRing.value = 0.4 + (1 - light.uDay.value) * 0.45; glow.color.set("#fff1dc").multiplyScalar(lerp(1.5 + light.uRing.value, 0.86, k)); },
    });
  }

  yield;
  // ---------- left wall ----------
  {
    const c = parts.chest(2.7, 0.84, 0.46, 4), at = on(west, 0, 0, 0.24);
    put(cabinet, c.wood, at.clone()); put(gilt, c.legs, at.clone());
    put(teal, merge(c.panels.map((p) => new THREE.PlaneGeometry(p.w + 0.02, p.h + 0.02).translate(p.x, p.y, p.z - 0.02))), at.clone());
    put(timber("#b98c5f", 0.55, { real: true }), merge(c.panels.map((p) => lattice(p.w, p.h, 2, 2, 0.013, 0.014).translate(p.x, p.y, p.z))), at.clone());
  }
  yield;
  {
    const t = parts.truck(), g = new THREE.Group(), body = new THREE.Group();
    const at = on(west, 0.02, 1.406, -0.13);
    at.decompose(g.position, g.quaternion, g.scale);
    g.scale.setScalar(1.36);
    const livery = mat({ roughness: 0.34 }), p = new Print(samples.truck, [livery]);
    const trailer = mat({ color: "#3a3c3f", roughness: 0.4 });
    add(t.paint, mat({ color: "#5c6067", roughness: 0.3, metalness: 0.2 }), body); add(t.dark, mat({ color: "#0d1013", roughness: 0.12 }), body); add(t.steel, steel, body); add(t.rubber, rubber, body); add(t.body, trailer, body);
    add(t.side, livery, body, false); add(t.back, livery, body, false);
    g.add(body);
    scene.add(g);
    const held = { p: spot(on(west, 0.02, 1.43, 0.1)).p, q: spot(west).q.clone().multiply(turn(-0.14, 0.02)), s: 1.36 };
    thing({
      id: "truck", anchor: spot(on(west, 0, 1.84, 0)).p, hits: [{ s: [0.3, 0.46, 1.34], at: spot(on(west, 0, 1.6, -0.1)).p }], body: g, held,
      views: [view(on(west, 0.02, 1.66, 0.1), 1.38, 0.5)],
      show: (i) => p.show(i), update: (f, k, n) => { p.update(f.dt, n, k); body.rotation.y = smooth(0, 1, p.turn) * Math.PI * 2 + Math.sin(f.time * 0.5) * 0.1 * k; }, dispose: () => p.dispose(),
    });
  }
  yield;
  {
    const w = 0.52, h = 0.325, g = new THREE.Group(), leaf = new THREE.Group(), x = -1.5;
    const at = on(west, x, 1.4 + h / 2 + 0.012, -0.16, 0, -0.16);
    at.decompose(g.position, g.quaternion, g.scale);
    const paper = mat({ roughness: 0.7 }), p = new Print(samples.guides, [paper]);
    add(box(w, h, 0.014, 0, 0, -0.0075), white, leaf); add(new THREE.PlaneGeometry(w, h), paper, leaf);
    g.add(leaf);
    scene.add(g);
    put(walnut, parts.grain(parts.soft(0.5, 0.016, 0.1, 0.005, [0, 0.008, 0]), "x"), on(west, x, 1.402, -0.14));
    // Books behind it, plain spines.
    const cloth = ["#7c2f28", "#c08a3e", "#27474f", "#d9cdb4"].map((c) => mat({ color: c, roughness: 0.85 }));
    [[-0.36, 0.045, 0.5], [-0.31, 0.034, 0.46], [0.33, 0.04, 0.52], [0.375, 0.03, 0.44]].forEach(([bx, bw, bh], i) => put(cloth[i], parts.soft(bw, bh, 0.16, 0.004, [0, bh / 2, 0]), on(west, x + bx, 1.41, -0.2)));
    const held = { p: spot(on(west, x, 1.56, 0.3)).p, q: spot(west).q.clone().multiply(turn(0, -0.1)), s: 1 };
    thing({
      id: "guides", anchor: spot(on(west, x, 1.82, -0.05)).p, hits: [{ s: [0.26, 0.55, 0.78], at: spot(on(west, x, 1.68, -0.14)).p }], body: g, held, views: [{ p: held.p, q: held.q, w, h }],
      show: (i) => p.show(i), update: (f, k, n) => { p.update(f.dt, n, k); leaf.rotation.y = p.turn < 0.5 ? p.turn * Math.PI : (p.turn - 1) * Math.PI; }, dispose: () => p.dispose(),
    });
  }
  yield;
  // China in the third niche.
  {
    let spin = 0;
    const plates = ([[1.36, 0.21], [1.68, 0.16]] as const).map(([x, r]) => {
      const g = parts.dish(r).rotateX(0.22), uv = g.attributes.uv, stand = new THREE.Group();
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 0.9);
      on(west, x, 1.41 + r * 0.98, -0.2, 0, -0.22).decompose(stand.position, stand.quaternion, stand.scale);
      scene.add(stand);
      return add(g, ware, stand);
    });
    things.push(new Thing({ id: "china", anchor: spot(on(west, 1.5, 1.92, -0.05)).p, hits: [{ s: [0.26, 0.5, 0.74], at: spot(on(west, 1.5, 1.64, -0.16)).p }], tap: () => (spin = 11), update: (f) => { if (spin < 0.02) return; plates.forEach((p, i) => (p.rotation.z += spin * f.dt * (i ? -1.3 : 1))); spin = damp(spin, 0, 1.1, f.dt); } }));
  }
  const steamM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: time, uA: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.); c.x+=position.x; gl_Position=projectionMatrix*c; }",
    fragmentShader: "varying vec2 vUv; uniform float uT,uA; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ vec2 u=vUv; u.x+=(n(vec2(u.y*2.5-uT*.6,3.))-.5)*.5*u.y; float a=n(vec2(u.x*5.,u.y*3.-uT*.9))*n(vec2(u.x*9.+4.,u.y*5.-uT*1.3)); a*=smoothstep(.5,.1,abs(u.x-.5))*smoothstep(0.,.12,u.y)*smoothstep(1.,.3,u.y); gl_FragColor=vec4(vec3(1.,.96,.9),a*uA); }",
  });
  const steam = (p: THREE.Vector3, w: number, h: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), steamM.clone()); m.material.uniforms.uT = time; m.position.copy(p); m.renderOrder = 14; scene.add(m); return m.material.uniforms.uA as { value: number }; };
  {
    const e = parts.espresso(), at = on(west, -0.72, 0.84, 0.25, 0.16);
    put(mat({ color: "#1a1b1d", roughness: 0.3 }), e.black, at); put(steel, e.steel, at); put(white, e.cup, at); put(mat({ color: "#2a1509", roughness: 0.2 }), e.coffee, at);
    const lampM = new THREE.MeshBasicMaterial({ color: "#5a1d08" });
    add(e.light.applyMatrix4(at), lampM, scene, false);
    const w = 0.2, h = 0.26, ad = mat({ roughness: 0.5 }), p = new Print(samples.coffee, [ad]), pm = on(west, -0.4, 0.84 + h / 2 + 0.03, 0.27, -0.06, -0.14);
    put(black, parts.soft(w + 0.014, h + 0.014, 0.008, 0.003, [0, 0, -0.0045]), pm.clone());
    put(black, parts.soft(0.14, 0.014, 0.08, 0.004, [0, 0.007, 0]), on(west, -0.4, 0.84, 0.25, -0.06));
    add(new THREE.PlaneGeometry(w, h).applyMatrix4(pm), ad);
    const puff = steam(spot(at.clone().multiply(M4(0, 0.1, 0.06))).p, 0.12, 0.3);
    thing({
      id: "coffee", anchor: spot(on(west, -0.62, 1.29, 0.25)).p, hits: [{ s: [0.36, 0.42, 0.62], at: spot(on(west, -0.58, 1.05, 0.25)).p }, { s: [0.44, 0.82, 1.34], at: spot(on(west, -0.68, 0.41, 0.24)).p }], views: [view(on(west, -0.45, 1.0, 0.32), 0.38, 0.35)],
      show: (i) => p.show(i), update: (f, k, n) => { p.update(f.dt, n, k); puff.value = 0.25 + 0.6 * k; lampM.color.setRGB(0.4 + 3 * k, 0.12 + 1.1 * k, 0.04 + 0.2 * k); }, dispose: () => p.dispose(),
    });
  }
  {
    const s = parts.teaSet(), at = on(west, 0.72, 0.84, 0.26, -0.3), g = new THREE.Group(), pot = add(s.pot, ware, g);
    at.decompose(g.position, g.quaternion, g.scale);
    pot.position.y = 0.014;
    scene.add(g);
    put(brass, s.tray, at.clone()); put(ware, s.bowls, at.clone()); put(mat({ color: "#7a4a12", roughness: 0.08 }), s.tea, at.clone());
    const puff = steam(spot(at.clone().multiply(M4(0.16, 0.05, 0.09))).p, 0.13, 0.3);
    let pour = 0;
    thing({
      id: "tea", anchor: spot(on(west, 0.72, 1.1, 0.26)).p, hits: [{ s: [0.42, 0.24, 0.46], at: spot(on(west, 0.74, 0.95, 0.28)).p }, { s: [0.44, 0.82, 1.34], at: spot(on(west, 0.68, 0.41, 0.24)).p }], tap: () => (pour = 1),
      update: (f) => { pour = Math.max(0, pour - f.dt / 2.6); const k = smooth(0, 0.25, pour) * smooth(1, 0.75, pour); pot.position.set(0.02 * k, 0.014 + 0.11 * k, 0.07 * k); pot.rotation.set(0, -0.55 * k, -0.62 * k); puff.value = 0.22 + 1.1 * smooth(0, 0.4, pour); },
    });
  }
  yield;

  // ---------- right wall ----------
  {
    const c = parts.chest(1.9, 0.54, 0.42, 3), x = 1.18, at = on(east, x, 0, 0.22);
    put(cabinet, c.wood, at.clone()); put(gilt, c.legs, at.clone());
    put(dark, merge(c.panels.map((p) => parts.grain(new THREE.PlaneGeometry(p.w + 0.02, p.h + 0.02).translate(p.x, p.y, p.z - 0.016), "x"))), at.clone());
    const w = 1.36, h = 0.765, t = parts.television(w, h), y = 0.54 + 0.09 + h / 2, g = new THREE.Group(), tm = on(east, x, y, 0.2);
    tm.decompose(g.position, g.quaternion, g.scale);
    add(t.shell, black, g);
    scene.add(g);
    thing({ id: "tv", anchor: spot(on(east, x, y + h / 2 + 0.06, 0.2)).p, hits: [{ s: [0.12, h + 0.1, w], at: spot(tm).p }, { s: [0.4, 0.54, 1.9], at: spot(on(east, x, 0.27, 0.22)).p }], views: [view(tm, w, h)], ...lit(show("tv", 16 / 9, t.screen, g)) });
  }
  {
    // Ten frames in two rows, each with its own picture, hung on common middle lines.
    const sizes = [[0.4, 0.4], [0.36, 0.45], [0.36, 0.45], [0.36, 0.45], [0.34, 0.48], [0.42, 0.382], [0.36, 0.45], [0.36, 0.45], [0.29, 0.516], [0.36, 0.45]];
    const prints: Print[] = [], views: View[] = [], hits: ThingOpts["hits"] = [];
    let i = 0;
    for (const y of [2.18, 1.52]) {
      const row = sizes.slice(i, i + 5), total = row.reduce((a, s) => a + s[0] + 0.12, -0.12);
      let x = -1.42 - total / 2;
      for (const [w, h] of row) {
        const at = on(east, x + w / 2, y, 0.03), t = 0.018;
        put(i % 3 === 1 ? black : walnut, merge([box(w + 0.07 + t, t, 0.03, 0, h / 2 + 0.035, 0), box(w + 0.07 + t, t, 0.03, 0, -h / 2 - 0.035, 0), box(t, h + 0.07, 0.03, w / 2 + 0.035, 0, 0), box(t, h + 0.07, 0.03, -w / 2 - 0.035, 0, 0)]), at.clone());
        put(white, box(w + 0.07, h + 0.07, 0.01, 0, 0, -0.012), at.clone());
        const paper = mat({ roughness: 0.6 }), p = new Print([samples.frames[i]], [paper]);
        add(new THREE.PlaneGeometry(w, h).applyMatrix4(at), paper, scene, false);
        prints.push(p); views.push(view(at, w + 0.07, h + 0.07));
        hits.push({ s: [0.08, h + 0.09, w + 0.09], at: spot(at).p, sample: i });
        x += w + 0.12;
        i++;
      }
    }
    thing({ id: "frames", anchor: spot(on(east, -1.42, 2.52, 0.04)).p, hits, views, update: (f, k, n) => prints.forEach((p) => p.update(f.dt, n, k)), dispose: () => prints.forEach((p) => p.dispose()) });
  }
  yield;
  {
    const w = 0.74, h = w * (1415 / 640), at = M4(2.75, 0, -5.85, -0.42), g = new THREE.Group();
    at.decompose(g.position, g.quaternion, g.scale);
    put(silver, merge([parts.soft(w + 0.06, 0.075, 0.13, 0.02, [0, 0.0375, 0]), parts.bar([0, 0.07, -0.03], [0, h + 0.09, -0.03], 0.008), box(0.03, 0.02, 0.34, -w * 0.36, 0.01, 0), box(0.03, 0.02, 0.34, w * 0.36, 0.01, 0)]), at.clone());
    const paper = mat({ roughness: 0.55, side: THREE.DoubleSide }), p = new Print(samples.rollup, [paper]);
    const film = add(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), paper, g), top = add(parts.soft(w + 0.02, 0.022, 0.018, 0.005), silver, g);
    film.position.y = 0.07;
    scene.add(g);
    thing({
      id: "rollup", anchor: V(2.75, h + 0.16, -5.85), hits: [{ s: [w, h + 0.1, 0.14], at: V(2.75, h / 2, -5.85), yaw: -0.42 }], views: [view(at.clone().multiply(M4(0, 0.07 + h / 2, 0)), w, h)],
      show: (i) => p.show(i), update: (f, k, n) => { p.update(f.dt, n, k); const s = Math.max(0.02, p.turn < 0.5 ? 1 - smooth(0, 0.5, p.turn) : smooth(0.5, 1, p.turn)); film.scale.y = s; top.position.y = 0.075 + h * s; }, dispose: () => p.dispose(),
    });
  }

  // ---------- things that only play ----------
  let evening = false;
  {
    const x = -1.15, z = -5.98, l = parts.lamp([LAMP.x - x, LAMP.y - DESK, LAMP.z - z]), at = M4(x, DESK, z);
    put(brass, l.metal, at.clone());
    add(l.shade.applyMatrix4(at), mat({ color: "#1f6f6b", roughness: 0.35, side: THREE.DoubleSide }));
    const bulb = new THREE.MeshBasicMaterial({ color: "#6b5a3c" });
    add(l.bulb.applyMatrix4(at), bulb, scene, false);
    thing({
      id: "lamp", anchor: V(LAMP.x - 0.06, LAMP.y + 0.18, LAMP.z), hits: [{ s: [0.3, 0.6, 0.36], at: V(-1.05, DESK + 0.32, -5.86) }], tap: () => (evening = !evening),
      update: () => { const k = light.uLamp.value; bulb.color.setRGB(0.42 + 5 * k, 0.35 + 3.4 * k, 0.24 + 1.7 * k); },
    });
  }
  {
    const c = parts.chair(), g = new THREE.Group();
    const uv = c.cloth.attributes.uv, p = c.cloth.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 1.55 + 0.5, (p.getY(i) + p.getZ(i)) * 1.55);
    add(c.metal, graphite, g); add(c.black, black, g); add(c.cloth, silk, g);
    let faced = chair.yaw, rolled = -1, moved = false;
    scene.add(g);
    const seat = thing({
      id: "chair", anchor: V(chair.x, 1.2, chair.z), hits: [{ s: [0.62, 1.1, 0.62], at: V(chair.x, 0.58, chair.z) }], tap: () => stroll.sit(chair), near: 0.8, rides: () => chair, away: () => stroll.seat !== null,
      update: (f) => {
        g.position.set(chair.x, 0, chair.z);
        g.rotation.y = chair.yaw;
        light.uChair.value.set(chair.x, chair.z);
        // Whoever leans on it pushes on every frame; it is still one push.
        if (chair.bump) { if (f.time - rolled > 0.5) { rolled = f.time; cue("roll", { gain: Math.min(1, chair.bump / 1.3) }); } chair.bump = 0; }
        const turned = Math.abs(chair.yaw - faced) > 0.002;
        faced = chair.yaw;
        // Its shadow in the sun follows it about; turned by whoever sits in it, once the turning is over, and by lamplight not before it is day again.
        if (turned || Math.hypot(chair.vx, chair.vz) + Math.abs(chair.spin) > 0.01) moved = true;
        else if (moved && light.uDay.value > 0.1) { moved = false; sun.shadow.needsUpdate = true; }
        if (moved && !stroll.seat && light.uDay.value > 0.1) sun.shadow.needsUpdate = true;
      },
    });
    // One sits down once one can walk there, not while still coming in.
    seat.window = [0.97, 2];
  }
  {
    const pl = parts.plant(1.75, fine ? 48 : 36, 12), g = new THREE.Group(), crown = new THREE.Group();
    g.position.set(-3.1, 0, -5.75);
    add(pl.pot, mat({ color: "#b6603c", roughness: 0.8 }), g); add(pl.soil, mat({ color: "#1c130c", roughness: 1 }), g, false); add(pl.stems, mat({ color: "#5b4a2a" }), crown);
    const leaves = new THREE.InstancedMesh(pl.leaf, mat({ color: "#2f5a2c", roughness: 0.38, side: THREE.DoubleSide, through: 0.05 }), pl.list.length);
    pl.list.forEach((m, i) => leaves.setMatrixAt(i, m));
    leaves.castShadow = leaves.receiveShadow = true;
    crown.add(leaves);
    g.add(crown);
    scene.add(g);
    let shake = 0;
    thing({ id: "plant", anchor: V(-3.05, 1.55, -5.7), hits: [{ s: [0.7, 1.9, 0.7], at: V(-3.1, 0.95, -5.75) }], tap: () => (shake = 1), update: (f) => { if (stroll.speed > 0.35 && Math.hypot(stroll.x + 3.1, stroll.z + 5.75) < 0.85) shake = Math.max(shake, 0.3); shake = damp(shake, 0, 1.4, f.dt); crown.rotation.set(Math.sin(f.time * 9) * 0.05 * shake + Math.sin(f.time * 0.7) * 0.006, 0, Math.cos(f.time * 7.3) * 0.06 * shake); } });
  }
  for (const [m, g] of pile) { add(merge(g), m); yield; }

  yield walls;
  photos.fit(scene);

  const dust = makeMotes({ count: Math.round(170 * quality.detail), box: V(7, 3, 7), size: 0.007, color: "#ffd9a0", fall: V(0.02, -0.012, 0.03), sway: 0.16, soft: true, additive: true, opacity: 0.55 });
  scene.add(dust);

  // ---------- the visitor's way ----------
  // The scroll only brings them in through the star; from there on they walk by themselves.
  const START = { x: 0, z: -1.35, pitch: -0.05 };
  const stroll = new Stroll(START, { x: ROOM.x, near: ROOM.near, far: ROOM.far }, [
    { x: 0, z: DESK_Z, w: 1.35, d: 0.4 }, { x: -3.46, z: -3.2, w: 0.24, d: 1.35 }, { x: 3.48, z: -2.02, w: 0.22, d: 0.95 }, { x: 2.75, z: -5.85, w: 0.38, d: 0.16 },
    { x: RING.x, z: RING.z, r: 0.27 }, { x: -3.1, z: -5.75, r: 0.2 },
  ], [chair], still);
  const marker = new THREE.Group();
  {
    const shape = (r: number) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, q = i % 2 ? r * 0.765 : r; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); });
    const ring = (r: number, t: number) => { const o = new THREE.Shape(shape(r)); o.holes.push(new THREE.Path(shape(r - t))); return new THREE.ShapeGeometry(o); };
    const m = new THREE.Mesh(merge([ring(0.2, 0.022), ring(0.115, 0.014)]).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd27a").multiplyScalar(1.4), transparent: true, opacity: 0.85, depthWrite: false }));
    m.renderOrder = 13;
    marker.add(m);
    marker.visible = false;
    scene.add(marker);
  }
  const pose = (t: number, out: Pose) => {
    // Leaving by scroll glides back to the door from wherever the visitor stands.
    const k = smooth(0.5, 1, t), way = smooth(0, 1, t);
    const yaw = Math.atan2(Math.sin(stroll.yaw), Math.cos(stroll.yaw)) * k, pitch = lerp(START.pitch * way, stroll.pitch, k);
    const x = lerp(START.x * way, stroll.x, k), z = lerp(START.z * way, stroll.z, k);
    const eye = EYE - stroll.low * k;
    out.pos.set(x, eye, z);
    out.look.set(x - Math.sin(yaw) * Math.cos(pitch) * 5, eye + Math.sin(pitch) * 5, z - Math.cos(yaw) * Math.cos(pitch) * 5);
  };

  // ---------- the way out ----------
  // A door in the corner, with the apron behind it. The next world is drawn in the opening while it stands open.
  const GATE = { w: 1, h: 2.08, z: -0.32 }, gate = M4(ROOM.x, 0, GATE.z, -Math.PI / 2), door = new THREE.Group(), spill = { value: 0 };
  {
    const { w, h } = GATE, oak = timber("#93694a", 0.45), frame = timber("#5f3f2a", 0.5), t = 0.1;
    add(merge([parts.grain(parts.soft(t, h + t, 0.09, 0.008, [-w / 2 - t / 2, (h + t) / 2, 0.045]), "y"), parts.grain(parts.soft(t, h + t, 0.09, 0.008, [w / 2 + t / 2, (h + t) / 2, 0.045]), "y"), parts.grain(parts.soft(w + t * 2, t, 0.09, 0.008, [0, h + t / 2, 0.045]), "x")]).applyMatrix4(gate), frame);
    const hinge = new THREE.Group();
    // The leaf: a frame around two sunk panels, seen from both sides once it is open.
    const leaf: THREE.BufferGeometry[] = [box(w - 0.02, h - 0.01, 0.022, w / 2, h / 2, 0)];
    for (const [x, y, a, b] of [[0.07, h / 2, 0.12, h - 0.02], [w - 0.07, h / 2, 0.12, h - 0.02], [w / 2, 0.11, w - 0.26, 0.2], [w / 2, h - 0.075, w - 0.26, 0.13], [w / 2, 0.98, w - 0.26, 0.12]] as const) leaf.push(parts.soft(a, b, 0.044, 0.005, [x, y, 0]));
    for (const [y, b] of [[0.565, 0.6], [1.49, 0.8]] as const) leaf.push(parts.soft(w - 0.36, b, 0.036, 0.012, [w / 2, y, 0]));
    gate.clone().multiply(M4(-w / 2, 0, 0.06)).decompose(hinge.position, hinge.quaternion, hinge.scale);
    add(merge(leaf.map((g) => parts.grain(g, "y"))), oak, door);
    add(merge([...[-1, 1].flatMap((k) => [new THREE.CylinderGeometry(0.026, 0.026, 0.008, 28).rotateX(Math.PI / 2).translate(w - 0.07, 1.02, k * 0.026), parts.bar([w - 0.07, 1.02, k * 0.03], [w - 0.07, 1.02, k * 0.062], 0.008), parts.bar([w - 0.07, 1.02, k * 0.06], [w - 0.19, 1.02, k * 0.06], 0.009)])]), brass, door);
    hinge.add(door);
    scene.add(hinge);
    const { c, g } = canvas(1024, 256);
    g.fillStyle = "#100e0c";
    g.fillRect(0, 0, 1024, 256);
    g.fillStyle = "#f2c14e";
    g.font = `700 118px ${fonts.sans}`;
    g.fillText("Gate 05", 56, 126);
    g.fillStyle = "#8be8c8";
    g.font = `500 62px ${fonts.sans}`;
    g.fillText("Now boarding", 58, 208);
    g.fillStyle = "#f2c14e";
    g.translate(850, 128);
    g.rotate(Math.PI / 4);
    g.scale(6.4, 6.4);
    g.translate(-12, -12);
    g.fill(new Path2D("M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"));
    const sign = handOver(new THREE.CanvasTexture(c));
    sign.colorSpace = THREE.SRGBColorSpace;
    sign.anisotropy = 8;
    add(parts.soft(1.16, 0.3, 0.07, 0.012, [0, h + 0.3, 0.04]).applyMatrix4(gate), black);
    add(new THREE.PlaneGeometry(1.1, 0.275).applyMatrix4(on(gate, 0, h + 0.3, 0.0765)), new THREE.MeshBasicMaterial({ map: sign, color: new THREE.Color().setScalar(1.35) }), scene, false);
    // Daylight from outside falls across the boards as it opens.
    const beam = add(new THREE.PlaneGeometry(2.4, 1.7).rotateX(-Math.PI / 2).translate(ROOM.x - 1.22, 0.014, GATE.z), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: spill },
      vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 vU; uniform float uK; void main(){ float a=smoothstep(.5,.28,abs(vU.y-.5)*(1.15-.4*(1.-vU.x)))*vU.x*vU.x*uK; if(a<.003) discard; gl_FragColor=vec4(vec3(1.,.72,.42)*a*.42,1.); }",
    }) as unknown as THREE.Material, scene, false);
    beam.renderOrder = 12;
    beam.receiveShadow = false;
    things.push(new Thing({ id: "gate", anchor: spot(on(gate, 0, 1.62, 0.12)).p, hits: [{ s: [0.16, 2.5, 1.2], at: spot(on(gate, 0, 1.25, 0.05)).p }], tap: () => {} }));
  }
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(GATE.w, GATE.h), new THREE.ShaderMaterial({
    uniforms: { uNext: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uOpen: { value: 0 } },
    vertexShader: "void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform sampler2D uNext; uniform vec2 uRes; void main(){ gl_FragColor=vec4(texture2D(uNext,gl_FragCoord.xy/uRes).rgb,1.); }",
  }));
  on(gate, 0, GATE.h / 2, 0.024).decompose(opening.position, opening.quaternion, opening.scale);
  opening.visible = false;
  scene.add(opening);
  const STAND = V(2.2, 1.64, GATE.z), LAST = V(3.62, 1.64, GATE.z), portal: PortalInfo = { origin: V(LAST.x, 0, LAST.z), surface: opening, from: 0 };
  const depart = (s: number, from: Pose, out: Pose) => {
    const { hold, out: end } = TAKEOFF, near = smooth(0, hold, s), wide = smooth(hold, hold + 1.05, s), u = clamp((s - hold - 0.65) / (end - hold - 0.65)), T = end - hold - 0.65, way = LAST.x - STAND.x;
    door.rotation.y = -1.85 * wide;
    spill.value = wide;
    opening.visible = s > hold;
    world.portal = s > hold - 0.15 ? portal : undefined;
    out.pos.lerpVectors(from.pos, STAND, near);
    // They come through at the pace they go on with outside.
    if (u > 0) out.pos.x = STAND.x + way * (u * u * (3 - 2 * u) + ((0.94 * T) / way) * (u * u * u - u * u));
    out.pos.y += Math.abs(Math.sin(s * 5.6)) * 0.024 * smooth(0, 0.3, s) * (1 - (u > 0 ? smooth(0.7, 1, u) : smooth(hold - 0.4, hold, s)));
    // Heading and tilt, not the points looked at: from the wall opposite the gate the line between those runs through the eye itself.
    const f = from.look.clone().sub(from.pos), a = Math.atan2(f.z, f.x), b = Math.atan2(f.y, Math.hypot(f.x, f.z)), yaw = Math.atan2(Math.sin(a), Math.cos(a)) * (1 - near), tip = lerp(b, 0.027, near);
    out.look.set(out.pos.x + Math.cos(yaw) * Math.cos(tip) * 6, out.pos.y + Math.sin(tip) * 6, out.pos.z + Math.sin(yaw) * Math.cos(tip) * 6);
    if (u > 0) out.look.set(out.pos.x + 16.6, lerp(1.8 + (12 / 6) * 0.16, 2.35, u), GATE.z);
  };
  const home = () => { door.rotation.y = 0; spill.value = 0; opening.visible = false; world.portal = undefined; };

  const world: Room & { portal?: PortalInfo } = {
    portal: undefined, scene, pose, stroll, screens: things, depart, home,
    sounds: { tap: "switch", done: "switch", step: (x, z) => (Math.abs(x - 0.35) < 1.5 && Math.abs(z + 3.05) < 1.06 ? ["carpet", 1] : ["wood", 1]) },
    envFrom: studio, envIntensity: 0.9,
    bake: [...skin.bake, ...range.bake],
    grade,
    setHover: (s) => things.forEach((t) => (t.hovered = t.slug === s)),
    update(f) {
      time.value = f.time;
      light.uDay.value = damp(light.uDay.value, evening ? 0 : 1, 1.8, f.dt);
      light.uLamp.value = damp(light.uLamp.value, evening ? 1 : 0, evening ? 3 : 5, f.dt);
      sun.intensity = 9 * light.uDay.value;
      photos.update(light.uDay.value);
      views.load(light.uDay.value, f.dt);
      const u = (dust.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = f.time;
      u.uCam.value.copy(f.camera.position);
      u.uA.value = 0.1 + 0.45 * light.uDay.value;
      if (f.t < 0.45) stroll.reset();
      const spot = f.active && f.t > 0.97 ? stroll.goal ?? stroll.spot : null;
      marker.visible = !!spot;
      if (spot) {
        marker.position.set(damp(marker.position.x, spot.x, 26, f.dt), 0.016, damp(marker.position.z, spot.z, 26, f.dt));
        marker.rotation.y = f.time * 0.5;
        marker.scale.setScalar(stroll.goal ? 0.86 + 0.1 * Math.sin(f.time * 9) : 1);
      }
      const n = near(f);
      budget.left = 1;
      things.forEach((t) => t.update(f, n));
    },
    dispose() { things.forEach((t) => t.dispose()); photos.dispose(); views.dispose(); skin.dispose(); range.dispose(); steamM.dispose(); ikat.dispose(); blue.dispose(); rugMap.dispose(); },
  };
  return world;
}
