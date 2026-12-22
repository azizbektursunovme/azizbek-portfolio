import * as THREE from "three";
import { rng } from "./util";

/*
 * 16×16 block tiles, painted pixel by pixel here (no borrowed game textures).
 * They go into one WebGL2 texture array: layer = block face.
 */
export const TILE = {
  grassTop: 0, grassSide: 1, dirt: 2, stone: 3, cobble: 4, path: 5, sand: 6, planks: 7,
  log: 8, logTop: 9, leaves: 10, blossom: 11, barkDark: 12, brick: 13, lantern: 14, gate: 15,
  gravel: 16, mossStone: 17, oreA: 18, oreB: 19, oreC: 20, snow: 21,
} as const;
const COUNT = 22;
const S = 16;

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

export function tileArray(ores: [string, string, string]) {
  const data = new Uint8Array(S * S * 4 * COUNT);
  const put = (l: number, x: number, y: number, c: RGB, k = 1, a = 255) => {
    const i = (l * S * S + (S - 1 - y) * S + x) * 4;
    for (let j = 0; j < 3; j++) data[i + j] = Math.max(0, Math.min(255, c[j] * k));
    data[i + 3] = a;
  };
  const speckle = (l: number, cols: string[], seed: number, blob = 0.35) => {
    const r = rng(seed);
    const pal = cols.map(hex);
    const cell = Array.from({ length: 64 }, () => r());
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const big = cell[(y >> 1) * 8 + (x >> 1)];
        const v = big * blob + r() * (1 - blob);
        put(l, x, y, pal[Math.min(pal.length - 1, Math.floor(v * pal.length))], 0.96 + r() * 0.08);
      }
  };
  speckle(TILE.grassTop, ["#2f7f73", "#3b9382", "#58a886", "#8fbf7c"], 1);
  speckle(TILE.dirt, ["#9a5138", "#a85d3f", "#b56a48", "#c07a55"], 2, 0.7);
  speckle(TILE.stone, ["#75777a", "#808285", "#8a8c8f", "#8f9194"], 3, 0.6);
  speckle(TILE.path, ["#b08f58", "#bd9b62", "#c6a56c", "#a58550"], 4);
  speckle(TILE.sand, ["#dccb94", "#e4d5a0", "#ebddac"], 5);
  speckle(TILE.gravel, ["#6f6b68", "#86817c", "#9a958f", "#5d5956"], 6, 0.1);
  speckle(TILE.snow, ["#e8eff5", "#f2f7fa", "#ffffff"], 7);
  // Turf side: a clean woven hem over banded clay, like layers of a rug.
  {
    const r = rng(8);
    const bands = ["#e0b27a", "#b56a48", "#b56a48", "#9a5138", "#c98a5c", "#a85d3f", "#a85d3f", "#8a4632"].map(hex);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const zig = Math.abs(((x + 2) % 8) - 4) >> 1;
        if (y < 3) put(TILE.grassSide, x, y, hex(y === 2 ? "#f0cf8e" : "#3b9382"), 0.94 + r() * 0.1);
        else put(TILE.grassSide, x, y, bands[Math.min(7, Math.floor((y - 3 + zig) / 2))], 0.93 + r() * 0.12);
      }
  }
  // Rounded stones with dark joints.
  const cobble = (l: number, seed: number, moss: number) => {
    const r = rng(seed);
    const pts = Array.from({ length: 11 }, () => [r() * S, r() * S, 0.82 + r() * 0.34] as const);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let d1 = 99, d2 = 99, k = 1;
        for (const [px, py, t] of pts)
          for (const ox of [-S, 0, S])
            for (const oy of [-S, 0, S]) {
              const d = Math.hypot(x + 0.5 - px - ox, y + 0.5 - py - oy);
              if (d < d1) [d2, d1, k] = [d1, d, t];
              else if (d < d2) d2 = d;
            }
        const joint = d2 - d1 < 1;
        const green = r() < moss * (joint ? 1 : 0.55);
        put(l, x, y, green ? hex("#5f7f3a") : hex("#85868a"), (joint ? 0.55 : k) * (0.94 + r() * 0.1));
      }
  };
  cobble(TILE.cobble, 9, 0);
  cobble(TILE.mossStone, 10, 0.75);
  {
    const r = rng(11);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const board = y >> 2;
        const joint = y % 4 === 3 || x === ((board * 7 + 3) % 16);
        put(TILE.planks, x, y, hex("#b48a53"), (joint ? 0.62 : 0.92 + (board % 2) * 0.07) * (0.94 + r() * 0.1));
        const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        put(TILE.logTop, x, y, hex(ring > 6.6 ? "#5b4227" : "#b98f59"), (Math.floor(ring) % 2 ? 0.86 : 1) * (0.95 + r() * 0.08));
        put(TILE.brick, x, y, hex(y % 4 === 3 || (x + (y >> 2) * 4) % 8 === 7 ? "#b8aa98" : "#a4563c"), 0.92 + r() * 0.14);
      }
    for (let x = 0; x < S; x++) {
      const col = 0.72 + r() * 0.42;
      const col2 = 0.7 + r() * 0.5;
      for (let y = 0; y < S; y++) {
        put(TILE.log, x, y, hex("#6d5030"), col * (0.92 + r() * 0.14));
        put(TILE.barkDark, x, y, hex("#4a3338"), col2 * (0.92 + r() * 0.14));
      }
    }
  }
  const leaf = (l: number, cols: string[], seed: number, holes: number) => {
    const r = rng(seed);
    const pal = cols.map(hex);
    const tufts = Array.from({ length: 11 }, (_, i) => [r() * 16, r() * 16, 2.4 + r() * 1.6, 0.88 + i * 0.018] as const);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        // Overlapping round tufts, lit from the top left.
        const v = r();
        const k = tufts.reduce((m, [tx, ty, tr, tk]) => {
          const dx = ((x - tx + 24) % 16) - 8, dy = ((y - ty + 24) % 16) - 8;
          return dx * dx + dy * dy < tr * tr ? tk * (1 - (dx + dy) * 0.022) : m;
        }, 0.8);
        put(l, x, y, pal[Math.min(pal.length - 1, Math.floor(k * 2 + v * 1.4) % pal.length)], 0.55 + k * 0.45, k === 0.8 && v < holes * 2.4 ? 0 : 255);
      }
  };
  leaf(TILE.leaves, ["#c9762c", "#dc8f35", "#e9ab4a", "#b45f28"], 12, 0.2);
  leaf(TILE.blossom, ["#f3a9c4", "#f7bfd3", "#ea8fb2", "#fbd6e3"], 13, 0.18);
  {
    const r = rng(14);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const e = x === 0 || y === 0 || x === 15 || y === 15 || (x > 6 && x < 9 && (y < 3 || y > 12));
        put(TILE.lantern, x, y, hex(e ? "#4a3520" : "#ffd27a"), e ? 0.9 + r() * 0.2 : 0.92 + r() * 0.12);
        const ax = Math.abs(x - 7.5), ay = Math.abs(y - 7.5);
        const star = Math.abs(Math.max(ax, ay) - 4.5) < 0.6 || Math.abs((ax + ay) * 0.74 - 4.6) < 0.5;
        put(TILE.gate, x, y, hex(star ? "#35d0c0" : ax > 7 || ay > 7 ? "#8d8272" : "#d9cdb8"), star ? 1 : 0.93 + r() * 0.1);
      }
  }
  // Project ore: dark stone, crystals in the brand colour.
  ores.forEach((c, i) => {
    const l = TILE.oreA + i;
    speckle(l, ["#3a3c42", "#44474e", "#4d5058", "#575a63"], 20 + i, 0.6);
    // An eight-point star cut into the stone, with light in the grooves.
    const r = rng(30 + i);
    const col = hex(c);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const ax = Math.abs(x - 7.5), ay = Math.abs(y - 7.5);
        const sq = Math.max(ax, ay), di = (ax + ay) * 0.7071;
        const outer = Math.max(Math.min(sq, di) - 4.6, -9);
        const line = Math.abs(sq - 4.5) < 0.55 && di < 6.6 ? 1 : Math.abs(di - 4.6) < 0.42 && sq < 6.6 ? 1 : 0;
        const core = sq < 1.1 || (di < 1.8 && i !== 1);
        const corner = ax > 6 && ay > 6;
        if (line || core || corner) put(l, x, y, col, (core ? 1.3 : corner ? 0.75 : 1) * (0.9 + r() * 0.2));
        else if (outer < 0) put(l, x, y, hex("#23252b"), 0.9 + r() * 0.2);
      }
  });

  const tex = new THREE.DataArrayTexture(data, S, S, COUNT);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Lit material that reads its colour from the tile array; `glow` makes a face emit. */
export function tileMaterial(tiles: THREE.DataArrayTexture, opts: { cutout?: boolean; time?: { value: number } } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, vertexColors: true });
  if (opts.cutout) {
    m.alphaTest = 0.42;
    m.side = THREE.DoubleSide;
  }
  const time = opts.time ?? { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTiles = { value: tiles };
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float layer; attribute float glow; varying float vLayer; varying float vGlow; varying vec2 vT; uniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLayer=layer; vGlow=glow; vT=uv;
        ${opts.cutout ? "transformed.xz+=.035*sin(uTime*1.3+position.yx*1.7+position.zz*.9);" : ""}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uTiles; varying float vLayer; varying float vGlow; varying vec2 vT;")
      .replace("#include <map_fragment>", "vec4 tile=texture(uTiles,vec3(vT,floor(vLayer+.5))); diffuseColor*=tile;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=tile.rgb*vGlow*smoothstep(.25,.75,max(tile.r,max(tile.g,tile.b)));");
  };
  m.customProgramCacheKey = () => `tile${opts.cutout ? 1 : 0}`;
  return m;
}

/** A single textured cube with the attributes tileMaterial needs. */
export function tileCube(size: number, layer: number, glow = 0) {
  const g = new THREE.BoxGeometry(size, size, size);
  const n = g.attributes.position.count;
  g.setAttribute("layer", new THREE.BufferAttribute(new Float32Array(n).fill(layer), 1));
  g.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
}
