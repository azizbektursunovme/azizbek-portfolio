import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { box, merge } from "./cityParts";
import { rng } from "./util";

/* Things in the workshop, in metres. Every builder faces +z and stands on y = 0 unless it says otherwise. */
type G = THREE.BufferGeometry;
type P = [number, number, number];

/** Box with softened edges. */
export const soft = (w: number, h: number, d: number, r: number, [x, y, z]: P = [0, 0, 0], seg = 2): G => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y, z);
/** Flat slab with round corners, `d` thick, front at z = 0. */
export const slab = (w: number, h: number, d: number, r: number, bevel = 0): G => {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -d + bevel);
};
/** Round bar between two points. */
export const bar = (a: P, b: P, r: number, r2 = r, seg = 10): G => {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length();
  return new THREE.CylinderGeometry(r2, r, l, seg).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
};
const turned = (pts: [number, number][], seg = 28): G => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const disc = (r: number, h: number, [x, y, z]: P, seg = 24): G => new THREE.CylinderGeometry(r, r, h, seg).translate(x, y, z);

/** Timber coordinates: one unit of texture is a metre, and the grain follows `along`. */
export function grain(g: G, along: "x" | "y" | "z", shift = 0): G {
  const m = g.index ? g.toNonIndexed() : g;
  const p = m.attributes.position, n = m.attributes.normal, uv = new Float32Array(p.count * 2);
  const L = { x: 0, y: 1, z: 2 }[along];
  for (let i = 0; i < p.count; i += 3) {
    const a = [0, 1, 2].map((k) => Math.abs(n.getComponent(i, k) + n.getComponent(i + 1, k) + n.getComponent(i + 2, k)));
    let across = [0, 1, 2].filter((k) => k !== L).sort((q, r) => a[q] - a[r])[0];
    // End grain: no direction to follow.
    if (a[L] > a[across] + 1e-3 && a[L] > 1.5) across = (L + 1) % 3;
    for (let k = i; k < i + 3; k++) { uv[k * 2] = p.getComponent(k, across) + shift * 0.37; uv[k * 2 + 1] = p.getComponent(k, a[L] > 1.5 ? (L + 2) % 3 : L) + shift; }
  }
  m.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return m;
}

export function desk(w: number, d: number, h: number) {
  const top = grain(soft(w, 0.045, d, 0.012, [0, h - 0.0225, 0]), "x");
  const wood = merge([top, grain(soft(0.42, 0.34, d - 0.12, 0.012, [w / 2 - 0.3, h - 0.23, 0]), "x", 1.3)]);
  const legs: G[] = [];
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) {
    for (const z of [-d / 2 + 0.07, d / 2 - 0.07]) legs.push(box(0.045, h - 0.045, 0.045, x, (h - 0.045) / 2, z));
    legs.push(box(0.045, 0.045, d - 0.1, x, 0.0225, 0));
  }
  legs.push(box(w - 0.24, 0.05, 0.03, 0, h - 0.1, -d / 2 + 0.1));
  for (const y of [0.13, 0.3]) legs.push(box(0.12, 0.012, 0.02, w / 2 - 0.3, h - y, d / 2 - 0.05));
  return { wood, metal: merge(legs) };
}

export function monitor(w: number, h: number) {
  const y = 0.44;
  return {
    shell: merge([slab(w + 0.022, h + 0.022, 0.026, 0.012, 0.004).translate(0, y, 0), soft(0.34, 0.3, 0.05, 0.02, [0, y - 0.01, -0.045]), bar([0, 0.02, -0.12], [0, y, -0.09], 0.026, 0.022, 16), soft(0.34, 0.014, 0.24, 0.006, [0, 0.007, -0.08])]),
    screen: new THREE.PlaneGeometry(w, h).translate(0, y, 0.001),
    y,
  };
}

/** Sixty-odd low caps; a few in the colours of the floor behind the glass. */
export function keyboard() {
  const cream: G[] = [], dark: G[] = [], accent: G[] = [];
  /** A plain tapered block: at this size nobody sees a rounded edge. */
  const block = (w: number, d: number): G => {
    const g = new THREE.BoxGeometry(w, 0.013, d), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) - Math.sign(p.getX(i)) * 0.0028, p.getY(i), p.getZ(i) - Math.sign(p.getZ(i)) * 0.0028);
    g.computeVertexNormals();
    return g;
  };
  const rows = [14, 14, 13, 12, 8];
  rows.forEach((n, j) => {
    const total = 0.42, u = total / 14.6;
    let x = -total / 2;
    for (let i = 0; i < n; i++) {
      const wide = j === 4 && i === 3 ? 6.2 : i === n - 1 && j < 4 ? (14.6 - (n - 1)) : j === 4 ? 1.2 : 1;
      const cap = block(u * wide - 0.002, u - 0.002).translate(x + (u * wide) / 2, 0.026, -0.06 + j * u);
      (j === 0 && i === 0 ? accent : j === 2 && i === n - 1 ? accent : j === 4 && i !== 3 ? dark : i === n - 1 && j < 4 ? dark : cream).push(cap);
      x += u * wide;
    }
  });
  return { base: soft(0.45, 0.02, 0.165, 0.008, [0, 0.01, 0]), cream: merge(cream), dark: merge(dark), accent: merge(accent) };
}
export const mouse = () => merge([new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.032, 0.034, 0.054), box(0.003, 0.004, 0.02, 0, 0.0335, -0.024)]);

/** Lid tipped back by `tilt`; the screen comes in the lid's own frame. */
export function laptop(w: number, h: number) {
  const D = h + 0.02;
  return {
    base: merge([soft(w + 0.016, 0.014, D, 0.006, [0, 0.007, 0])]),
    keys: merge(Array.from({ length: 65 }, (_, i) => { const c = i % 13, r = Math.floor(i / 13), u = (w * 0.86) / 13, v = (D * 0.42) / 5; return box(u - 0.0032, 0.0022, v - 0.0032, -w * 0.43 + u * (c + 0.5), 0.0152, -D * 0.37 + v * (r + 0.5)); })),
    pad: box(w * 0.34, 0.0008, D * 0.28, 0, 0.0144, D * 0.27),
    lid: slab(w + 0.016, h + 0.018, 0.008, 0.01, 0.002).translate(0, h / 2 + 0.009, 0),
    screen: new THREE.PlaneGeometry(w, h).translate(0, h / 2 + 0.009, 0.0012),
    hinge: -D / 2 + 0.004,
  };
}
export function tablet(w: number, h: number) {
  return { shell: slab(w + 0.022, h + 0.022, 0.009, 0.014, 0.0025), screen: new THREE.PlaneGeometry(w, h).translate(0, 0, 0.001), pencil: merge([bar([0, 0, 0], [0.155, 0, 0], 0.0045), bar([0.155, 0, 0], [0.172, 0, 0], 0.0045, 0.0008)]) };
}
export function phone(w: number, h: number) {
  return { shell: slab(w + 0.008, h + 0.008, 0.01, 0.014, 0.003), screen: slab(w, h, 0.0005, 0.011).translate(0, 0, 0.0014) };
}
/** Slab screens come from an outline, so their texture coordinates are positions; this maps them to 0..1. */
export function fitUv(g: G, w: number, h: number) {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

/** Architect's lamp: heavy foot, two arms, a turned shade. The bulb ends up at `at`, relative to the foot. */
export function lamp(at: P) {
  const elbow: P = [-0.2, 0.3, 0.02], head: P = [at[0] - 0.02, at[1] + 0.07, at[2]];
  const shade = turned([[0.022, 0.1], [0.03, 0.085], [0.045, 0.05], [0.085, -0.02], [0.088, -0.03], [0.083, -0.028], [0.04, 0.045], [0.015, 0.075]], 32).translate(at[0], at[1] + 0.03, at[2]);
  return {
    metal: merge([turned([[0, 0.022], [0.07, 0.022], [0.085, 0.014], [0.087, 0], [0, 0]], 32), bar([0, 0.02, 0], elbow, 0.006), bar(elbow, head, 0.006), new THREE.SphereGeometry(0.014, 12, 8).translate(...elbow), new THREE.SphereGeometry(0.013, 12, 8).translate(...head)]),
    shade, bulb: new THREE.SphereGeometry(0.03, 16, 10).translate(...at),
  };
}

export function chair() {
  const metal: G[] = [disc(0.028, 0.3, [0, 0.27, 0]), disc(0.05, 0.05, [0, 0.41, 0])];
  const black: G[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.cos(a) * 0.29, z = Math.sin(a) * 0.29;
    metal.push(bar([0, 0.13, 0], [x, 0.09, z], 0.02, 0.014));
    black.push(new THREE.CylinderGeometry(0.032, 0.032, 0.026, 16).rotateZ(Math.PI / 2).rotateY(-a + Math.PI / 2).translate(x, 0.032, z));
  }
  metal.push(bar([0, 0.42, -0.18], [0, 0.62, -0.27], 0.018), bar([0.27, 0.45, 0.02], [0.29, 0.66, 0], 0.012), bar([-0.27, 0.45, 0.02], [-0.29, 0.66, 0], 0.012));
  black.push(soft(0.05, 0.03, 0.26, 0.014, [0.29, 0.67, 0]), soft(0.05, 0.03, 0.26, 0.014, [-0.29, 0.67, 0]));
  // The back wraps a little around the sitter.
  const back = soft(0.46, 0.5, 0.07, 0.034, [0, 0, 0], 4);
  const p = back.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.9 * p.getX(i) ** 2 - 0.25 * p.getY(i) ** 2);
  back.computeVertexNormals();
  const cloth = merge([soft(0.5, 0.09, 0.48, 0.042, [0, 0.475, 0.01], 4), back.rotateX(-0.16).translate(0, 0.86, -0.27)]);
  return { metal: merge(metal), black: merge(black), cloth };
}

/** Ring light on a tripod with a phone in the middle. `y` is the height of the ring. */
export function ringLight(y: number) {
  const metal: G[] = [bar([0, 0.42, -0.02], [0, y - 0.25, -0.02], 0.011), bar([0, y - 0.25, -0.02], [0, y - 0.13, -0.01], 0.006), disc(0.022, 0.08, [0, 0.72, -0.02], 14)];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 2; metal.push(bar([0, 0.6, -0.02], [Math.cos(a) * 0.36, 0.01, Math.sin(a) * 0.36 - 0.02], 0.009), bar([0, 0.42, -0.02], [Math.cos(a) * 0.18, 0.31, Math.sin(a) * 0.18 - 0.02], 0.005)); }
  return { metal: merge([...metal, new THREE.TorusGeometry(0.21, 0.03, 12, 56).scale(1, 1, 0.7).translate(0, y, -0.012)]), glow: new THREE.TorusGeometry(0.21, 0.026, 10, 56).scale(1, 1, 0.6).translate(0, y, 0.004) };
}

export function television(w: number, h: number) {
  return { shell: merge([slab(w + 0.02, h + 0.02, 0.03, 0.01, 0.004), soft(w * 0.6, h * 0.5, 0.03, 0.01, [0, -h * 0.12, -0.04]), box(0.03, 0.09, 0.2, -w * 0.33, -h / 2 - 0.045, -0.01), box(0.03, 0.09, 0.2, w * 0.33, -h / 2 - 0.045, -0.01)]), screen: new THREE.PlaneGeometry(w, h).translate(0, 0, 0.001) };
}

/** Low chest with doors; `panels` are where a lattice goes. */
export function chest(w: number, h: number, d: number, doors: number) {
  const wood: G[] = [grain(soft(w, 0.035, d, 0.01, [0, h - 0.0175, 0]), "x"), grain(box(w - 0.04, h - 0.14, d - 0.05, 0, (h - 0.14) / 2 + 0.1, -0.01), "x", 2.1)];
  const legs: G[] = [], panels: { x: number; y: number; w: number; h: number; z: number }[] = [];
  const dw = (w - 0.06) / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + 0.03 + dw * (i + 0.5), y = (h - 0.14) / 2 + 0.1, H = h - 0.17, z = d / 2 - 0.028;
    for (const [bw, bh, bx, by, al] of [[0.045, H, x - dw / 2 + 0.03, y, "y"], [0.045, H, x + dw / 2 - 0.03, y, "y"], [dw - 0.1, 0.045, x, y + H / 2 - 0.0225, "x"], [dw - 0.1, 0.045, x, y - H / 2 + 0.0225, "x"]] as const) wood.push(grain(soft(bw, bh, 0.02, 0.004, [bx, by, z]), al, i + bx));
    panels.push({ x, y, w: dw - 0.12, h: H - 0.1, z: z + 0.002 });
  }
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) for (const z of [-d / 2 + 0.07, d / 2 - 0.07]) legs.push(bar([x, 0, z], [x, 0.11, z], 0.014, 0.022));
  return { wood: merge(wood), legs: merge(legs), panels };
}

/** Pointed arch of the wall niches, from its lower left corner around. */
export function archPoints(w: number, y0: number, y1: number, steps = 14): THREE.Vector2[] {
  const s = y1 - w * 0.42, V = (x: number, y: number) => new THREE.Vector2(x, y);
  const side = Array.from({ length: steps + 1 }, (_, i) => new THREE.CubicBezierCurve(V(-w / 2, s), V(-w / 2, s + (y1 - s) * 0.62), V(-w * 0.22, y1 - (y1 - s) * 0.16), V(0, y1)).getPoint(i / steps));
  return [V(-w / 2, y0), ...side, ...side.slice(0, -1).reverse().map((p) => V(-p.x, p.y)), V(w / 2, y0)];
}
/** Inside of a niche: its back and the band around it, `d` deep, opening at z = 0. */
export function niche(points: THREE.Vector2[], d: number): G {
  const pos: number[] = [];
  points.forEach((a, i) => { const b = points[(i + 1) % points.length]; pos.push(a.x, a.y, 0, a.x, a.y, -d, b.x, b.y, -d, a.x, a.y, 0, b.x, b.y, -d, b.x, b.y, 0); });
  const band = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  band.computeVertexNormals();
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3 + 2]; uv[i * 2 + 1] = pos[i * 3 + 1]; }
  band.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return merge([band, new THREE.ShapeGeometry(new THREE.Shape(points)).translate(0, 0, -d)]);
}
/** Plaster moulding that follows the arch. */
export function archTrim(w: number, y0: number, y1: number, t: number, d: number): G {
  const outer = new THREE.Shape(archPoints(w + t * 2, y0 - t, y1 + t * 1.3));
  outer.holes.push(new THREE.Path(archPoints(w, y0, y1)));
  return new THREE.ExtrudeGeometry(outer, { depth: d, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 });
}

/** Tractor and trailer, 0.95 m of it, cab to the left. The trailer's side is `side`. */
export function truck() {
  const TL = 0.64, TH = 0.168, TW = 0.16, ty = 0.185, tx = 0.155;
  const paint: G[] = [
    soft(0.15, 0.15, 0.15, 0.018, [-0.285, 0.165, 0], 3), soft(0.13, 0.09, 0.145, 0.024, [-0.4, 0.125, 0], 3),
    soft(0.12, 0.07, 0.14, 0.026, [-0.265, 0.258, 0], 3), soft(0.05, 0.04, 0.155, 0.012, [-0.452, 0.078, 0]), soft(0.13, 0.04, 0.152, 0.012, [-0.24, 0.075, 0]),
  ];
  const dark: G[] = [box(TL, 0.014, TW * 0.5, tx, ty - TH / 2 - 0.012, 0), soft(0.006, 0.058, 0.128, 0.003, [-0.362, 0.2, 0]).rotateZ(0), box(0.055, 0.045, 0.153, -0.318, 0.196, 0), box(0.004, 0.05, 0.1, -0.466, 0.124, 0), box(0.25, 0.012, 0.12, -0.16, 0.075, 0), box(0.012, 0.07, 0.02, -0.03, 0.07, 0.05), box(0.012, 0.07, 0.02, -0.03, 0.07, -0.05)];
  const steel: G[] = [box(TL, 0.008, TW + 0.004, tx, ty + TH / 2, 0), box(TL, 0.008, TW + 0.004, tx, ty - TH / 2, 0), box(0.008, TH, TW + 0.004, tx - TL / 2, ty, 0), box(0.008, TH, TW + 0.004, tx + TL / 2, ty, 0), bar([-0.204, 0.1, 0.066], [-0.204, 0.3, 0.066], 0.006), bar([-0.204, 0.1, -0.066], [-0.204, 0.3, -0.066], 0.006), new THREE.CylinderGeometry(0.022, 0.022, 0.09, 16).rotateZ(Math.PI / 2).translate(-0.29, 0.066, 0.066), soft(0.024, 0.024, 0.012, 0.005, [-0.455, 0.112, 0.062]), soft(0.024, 0.024, 0.012, 0.005, [-0.455, 0.112, -0.062])];
  const rubber: G[] = [];
  for (const x of [-0.41, -0.2, -0.125, 0.36, 0.435]) for (const z of [-0.066, 0.066]) {
    rubber.push(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 24).rotateX(Math.PI / 2).translate(x, 0.034, z));
    steel.push(new THREE.CylinderGeometry(0.018, 0.02, 0.028, 16).rotateX(Math.PI / 2).translate(x, 0.034, z));
  }
  return { paint: merge(paint), dark: merge(dark), steel: merge(steel), rubber: merge(rubber), body: box(TL - 0.004, TH - 0.004, TW - 0.004, tx, ty, 0), side: new THREE.PlaneGeometry(TL - 0.016, TH - 0.016).translate(tx, ty, TW / 2 + 0.0005), back: new THREE.PlaneGeometry(TL - 0.016, TH - 0.016).rotateY(Math.PI).translate(tx, ty, -TW / 2 - 0.0005) };
}

export function espresso() {
  const black: G[] = [soft(0.27, 0.05, 0.3, 0.012, [0, 0.025, 0]), soft(0.27, 0.3, 0.13, 0.02, [0, 0.19, -0.085], 3), soft(0.27, 0.1, 0.27, 0.022, [0, 0.315, -0.015], 3), new THREE.CylinderGeometry(0.03, 0.036, 0.045, 20).translate(0, 0.25, 0.05), bar([0, 0.225, 0.09], [0, 0.215, 0.2], 0.011, 0.014, 14), new THREE.CylinderGeometry(0.026, 0.026, 0.03, 20).rotateZ(Math.PI / 2).translate(0.15, 0.31, 0)];
  const steel: G[] = [soft(0.274, 0.012, 0.274, 0.005, [0, 0.37, -0.015]), new THREE.CylinderGeometry(0.037, 0.037, 0.022, 24).translate(0, 0.222, 0.05), box(0.22, 0.005, 0.13, 0, 0.0525, 0.07), soft(0.18, 0.05, 0.006, 0.003, [0, 0.325, 0.121]), bar([0.105, 0.27, 0.07], [0.12, 0.13, 0.1], 0.005), new THREE.CylinderGeometry(0.02, 0.02, 0.012, 20).rotateX(Math.PI / 2).translate(0.08, 0.27, 0.12)];
  const cup = merge([turned([[0, 0.004], [0.022, 0.004], [0.034, 0.03], [0.037, 0.052], [0.034, 0.052], [0.03, 0.03], [0, 0.014]], 24).translate(0, 0.055, 0.055), new THREE.TorusGeometry(0.014, 0.004, 8, 16).translate(0.045, 0.083, 0.055)]);
  return { black: merge(black), steel: merge(steel), cup, coffee: disc(0.031, 0.001, [0, 0.098, 0.055]), light: disc(0.006, 0.004, [0, 0, 0]).rotateX(Math.PI / 2).translate(-0.06, 0.325, 0.126) };
}

/** Choynak and two piyola on a round tray. The pot is on its own, so that it can pour. */
export function teaSet() {
  const pot = merge([
    turned([[0, 0], [0.045, 0], [0.05, 0.006], [0.078, 0.04], [0.088, 0.075], [0.078, 0.112], [0.05, 0.132], [0.042, 0.14]], 40),
    turned([[0.046, 0.138], [0.043, 0.148], [0.02, 0.16], [0.008, 0.166], [0.013, 0.178], [0, 0.186]], 28),
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.07, 0.05, 0], [0.115, 0.07, 0], [0.132, 0.115, 0], [0.158, 0.14, 0]].map((p) => new THREE.Vector3(...(p as P)))), 16, 0.0125, 12),
    new THREE.TorusGeometry(0.042, 0.0075, 10, 24, Math.PI * 1.15).rotateZ(Math.PI * 0.43).translate(-0.082, 0.08, 0),
  ]);
  const bowl = () => turned([[0, 0.004], [0.022, 0.004], [0.024, 0], [0.026, 0.006], [0.046, 0.026], [0.056, 0.052], [0.053, 0.052], [0.043, 0.028], [0, 0.012]], 32);
  return { pot, bowls: merge([bowl().translate(0.16, 0.014, 0.09), bowl().translate(0.03, 0.014, 0.16)]), tea: merge([disc(0.047, 0.001, [0.16, 0.052, 0.09]), disc(0.047, 0.001, [0.03, 0.052, 0.16])]), tray: turned([[0, 0.012], [0.2, 0.012], [0.215, 0.026], [0.222, 0.026], [0.21, 0], [0, 0]], 48).translate(0.03, 0, 0.04) };
}

/** Lagan, the big round dish, standing on its edge. */
export const dish = (r: number) => turned([[0, 0.012], [r * 0.6, 0.014], [r * 0.95, 0.04], [r, 0.046], [r * 0.97, 0.034], [r * 0.6, 0], [0, 0]], 48).rotateX(Math.PI / 2 - 0.22);

/** Rubber plant: pot, stems, thick leaves. */
export function plant(h: number, leaves: number, seed: number) {
  const r = rng(seed);
  const stems: G[] = [], list: THREE.Matrix4[] = [];
  const leaf = new THREE.PlaneGeometry(0.15, 0.27, 4, 6).translate(0, 0.135, 0);
  const p = leaf.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.27, k = Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.06)) ** 0.75; const x = p.getX(i) * k; p.setXYZ(i, x, p.getY(i), Math.abs(x) * 0.45 - 0.09 * v * v); }
  leaf.computeVertexNormals();
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * 6.28 + r(), H = h * (0.72 + 0.28 * r()), lean = 0.06 + 0.1 * r();
    const curve = new THREE.CatmullRomCurve3([0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(Math.cos(a) * (0.03 + lean * t * t * 1.6), 0.28 + (H - 0.28) * t, Math.sin(a) * (0.03 + lean * t * t * 1.6))));
    stems.push(new THREE.TubeGeometry(curve, 10, 0.009, 7));
    const n = Math.round(leaves / 3);
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (0.88 * i) / (n - 1), at = curve.getPoint(t), b = i * 2.4 + a, out = 1.75 - 1.15 * t * t;
      list.push(new THREE.Matrix4().compose(at, q.setFromEuler(e.set(out, b, (r() - 0.5) * 0.4, "YXZ")).clone(), new THREE.Vector3().setScalar((0.85 + 0.5 * r()) * (1.1 - 0.35 * t))));
    }
  }
  return { pot: turned([[0, 0], [0.13, 0], [0.145, 0.02], [0.175, 0.26], [0.18, 0.3], [0.165, 0.3], [0.155, 0.26], [0, 0.25]], 36), soil: disc(0.156, 0.004, [0, 0.265, 0]), stems: merge(stems), leaf, list };
}

/** Linen hanging in folds from y = h down to 0. */
export function curtain(w: number, h: number, seed: number): G {
  const g = new THREE.PlaneGeometry(w, h, 64, 6).translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = 1 - p.getY(i) / h; p.setXYZ(i, x * (0.94 + 0.08 * v), p.getY(i), Math.sin(x * 46 + seed + v * 0.8) * (0.022 + 0.02 * v) + Math.sin(x * 17 + seed * 2) * 0.018); }
  g.computeVertexNormals();
  return g;
}
