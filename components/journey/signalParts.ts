import * as THREE from "three";
import { merge } from "./cityParts";
import { canvas, chunked, handOver, rng, type Building } from "./util";

/* Pieces of the world inside the television: keycaps, cabinets, printed tape. */

/** Traces a rounded rectangle centred on the origin, as an outline or as a hole. */
const trace = <T extends THREE.Path>(s: T, w: number, h: number, r: number): T => {
  const x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};

/** A dished keycap, `w` units wide, top at y = 0. uv covers the top face only (0..1), the skirt gets uv.x = -1. */
/** `plain`: the outline and the dish only, for keys a few pixels tall. */
export function keycap(w: number, unit: number, seg: number, plain = false) {
  const W = w * unit - 0.07, D = unit - 0.07;
  // rings: [inset, y, corner]
  const all: [number, number, number][] = [[0, -0.62, 0.1], [0.02, -0.4, 0.12], [0.1, -0.08, 0.2], [0.125, -0.025, 0.21], [0.155, -0.004, 0.21], [0.2, -0.004, 0.2], [0.34, -0.034, 0.16]];
  // The first three carry no legend; the rest do.
  const rings = plain ? [all[0], all[2], all[4], all[6]] : all, blank = plain ? 2 : 3;
  const ring = ([i, y, c]: [number, number, number]) => {
    const p: [number, number, number][] = [];
    const hw = W / 2 - i, hd = D / 2 - i;
    for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const)
      for (let k = 0; k <= seg; k++) { const a = (a0 + k / seg) * (Math.PI / 2); p.push([sx * (hw - c) + Math.cos(a) * c, y, sz * (hd - c) + Math.sin(a) * c]); }
    return p;
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = (seg + 1) * 4;
  rings.forEach((r, ri) => ring(r).forEach(([x, y, z]) => { pos.push(x, y, z); if (ri < blank) uv.push(-1, -1); else uv.push(x / D + 0.5, 0.5 - z / D); }));
  for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < N; k++) { const a = r * N + k, b = r * N + ((k + 1) % N), c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
  const mid = pos.length / 3;
  pos.push(0, -0.04, 0);
  uv.push(0.5, 0.5);
  for (let k = 0; k < N; k++) idx.push((rings.length - 1) * N + k, mid, (rings.length - 1) * N + ((k + 1) % N));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 4×4 sheet of legends, drawn here: stars, arrows, tools of the trade. White on transparent. */
export function legends() {
  const C = 256;
  const { c, g } = canvas(C * 4, C * 4);
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineJoin = g.lineCap = "round";
  const draw: (() => void)[] = [
    () => { g.lineWidth = 11; for (const a of [0, Math.PI / 4]) { g.save(); g.rotate(a); g.strokeRect(-46, -46, 92, 92); g.restore(); } g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); },
    () => { g.lineWidth = 15; g.beginPath(); g.moveTo(-22, -48); g.lineTo(-66, 0); g.lineTo(-22, 48); g.moveTo(22, -48); g.lineTo(66, 0); g.lineTo(22, 48); g.stroke(); },
    () => { g.lineWidth = 14; for (const x of [-46, 0, 46]) { g.beginPath(); g.moveTo(x - 18, -34); g.lineTo(x + 16, 0); g.lineTo(x - 18, 34); g.stroke(); } },
    () => { g.beginPath(); g.moveTo(-34, -58); g.lineTo(44, 14); g.lineTo(6, 18); g.lineTo(24, 58); g.lineTo(4, 66); g.lineTo(-13, 26); g.lineTo(-34, 48); g.fill(); },
    () => { g.lineWidth = 12; g.beginPath(); g.ellipse(0, 0, 68, 40, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill(); },
    () => { g.lineWidth = 12; g.beginPath(); g.moveTo(-58, 58); g.bezierCurveTo(-58, -40, 58, 40, 58, -58); g.stroke(); for (const [x, y] of [[-58, 58], [58, -58]]) g.fillRect(x - 14, y - 14, 28, 28); },
    () => { g.font = "800 96px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("AT", 0, 6); },
    () => { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2 === 0) g.fillRect(-60 + i * 24, -60 + j * 24, 22, 22); },
    () => { g.beginPath(); g.moveTo(-34, -52); g.lineTo(56, 0); g.lineTo(-34, 52); g.fill(); },
    () => { g.lineWidth = 12; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 24 - 18, 46); g.lineTo(i * 24 + 18, -46); g.stroke(); } },
    () => { g.lineWidth = 13; g.beginPath(); for (let i = 0; i <= 8; i++) { const x = -64 + i * 16; if (i) g.lineTo(x, i % 2 ? -26 : 26); else g.moveTo(x, 26); } g.stroke(); },
    () => { g.lineWidth = 13; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.moveTo(-52, 0); g.lineTo(52, 0); g.stroke(); g.beginPath(); g.ellipse(0, 0, 22, 52, 0, 0, 7); g.stroke(); },
    () => { g.font = "700 74px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("esc", 0, 0); },
    () => { g.lineWidth = 15; g.beginPath(); g.moveTo(0, -54); g.lineTo(0, 54); g.moveTo(-54, 0); g.lineTo(54, 0); g.stroke(); },
    () => { g.lineWidth = 12; g.beginPath(); g.moveTo(0, 54); g.bezierCurveTo(-90, -4, -48, -66, 0, -24); g.bezierCurveTo(48, -66, 90, -4, 0, 54); g.stroke(); },
    () => {},
  ];
  draw.forEach((f, i) => { g.save(); g.translate((i % 4) * C + C / 2, Math.floor(i / 4) * C + C / 2); f(); g.restore(); });
  const t = handOver(new THREE.CanvasTexture(c));
  t.anisotropy = 8;
  return t;
}

/** Keyboard floor: instanced caps in three widths that dip under the walker and ripple on their own. */
export function* keyboard(rows: number, cols: number, unit: number, z0: number, seg: number, uniforms: { uFoot: { value: THREE.Vector3 }; uTime: { value: number }; uPulse: { value: THREE.Vector4 }; uPress: { value: THREE.Vector3[] } }): Building<THREE.Group & { userData: { sheet: THREE.Texture; at(x: number, z: number): { x: number; z: number } | null } }> {
  const r = rng(12);
  const pal = ["#e5583a", "#1f9c96", "#f0b63c", "#efe6d2", "#3b3346", "#2b2633", "#4d4459", "#2b2633", "#3b3346", "#c94f86"];
  const sheet = legends();
  yield;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.02 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uSheet: { value: sheet } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float legend; varying vec2 vK; varying float vL; uniform vec3 uFoot; uniform float uTime; uniform vec4 uPulse; uniform vec3 uPress[${uniforms.uPress.value.length}];`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec2 c=instanceMatrix[3].xz; vK=uv; vL=legend; float d=distance(c,uFoot.xz);
          float dip=.3*exp(-d*d*.42); float w=.5+.5*sin(uTime*1.1-length(c-vec2(3.,-30.))*.55); dip+=.11*w*w*smoothstep(3.,9.,d);
          float pr=distance(c,uPulse.xy); float pd=(pr-uPulse.z)*.75, ring=uPulse.w*exp(-pd*pd); dip+=.42*ring; for(int i=0;i<${uniforms.uPress.value.length};i++) dip+=.36*uPress[i].z*step(distance(c,uPress[i].xy),.05); transformed.y-=dip; }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vK; varying float vL; uniform sampler2D uSheet;")
      .replace("#include <map_fragment>", `
        { vec2 k=(vK-.5)*1.2+.5; if(k.x>.0&&k.x<1.&&k.y>.0&&k.y<1.&&vK.x>-.5){ vec2 cell=vec2(mod(vL,4.),floor(vL/4.)); float a=texture2D(uSheet,vec2((cell.x+k.x)*.25,1.-(cell.y+1.-k.y)*.25)).a;
          float lum=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=mix(diffuseColor.rgb,lum>.16?vec3(.03,.024,.035):vec3(.86,.78,.63),a*.94); } }`);
  };
  const lists: { m: THREE.Matrix4[]; c: THREE.Color[]; l: number[] }[] = [0, 1, 2].map(() => ({ m: [], c: [], l: [] }));
  const widths = [1, 2, 3];
  /** Row by row: left edge and middle of every key, for finding the one under a finger. */
  const plan: [number, number][][] = [];
  for (let j = 0; j < rows; j++) {
    let x = -cols / 2 - r() * 1.5;
    plan.push([]);
    while (x < cols / 2) {
      const k = r() < 0.74 ? 0 : r() < 0.72 ? 1 : 2;
      const w = widths[k];
      plan[j].push([x * unit, (x + w / 2) * unit]);
      lists[k].m.push(new THREE.Matrix4().makeTranslation((x + w / 2) * unit, 0, z0 - j * unit));
      lists[k].c.push(new THREE.Color(pal[Math.floor(r() * pal.length)]).multiplyScalar(0.9 + r() * 0.2));
      lists[k].l.push(r() < 0.3 ? 15 : Math.floor(r() * 15));
      x += w;
    }
  }
  const g = new THREE.Group();
  for (const [i, l] of lists.entries()) {
    yield;
    const geo = keycap(widths[i], unit, seg);
    geo.setAttribute("legend", new THREE.InstancedBufferAttribute(new Float32Array(l.l), 1));
    const m = new THREE.InstancedMesh(geo, mat, l.m.length);
    l.m.forEach((x, k) => { m.setMatrixAt(k, x); m.setColorAt(k, l.c[k]); });
    m.receiveShadow = true;
    m.castShadow = false;
    // Farther off a key is a few pixels tall; a plainer cap does.
    g.add(yield* chunked(m, unit * (seg > 5 ? 8 : 6), { geometry: keycap(widths[i], unit, seg > 5 ? 2 : 1, seg <= 5), from: seg > 5 ? 16 : 13 }));
  }
  const at = (x: number, z: number) => {
    const j = Math.round((z0 - z) / unit), k = plan[j]?.filter(([left]) => left <= x).pop();
    return k ? { x: k[1], z: z0 - j * unit } : null;
  };
  return Object.assign(g, { userData: { sheet, at } });
}

/** Chunky television cabinet around a w×h picture: shell, soft bezel, controls, bulged glass. */
export function cabinet(w: number, h: number) {
  const ch = h * 0.27, W = w * 1.24, H = h * 1.2 + ch, D = w * 0.62;
  const cy = -ch / 2 + 0.02;
  const face = trace(new THREE.Shape(), W, H, w * 0.075);
  const hole = trace(new THREE.Path(), w * 1.04, h * 1.05, h * 0.13);
  // Holes are centred on the picture, not on the cabinet.
  const pts = hole.getPoints(10).map((p) => new THREE.Vector2(p.x, p.y - cy));
  face.holes.push(new THREE.Path(pts));
  const bevel = w * 0.02;
  const front = new THREE.ExtrudeGeometry(face, { depth: D * 0.24, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8 }).translate(0, cy, -D * 0.24 + 0.05);
  const back = new THREE.ExtrudeGeometry(trace(new THREE.Shape(), W * 0.92, H * 0.92, w * 0.08), { depth: D * 0.7, bevelEnabled: true, bevelSize: bevel * 2, bevelThickness: bevel * 2, bevelSegments: 4, curveSegments: 6 }).translate(0, cy, -D * 0.98);
  const rim = trace(new THREE.Shape(), w * 1.09, h * 1.11, h * 0.15);
  rim.holes.push(trace(new THREE.Path(), w * 0.965, h * 0.95, h * 0.14));
  const lip = new THREE.ExtrudeGeometry(rim, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, 0.03);
  const py = -h * 0.6 - ch * 0.42;
  const knob = (x: number, rad: number) => merge([new THREE.CylinderGeometry(rad * 0.92, rad, 0.13 * w * 0.5, 28).rotateX(Math.PI / 2).translate(x, py, 0.1 + 0.02 * w), new THREE.BoxGeometry(rad * 0.16, rad * 1.5, 0.04).translate(x, py, 0.1 + 0.055 * w)]);
  const slots: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) slots.push(new THREE.BoxGeometry(w * 0.018, ch * 0.5, 0.03).translate(-W * 0.4 + i * w * 0.042, py, 0.085));
  const keys: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) keys.push(new THREE.BoxGeometry(w * 0.075, ch * 0.24, 0.07).translate(w * 0.02 + i * w * 0.092, py - ch * 0.06, 0.1));
  const feet = [-1, 1].map((s) => new THREE.CylinderGeometry(w * 0.045, w * 0.035, h * 0.09, 14).translate(s * W * 0.36, cy - H / 2 - h * 0.045, -D * 0.3));
  const glass = new THREE.PlaneGeometry(w, h, 28, 20);
  const p = glass.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2); p.setZ(i, 0.075 * w * (1 - x * x * 0.55) * (1 - y * y * 0.55) - 0.045 * w); }
  glass.computeVertexNormals();
  return { shell: merge([front, back]), lip, trim: merge([...slots, ...feet]), keys: merge(keys), knobA: knob(W * 0.3, w * 0.056), knobB: knob(W * 0.42, w * 0.043), glass, bottom: cy - H / 2 - h * 0.09, top: cy + H / 2, W, D };
}

/** Printed tape: big words, a woven ikat zigzag along both edges. Repeats seamlessly. */
export function tapeTexture(words: string, base: string, ink: string, edge: string, family: string) {
  const H = 192;
  const probe = canvas(8, 8).g;
  const font = `900 112px ${family}, "Arial Black", system-ui, sans-serif`;
  probe.font = font;
  const text = words.toUpperCase();
  const tw = probe.measureText(text).width;
  const W = Math.min(4096, Math.ceil(tw + 190));
  const { c, g } = canvas(W, H);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  g.fillStyle = edge;
  const step = W / Math.round(W / 24);
  for (let x = 0; x < W; x += step) for (const [y, s] of [[0, 1], [H, -1]] as const) {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + step / 2, y + s * 20); g.lineTo(x + step, y); g.fill();
    g.fillRect(x + step / 2 - 2, y + s * 25 - (s < 0 ? 5 : 0), 4, 5);
  }
  g.fillStyle = g.strokeStyle = ink;
  g.font = font;
  g.textBaseline = "middle";
  g.fillText(text, 20, H / 2 + 6, W - 190);
  g.lineWidth = 8;
  for (const a of [0, Math.PI / 4]) { g.save(); g.translate(W - 86, H / 2); g.rotate(a); g.strokeRect(-27, -27, 54, 54); g.restore(); }
  const t = handOver(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 12;
  return { t, ratio: W / H };
}

/** A strip that follows a curve, `width` tall, with u running along its length. */
export function tapeGeometry(points: THREE.Vector3[], width: number, ratio: number, up: THREE.Vector3) {
  const curve = new THREE.CatmullRomCurve3(points);
  const n = 90, len = curve.getLength();
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), d = curve.getTangentAt(t);
    const side = up.clone().addScaledVector(d, -up.dot(d)).normalize();
    // A few soft creases, like tape pulled by hand.
    const crease = 0.05 * Math.sin(t * 31) * Math.sin(t * 7.3);
    const nrm = new THREE.Vector3().crossVectors(d, side);
    for (const s of [-1, 0, 1]) { const q = p.clone().addScaledVector(side, (s * width) / 2).addScaledVector(nrm, s ? crease * s : 0.02); pos.push(q.x, q.y, q.z); uv.push((t * len) / (width * ratio), (s + 1) / 2); }
    if (i < n) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
