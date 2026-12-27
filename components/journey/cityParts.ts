import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lerp, rng, type Building } from "./util";

/* Geometry for the city: panel-block modules with star-lattice sunscreens, tram, cars, trees, dome. */
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** A geometry without an index gets the plain one, so that the shared corners of all others stay shared. */
const indexed = (x: THREE.BufferGeometry) => (x.index ? x : x.setIndex(Array.from({ length: x.attributes.position.count }, (_, i) => i)));
export const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map(indexed))!;

export const CELL_W = 3.3, CELL_H = 3.05;

/** A bar seen only from the front: its face, and unless `flat` its upper and lower sides. */
function strut(l: number, bar: number, depth: number, flat: boolean) {
  const face = new THREE.PlaneGeometry(l, bar).translate(0, 0, depth / 2);
  if (flat) return face.toNonIndexed();
  return merge([face, new THREE.PlaneGeometry(l, depth).rotateX(-Math.PI / 2).translate(0, bar / 2, 0), new THREE.PlaneGeometry(l, depth).rotateX(Math.PI / 2).translate(0, -bar / 2, 0)]);
}

/** Eight-point-star lattice panel, the sunscreen of the block. Faces +z; `flat` is the version for far away. */
export function lattice(w: number, h: number, nx: number, ny: number, bar = 0.075, depth = 0.12, flat = false) {
  const out: THREE.BufferGeometry[] = [];
  const cw = w / nx, ch = h / ny;
  const seg = (x0: number, y0: number, x1: number, y1: number) => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    out.push(strut(l + bar * 0.6, bar, depth, flat).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0));
  };
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const cx = -w / 2 + cw * (i + 0.5), cy = -h / 2 + ch * (j + 0.5);
      const R = Math.min(cw, ch) * 0.5, ri = R * 0.62;
      const p = Array.from({ length: 16 }, (_, k) => {
        const a = (k * Math.PI) / 8;
        const q = k % 2 ? ri : R;
        return [cx + Math.cos(a) * q, cy + Math.sin(a) * q] as const;
      });
      p.forEach((a, k) => seg(a[0], a[1], p[(k + 1) % 16][0], p[(k + 1) % 16][1]));
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) seg(cx + sx * R * 0.707, cy + sy * R * 0.707, cx + (sx * cw) / 2, cy + (sy * ch) / 2);
    }
  for (const s of [-1, 1]) { out.push(box(w, bar * 1.6, depth * 1.3, 0, (s * h) / 2, 0)); out.push(box(bar * 1.6, h, depth * 1.3, (s * w) / 2, 0, 0)); }
  return merge(out);
}

/** One bay of a panel block; front plane at z = 0, room goes back to -z. */
export function bay(kind: "window" | "balcony" | "screen", flat = false) {
  const W = CELL_W, H = CELL_H;
  const wall: THREE.BufferGeometry[] = [box(W, 0.24, 1.5, 0, -H / 2 + 0.12, -0.55), box(0.2, H, 1.3, -W / 2 + 0.1, 0, -0.65)];
  const glass: THREE.BufferGeometry[] = [];
  const frame: THREE.BufferGeometry[] = [];
  const screen: THREE.BufferGeometry[] = [];
  const z = kind === "window" ? -0.32 : -1.25;
  const ww = kind === "window" ? 1.75 : 2.3, wh = kind === "window" ? 1.6 : 2.1, wy = kind === "window" ? 0.18 : -0.05;
  const side = (W - ww) / 2;
  wall.push(box(side, H, 0.22, -W / 2 + side / 2, 0, z), box(side, H, 0.22, W / 2 - side / 2, 0, z));
  const top = H / 2 - (wy + wh / 2), bot = H / 2 + (wy - wh / 2);
  wall.push(box(ww, top, 0.22, 0, H / 2 - top / 2, z), box(ww, bot, 0.22, 0, -H / 2 + bot / 2, z));
  glass.push(box(ww, wh, 0.03, 0, wy, z - 0.08));
  for (const x of [-ww / 2 + 0.04, 0.12, ww / 2 - 0.04]) frame.push(box(0.07, wh, 0.09, x, wy, z - 0.04));
  for (const y of [-wh / 2 + 0.04, wh / 2 - 0.04]) frame.push(box(ww, 0.07, 0.09, 0, wy + y, z - 0.04));
  if (kind === "window") { wall.push(box(ww + 0.3, 0.09, 0.32, 0, wy - wh / 2 - 0.03, z + 0.14)); frame.push(box(0.75, 0.5, 0.36, 0.95, wy - wh / 2 - 0.42, z + 0.3)); }
  if (kind === "balcony") {
    screen.push(lattice(W - 0.24, 1.02, 3, 1, 0.055, 0.09, flat).translate(0.1, -H / 2 + 0.75, 0.13));
    wall.push(box(W, 0.1, 0.2, 0, -H / 2 + 1.34, 0.13));
  }
  if (kind === "screen") screen.push(lattice(W - 0.22, H - 0.24, 2, 2, 0.085, 0.16, flat).translate(0.1, 0.1, 0.08));
  return { wall: merge(wall), glass: merge(glass), frame: merge(frame), screen: screen.length ? merge(screen) : null };
}

/**
 * A flat whose outer wall has fallen away: floors, a partition with a doorway,
 * papered walls and what was left behind. Same frame as the solid room it
 * replaces; `open` is the side (local ±x) the visitor looks in from.
 */
export function openRoom(open: 1 | -1, depth: number) {
  const W = CELL_W, H = CELL_H, D = depth, far = -open * (W / 2);
  const shell = [
    box(W + 0.35, 0.24, D, open * 0.17, -H / 2 + 0.12, 0), box(W, H, 0.2, 0, 0, -D / 2 + 0.1), box(0.2, H, D, far, 0, 0),
    box(0.22, H * 0.62, D * 0.2, -far - open * 0.11, -H * 0.19, -D * 0.38), box(0.22, H * 0.3, D * 0.16, -far - open * 0.11, H * 0.35, -D * 0.02),
  ];
  // Partition across the flat, doorway toward the far wall.
  const pz = -D * 0.1;
  shell.push(box(W * 0.5, H, 0.12, open * W * 0.25, 0, pz), box(0.5, H, 0.12, far + open * 0.25, 0, pz), box(W, 0.75, 0.12, 0, H / 2 - 0.37, pz));
  const paper = [
    new THREE.PlaneGeometry(D - 0.3, H - 0.24).rotateY((open * Math.PI) / 2).translate(far + open * 0.115, 0.12, 0),
    new THREE.PlaneGeometry(W * 0.5, H - 0.24).translate(open * W * 0.25, 0.12, pz + 0.07), new THREE.PlaneGeometry(W - 0.2, H - 0.24).translate(0, 0.12, -D / 2 + 0.215),
  ];
  const y = -H / 2 + 0.24;
  const things = [
    box(1.9, 0.42, 0.8, far + open * 1.1, y + 0.3, 1.1), box(1.9, 0.5, 0.2, far + open * 1.1, y + 0.7, 0.75), box(0.5, 1.9, 1.3, far + open * 0.36, y + 0.95, 3.6),
    box(0.9, 0.05, 0.9, far + open * 1.5, y + 0.72, 2.6), box(0.07, 0.72, 0.07, far + open * 1.5, y + 0.36, 2.6), box(0.6, 1.5, 0.5, far + open * 0.42, y + 0.75, -3.2), box(1.4, 0.35, 2, far + open * 0.9, y + 0.2, -3.9),
  ];
  return { shell: merge(shell), paper: merge(paper), things: merge(things) };
}

/** Bus shelter: a folded concrete wave over a mosaic wall, as along so many roads here. Opens to +z, 5.6 m wide. */
export function shelter() {
  const top = new THREE.Shape(), n = 40, w = 6.4;
  const wave = (k: number) => 2.72 + 0.34 * Math.abs(Math.sin((k / n) * Math.PI * 4)) + 0.12 * (k / n);
  for (let k = 0; k <= n; k++) { const x = -w / 2 + (w * k) / n; if (k) top.lineTo(x, wave(k)); else top.moveTo(x, wave(0)); }
  for (let k = n; k >= 0; k--) top.lineTo(-w / 2 + (w * k) / n, wave(k) + 0.14);
  const roof = new THREE.ExtrudeGeometry(top, { depth: 2.7, bevelEnabled: false }).translate(0, 0, -1.15);
  return {
    concrete: merge([roof, box(5.7, 2.75, 0.2, 0, 1.37, -1), box(0.2, 2.7, 1.5, 2.75, 1.35, -0.35), box(0.34, 2.9, 0.34, -2.6, 1.45, 1), box(3.6, 0.1, 0.5, 0.5, 0.5, -0.55), box(0.16, 0.5, 0.4, -0.9, 0.25, -0.55), box(0.16, 0.5, 0.4, 1.9, 0.25, -0.55), box(6.4, 0.16, 3, 0, 0.02, 0)]),
    mosaic: new THREE.PlaneGeometry(5.5, 2.5).translate(0, 1.42, -0.89),
  };
}

/** Trunk and branches as tapered tubes, one main limb after the other; returns twig ends for leaves. */
export function* tree(seed: number, height: number, spread: number): Building<{ wood: THREE.BufferGeometry; tips: THREE.Vector3[] }> {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const tips: THREE.Vector3[] = [];
  function* grow(p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number): Building<void> {
    if (depth === 1) yield;
    const pts = [p.clone()];
    const q = p.clone(), dir = d.clone();
    const n = depth === 0 ? 6 : 4;
    for (let i = 0; i < n; i++) {
      dir.add(new THREE.Vector3((r() - 0.5) * 0.34, depth ? 0.09 : 0.05, (r() - 0.5) * 0.34)).normalize();
      q.addScaledVector(dir, len / n);
      pts.push(q.clone());
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = depth === 0 ? 12 : depth < 3 ? 6 : 3, sides = depth === 0 ? 11 : depth < 2 ? 7 : 4;
    const g = new THREE.TubeGeometry(curve, segs, 1, sides, false);
    const pos = g.attributes.position;
    const end = rad * (depth === 0 ? 0.6 : 0.45);
    for (let i = 0; i <= segs; i++) {
      const c = curve.getPointAt(i / segs);
      const root = depth === 0 ? 1 + 1.1 * Math.pow(1 - Math.min(1, i / 2.5), 2) : 1;
      const rr = lerp(rad, end, i / segs) * root;
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        const wob = depth === 0 ? 1 + 0.16 * Math.sin(j * 2.6 + seed) : 1;
        pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * rr * wob, c.y + (pos.getY(k) - c.y) * rr, c.z + (pos.getZ(k) - c.z) * rr * wob);
      }
    }
    g.computeVertexNormals();
    parts.push(g);
    if (depth >= 3) { tips.push(q.clone(), curve.getPointAt(0.5)); return; }
    if (depth === 2) tips.push(q.clone());
    const kids = depth === 0 ? 5 : 3;
    for (let i = 0; i < kids; i++) {
      const at = curve.getPointAt(depth === 0 ? 0.52 + (0.48 * i) / (kids - 1) : 0.4 + 0.6 * ((i + r() * 0.5) / kids));
      const a = (i / kids) * 6.28 + r() * 1.6;
      const nd = dir.clone().multiplyScalar(0.45).add(new THREE.Vector3(Math.cos(a) * spread, 0.35 + r() * 0.35, Math.sin(a) * spread)).normalize();
      yield* grow(at, nd, len * (depth === 0 ? 0.62 : 0.66) * (0.8 + r() * 0.4), end * (depth === 0 ? 0.78 : 0.85), depth + 1);
    }
  }
  yield* grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2), height * 0.52, height * 0.034, 0);
  yield;
  return { wood: merge(parts.map((g) => { g.deleteAttribute("uv"); return g; })), tips };
}

/** Two-tone city tram, rounded ends, one door bay with an advert frame on the nose side. Length along z. */
export function tram() {
  const L = 13, W = 2.5;
  const shell = (y0: number, y1: number, inset: number, len = L) => {
    const s = new THREE.Shape();
    const w = W / 2 - inset, l = len / 2 - inset, r = 0.75;
    s.moveTo(-w + r * 0.6, -l); s.lineTo(w - r * 0.6, -l); s.quadraticCurveTo(w, -l, w, -l + r); s.lineTo(w, l - r); s.quadraticCurveTo(w, l, w - r * 0.6, l); s.lineTo(-w + r * 0.6, l); s.quadraticCurveTo(-w, l, -w, l - r); s.lineTo(-w, -l + r); s.quadraticCurveTo(-w, -l, -w + r * 0.6, -l);
    return new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  };
  const low = merge([shell(0.42, 1.42, 0)]);
  const posts: THREE.BufferGeometry[] = [shell(2.45, 2.72, 0), shell(2.72, 2.95, 0.16), box(1.1, 0.24, 3, 0, 3.05, 1), box(1.1, 0.24, 2, 0, 3.05, -3)];
  for (let z = -5.7; z <= 5.75; z += 1.27) for (const x of [-1, 1]) posts.push(box(0.1, 1.05, 0.16, x * (W / 2 - 0.05), 1.94, z));
  for (const z of [-1, 1]) for (const x of [-0.95, 0.95]) posts.push(box(0.12, 1.05, 0.12, x, 1.94, z * (L / 2 - 0.16)));
  const glass = shell(1.42, 2.45, 0.08);
  const dark: THREE.BufferGeometry[] = [box(2.1, 0.32, 3.2, 0, 0.32, -3.8), box(2.1, 0.32, 3.2, 0, 0.32, 3.8), box(2.52, 0.07, L - 1.6, 0, 1.4, 0)];
  for (const z of [-4.7, -2.9, 2.9, 4.7]) for (const x of [-0.75, 0.75]) dark.push(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 18).rotateZ(Math.PI / 2).translate(x, 0.32, z));
  // Folded current collector.
  dark.push(box(0.05, 0.05, 2.1).rotateX(0.62).translate(-0.35, 3.75, 0.2), box(0.05, 0.05, 2.1).rotateX(0.62).translate(0.35, 3.75, 0.2), box(0.05, 0.05, 1.9).rotateX(-0.55).translate(0, 4.75, 0.3), box(1.6, 0.05, 0.08, 0, 5.2, -0.5));
  return { low, high: merge(posts), glass, dark: merge(dark), length: L };
}

/** Ribbed turquoise dome on a tall drum. */
export function dome() {
  const N = 96, M = 40, R = 8;
  const g = new THREE.PlaneGeometry(1, 1, N, M);
  const p = g.attributes.position;
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const v = j / M, a = (i / N) * Math.PI * 2;
      const swell = Math.sin(Math.min(1, v * 1.12 + 0.12) * Math.PI * 0.5);
      const prof = v < 0.3 ? lerp(0.93, 1.06, Math.sin((v / 0.3) * 1.57)) : 1.06 * Math.pow(Math.cos(((v - 0.3) / 0.7) * 1.57), 0.72);
      const rib = 1 + 0.045 * Math.abs(Math.sin(a * 16)) * swell;
      const rr = R * prof * rib;
      p.setXYZ(j * (N + 1) + i, Math.cos(a) * rr, v * R * 1.45, -Math.sin(a) * rr);
    }
  g.computeVertexNormals();
  return { dome: g, drum: new THREE.CylinderGeometry(7, 7.2, 8, 64, 1, true).translate(0, -4, 0), R };
}

/** The television mast, 150 m of it: three raking legs that meet a third of the way up. */
export function mast() {
  const H = 150;
  const m: THREE.BufferGeometry[] = [];
  const leg = (a: number) => {
    const foot = new THREE.Vector3(Math.cos(a) * 21, 0, Math.sin(a) * 21), head = new THREE.Vector3(Math.cos(a) * 2, H * 0.36, Math.sin(a) * 2);
    const l = foot.distanceTo(head);
    m.push(new THREE.CylinderGeometry(1.5, 2.6, l, 8).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.clone().sub(foot).normalize())).translate(foot.x, foot.y, foot.z));
  };
  for (const a of [0.4, 0.4 + 2.094, 0.4 + 4.189]) leg(a);
  m.push(new THREE.CylinderGeometry(2.6, 4.2, H * 0.6, 14).translate(0, H * 0.3, 0), new THREE.CylinderGeometry(1.1, 2, H * 0.24, 10).translate(0, H * 0.7, 0), new THREE.CylinderGeometry(0.25, 0.8, H * 0.2, 8).translate(0, H * 0.92, 0));
  for (const [y, r, t] of [[0.36, 7.5, 3], [0.4, 9, 2.4], [0.44, 7, 2], [0.6, 4.4, 2.4], [0.82, 2.4, 1.2]] as const) m.push(new THREE.CylinderGeometry(r, r * 0.86, t, 24).translate(0, H * y, 0));
  return merge(m);
}
