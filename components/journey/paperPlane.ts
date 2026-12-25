import * as THREE from "three";
import { clamp, smooth } from "./util";

/*
 * A sheet of paper that really folds. The sheet is cut along its future creases
 * into flat pieces; every fold turns the pieces on one side of a line about
 * that line, one fold after the other, as fingers would. At 0 it is an A4 page
 * lying in the xy plane with its top at +y and its print towards +z; at 1 it is
 * a dart flying towards +y with +z up.
 */
/** The way out of the workshop, in seconds: until when the plane can wait in the air, when it has left, and the flight outside. */
export const TAKEOFF = { hold: 3.9, out: 5.5 }, FLIGHT = 15;
/** The share of the flight after which the line is written. */
export const WRITTEN = 0.9;
/** How the visitor sits on it: where it is from their eyes, and how many times larger than a sheet of paper. */
export const seat = (narrow: boolean) => ({ at: narrow ? new THREE.Vector3(0, -1.25, -2.55) : new THREE.Vector3(0.1, -1.05, -2.9), scale: narrow ? 12.5 : 13.5 });
/** Which way they look. */
export const AHEAD = new THREE.Vector3(0, -0.75, -10);

type P2 = [number, number];
interface Fold {
  /** A point on the crease and the way into the side that moves. */
  p: P2;
  m: P2;
  /** When it happens, 0..1 of the whole, and how far it goes. */
  from: number;
  to: number;
  angle: number;
  /** Paper lies on paper: how much higher the moved side ends up. */
  lift: number;
}
interface Piece { at: P2[]; now: P2[]; folds: Fold[] }

const R8 = Math.PI / 8;
/** Paper is a tenth of a millimetre; a little more keeps the layers apart on screen. */
const SHEET = 0.0003;
export const PAGE = { w: 0.21, h: 0.297 };
/** Half the depth of the part one holds it by. */
const KEEL = 0.026;
const UP = 1.5, DOWN = UP - 0.13;

function folds(): Fold[] {
  const nose: P2 = [0, PAGE.h / 2], all: Fold[] = [];
  const pair = (p: P2, m: P2, from: number, to: number, angle: number, lift = 0) => {
    // The second hand is a little behind the first.
    all.push({ p, m, from, to: to - 0.03, angle, lift }, { p: [-p[0], p[1]], m: [-m[0], m[1]], from: from + 0.03, to, angle, lift });
  };
  // The two top corners to the middle, then the two new edges to the middle again.
  pair(nose, [Math.cos(2 * R8), Math.sin(2 * R8)], 0, 0.27, Math.PI, SHEET);
  pair(nose, [Math.cos(R8), Math.sin(R8)], 0.25, 0.5, Math.PI, 3 * SHEET);
  // Wings are bent back down while the halves come up.
  pair([KEEL, 0], [1, 0], 0.66, 1, -DOWN);
  pair([0, 0], [1, 0], 0.48, 0.78, UP);
  return all;
}

function cut(): { pieces: Piece[]; list: Fold[] } {
  const w = PAGE.w / 2, h = PAGE.h / 2, list = folds();
  const page: P2[] = [[-w, -h], [w, -h], [w, h], [-w, h]];
  let pieces: Piece[] = [{ at: page, now: page.map((q) => [...q] as P2), folds: [] }];
  for (const f of list) {
    const out: Piece[] = [], far = (q: P2) => (q[0] - f.p[0]) * f.m[0] + (q[1] - f.p[1]) * f.m[1];
    for (const s of pieces) {
      const sides: [Piece, Piece] = [{ at: [], now: [], folds: [...s.folds] }, { at: [], now: [], folds: [...s.folds, f] }];
      s.now.forEach((q, i) => {
        const j = (i + 1) % s.now.length, a = far(q), b = far(s.now[j]);
        for (const [k, side] of sides.entries()) if (k ? a >= -1e-9 : a <= 1e-9) { side.at.push(s.at[i]); side.now.push(q); }
        if ((a > 1e-9 && b < -1e-9) || (a < -1e-9 && b > 1e-9)) {
          const t = a / (a - b), mid = (u: P2, v: P2): P2 => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
          for (const side of sides) { side.at.push(mid(s.at[i], s.at[j])); side.now.push(mid(q, s.now[j])); }
        }
      });
      for (const [k, side] of sides.entries()) {
        const area = Math.abs(side.now.reduce((sum, q, i) => { const n = side.now[(i + 1) % side.now.length]; return sum + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
        if (side.now.length < 3 || area < 1e-8) continue;
        // A full fold lands flat again, mirrored in the crease; the later creases are drawn on that.
        if (k && f.angle > 3) side.now = side.now.map((q) => { const d = far(q); return [q[0] - 2 * d * f.m[0], q[1] - 2 * d * f.m[1]]; });
        out.push(side);
      }
    }
    pieces = out;
  }
  return { pieces, list };
}

export function paperPlane() {
  const { pieces } = cut();
  const tri: { s: Piece; at: P2 }[] = [];
  // Pieces keep the page's own winding, so the printed side stays the front.
  for (const s of pieces) for (let i = 1; i < s.at.length - 1; i++) for (const k of [0, i, i + 1]) tri.push({ s, at: s.at[k] });
  const geometry = new THREE.BufferGeometry(), pos = new Float32Array(tri.length * 3), nor = new Float32Array(tri.length * 3);
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(tri.flatMap(({ at }) => [at[0] / PAGE.w + 0.5, at[1] / PAGE.h + 0.5]), 2));
  // It never leaves this ball, whatever its shape.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.19);
  let last = -1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const fold = (k: number) => {
    k = clamp(k);
    if (k === last) return;
    last = k;
    tri.forEach(({ s, at }, i) => {
      let x = at[0], y = at[1], z = 0;
      for (const f of s.folds) {
        const e = smooth(f.from, f.to, k), t = e * f.angle;
        if (!t) continue;
        const u = (x - f.p[0]) * f.m[0] + (y - f.p[1]) * f.m[1], v = u * Math.cos(t) - z * Math.sin(t) - u;
        z = u * Math.sin(t) + z * Math.cos(t) + f.lift * e;
        x += v * f.m[0];
        y += v * f.m[1];
      }
      pos.set([x, y, z], i * 3);
    });
    for (let i = 0; i < pos.length; i += 9) {
      a.fromArray(pos, i);
      b.fromArray(pos, i + 3).sub(a);
      c.fromArray(pos, i + 6).sub(a);
      b.cross(c).normalize();
      for (let j = 0; j < 9; j += 3) b.toArray(nor, i + j);
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
  };
  fold(0);
  return { geometry, fold };
}

/** The print is on one side only; the other is bare paper. */
export function printed<T extends THREE.MeshStandardMaterial>(m: T): T {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb=diffuse*vec3(.95,.93,.88);");
  };
  m.customProgramCacheKey = () => `${key()}|printed`;
  return m;
}
