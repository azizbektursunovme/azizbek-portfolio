import * as THREE from "three";
import { box, merge } from "./cityParts";
import { clamp, lerp, smooth, type Building } from "./util";

/*
 * Made-up everyday vehicles, lofted from side profiles: smooth body panels,
 * real window openings with pillars, wheel arches cut out of the sides.
 * Nose toward +z.
 */
export interface VehicleShape {
  L: number; W: number;
  belt: number; roof: number; hood: number; tail: number;
  /** z of: rear glass foot, rear roof edge, front roof edge, windscreen foot */
  glass: [number, number, number, number];
  wheels: [number, number];
  pillars: number[];
  /** Blind panels behind the front doors, as on a delivery van. */
  panel?: boolean;
}
export const SEDAN: VehicleShape = { L: 4.45, W: 1.72, belt: 0.95, roof: 1.42, hood: 0.86, tail: 0.95, glass: [-1.5, -0.82, 0.3, 1.02], wheels: [-1.32, 1.36], pillars: [-0.28] };
export const HATCH: VehicleShape = { L: 3.85, W: 1.62, belt: 0.93, roof: 1.46, hood: 0.88, tail: 0.95, glass: [-1.82, -1.42, 0.2, 0.92], wheels: [-1.16, 1.2], pillars: [-0.35, -1.12] };
export const VAN: VehicleShape = { L: 4.7, W: 1.84, belt: 1.12, roof: 2.06, hood: 1.06, tail: 1.12, glass: [-2.3, -2.22, 0.86, 1.62], wheels: [-1.45, 1.5], pillars: [-0.1], panel: true };

/** `detail`: 2 up close on strong machines, 1 up close elsewhere, 0 from afar. */
export type Vehicle = Record<"paint" | "glass" | "dark" | "metal" | "lamps" | "tail", THREE.BufferGeometry>;
export function* vehicle(s: VehicleShape, detail: 0 | 1 | 2 = 2): Building<Vehicle> {
  const NX = [26, 60, 110][detail], NR = [12, 24, 40][detail], R = 0.37, hw = s.W / 2;
  const z0 = -s.L / 2, z1 = s.L / 2;
  const build = (point: (i: number, j: number) => [number, number, number], ni: number, nj: number, kind: (i: number, j: number, c: THREE.Vector3) => 0 | 1 | 2) => {
    const P: number[] = [];
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) P.push(...point(i, j));
    const idx: number[][] = [[], [], []];
    const all: number[] = [];
    const c = new THREE.Vector3();
    for (let i = 0; i < ni; i++)
      for (let j = 0; j < nj; j++) {
        const a = i * (nj + 1) + j, b = a + 1, d = a + nj + 1, e = d + 1;
        const tri = [a, b, e, a, e, d];
        all.push(...tri);
        c.set((P[a * 3] + P[e * 3]) / 2, (P[a * 3 + 1] + P[e * 3 + 1]) / 2, (P[a * 3 + 2] + P[e * 3 + 2]) / 2);
        const k = kind(i, j, c);
        idx[k].push(...tri);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(all);
    g.computeVertexNormals();
    return idx.map((ii) => { const x = g.clone(); x.setIndex(ii); return x; });
  };

  // Lower body.
  const endK = (z: number) => clamp(Math.min(z - z0, z1 - z) / 0.42);
  const deck = (z: number) => {
    const front = lerp(s.belt, s.hood - 0.14, Math.pow(smooth(s.glass[3] - 0.2, z1, z), 1.4));
    const rear = lerp(s.belt, s.tail - 0.05, smooth(s.glass[0] + 0.2, z0, z));
    const k = endK(z);
    return Math.min(front, rear) - 0.2 * Math.pow(1 - k, 2.4);
  };
  const width = (z: number) => hw * (1 - 0.15 * Math.pow(1 - endK(z), 2.2) - 0.05 * Math.pow(Math.abs(z) / (s.L / 2), 3));
  const inArch = (y: number, z: number, pad: number) => s.wheels.some((w) => Math.hypot(z - w, y - 0.33) < R + pad);
  const body = build(
    (i, j) => {
      const u = i / NX;
      const z = lerp(z0, z1, u);
      const d = deck(z), w = width(z), lo = 0.26 + 0.1 * Math.pow(1 - endK(z), 2);
      const v = (j / NR) * 2 - 1, sg = Math.sign(v) || 1, a = Math.abs(v);
      // a: 1 at the sill, 0.45 at the shoulder, 0 on the centre line.
      if (a > 0.42) {
        const t = (1 - a) / 0.58;
        const y = lerp(lo, d - 0.035, t);
        const bulge = 1 - 0.05 * Math.pow(Math.abs(t - 0.5) * 2, 2.5) + (Math.abs(t - 0.62) < 0.05 ? 0.012 : 0);
        return [sg * w * bulge, y, z];
      }
      const t = a / 0.42;
      const round = 1 - Math.pow(t, 7);
      return [sg * w * 0.985 * Math.pow(t, 0.92), d - 0.035 + 0.035 * round + 0.025 * (1 - t * t), z];
    },
    NX, NR,
    (_, __, c) => (Math.abs(c.x) > hw * 0.72 && inArch(c.y, c.z, 0) ? 2 : 0),
  );

  yield;
  // Nose and tail panels close the shell, slightly domed.
  const cap = (z: number, e: number) => {
    const w = width(z), lo = 0.36, hi = deck(z) + 0.02, P: number[] = [], I: number[] = [];
    const nx = 10, ny = 5;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1, v = j / ny;
      P.push(u * w * (1 - 0.03 * Math.abs(v - 0.5)), lerp(lo, hi, v), z + e * 0.055 * (1 - Math.pow(Math.abs(u), 4)) * Math.sin(v * Math.PI * 0.9 + 0.15));
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      I.push(...(e > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  };

  // Cabin.
  const [g0, g1, g2, g3] = s.glass;
  const NG = [18, 46, 84][detail], NH = [10, 20, 34][detail];
  const top = (z: number) => {
    if (z < g1) return lerp(s.belt - 0.02, s.roof, Math.pow(clamp((z - g0) / (g1 - g0)), 0.86));
    if (z > g2) return lerp(s.belt - 0.04, s.roof, Math.pow(clamp((g3 - z) / (g3 - g2)), 0.84));
    const m = (z - g1) / (g2 - g1);
    return s.roof + 0.045 * Math.sin(m * Math.PI);
  };
  const inset = s.panel ? 0.09 : 0.2;
  const cabin = build(
    (i, j) => {
      const z = lerp(g0, g3, i / NG);
      const h = top(z);
      const full = (y: number) => (hw - 0.05) - inset * Math.pow(Math.max(0, (y - s.belt) / (s.roof - s.belt)), 1.25);
      const v = (j / NH) * 2 - 1, sg = Math.sign(v) || 1, a = Math.abs(v);
      if (a > 0.45) {
        const t = (1 - a) / 0.55;
        const y = lerp(s.belt - 0.05, h, t);
        return [sg * full(y), y, z];
      }
      const t = a / 0.45;
      return [sg * full(h) * t, h + 0.05 * (1 - Math.pow(t, 2.4)), z];
    },
    NG, NH,
    (i, j, c) => {
      const a = Math.abs(((j + 0.5) / NH) * 2 - 1);
      if (a > 0.45) {
        const t = (1 - a) / 0.55;
        const pillar = s.pillars.some((p) => Math.abs(c.z - p) < 0.05) || c.z < g0 + (s.panel ? 0 : 0.24) || c.z > g3 - 0.2;
        const blind = s.panel && c.z < s.pillars[0];
        return t > 0.16 && t < 0.86 && !pillar && !blind ? 1 : 0;
      }
      const slope = c.z < g1 - 0.03 || c.z > g2 + 0.03;
      const inner = a < 0.38 && (c.z < 0 ? c.z > g0 + 0.07 : c.z < g3 - 0.06);
      return slope && inner ? 1 : 0;
    },
  );

  yield;
  const strip = (g: THREE.BufferGeometry) => { g.deleteAttribute("uv"); return g; };
  const m = (l: THREE.BufferGeometry[]) => merge(l.map(strip));
  const dark: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [];
  for (const wz of s.wheels)
    for (const sx of [-1, 1]) {
      const x = sx * (hw - 0.12);
      dark.push(new THREE.TorusGeometry(0.235, 0.088, 10, 28).rotateY(Math.PI / 2).scale(1.25, 1, 1).translate(x, 0.3, wz));
      dark.push(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.42, 24, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(sx * (hw - 0.24), 0.33, wz));
      metal.push(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 20).rotateZ((-sx * Math.PI) / 2).translate(x + sx * 0.06, 0.3, wz), new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10).rotateZ(Math.PI / 2).translate(x + sx * 0.09, 0.3, wz));
      // Lip around the arch hides the cut.
      dark.push(new THREE.TorusGeometry(R + 0.008, 0.02, 6, 26, Math.PI * 1.06).rotateZ(-0.09).rotateY(Math.PI / 2).translate(sx * (hw - 0.012), 0.33, wz));
    }
  const wb = hw * 1.7;
  for (const e of [-1, 1]) {
    const z = e > 0 ? z1 : z0;
    const bump = new THREE.CapsuleGeometry(0.095, wb - 0.1, 5, 12).rotateZ(Math.PI / 2).scale(1, 1.05, 0.8);
    dark.push(bump.translate(0, 0.43, z + e * 0.045));
    dark.push(box(0.5, 0.11, 0.02, 0, 0.59, z + e * 0.062));
  }
  dark.push(box(hw * 0.95, 0.13, 0.05, 0, s.hood - 0.27, z1 + 0.035));
  dark.push(box(s.W * 0.92, 0.02, s.L * 0.9, 0, 0.27, 0));
  for (const sx of [-1, 1]) dark.push(box(0.13, 0.1, 0.07, sx * (hw + 0.06), s.belt + 0.05, g3 - 0.32), box(0.012, 0.5, 0.012, sx * (hw - 0.002), 0.66, s.pillars[0]), box(0.015, 0.03, 0.13, sx * (hw + 0.004), s.belt - 0.12, s.pillars[0] + 0.13));
  const lamps: THREE.BufferGeometry[] = [], tail: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    lamps.push(new THREE.SphereGeometry(0.12, 14, 10).scale(1.25, 0.56, 0.42).translate(sx * hw * 0.6, s.hood - 0.25, z1 - 0.035));
    tail.push(box(0.3, 0.14, 0.05, sx * hw * 0.66, s.tail - 0.27, z0 - 0.01));
  }
  yield;
  const paint = m([body[0], cabin[0], cap(z0, -1), cap(z1, 1)]);
  yield;
  return { paint, glass: strip(cabin[1]), dark: m(dark), metal: m(metal), lamps: m(lamps), tail: m(tail) };
}
