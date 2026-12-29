import * as THREE from "three";
import { fbm, noise2, rng, smooth, type Building } from "./util";
import { TILE } from "./voxelTiles";

/*
 * The voxel valley: a height map with a path down the middle, a stream with a
 * plank bridge, two kinds of trees and a clearing for the three project
 * blocks. Meshed once into two buffers (solid and leaves) with baked corner AO.
 */
const W = 96, H = 46, D = 176;
const OX = -W / 2, OZ = -D + 14;
export const WATER = 6.62;

export const pathX = (z: number) => Math.sin(z * 0.043) * 5 * smooth(0, -18, z) * smooth(-128, -104, z);
/** Where the three blocks stand and where the portal waits. */
export const GLADE_Z = -62;
/** Where nothing may grow: round the three boards of the glade, and between them and whoever comes along the path. */
export const boardsInView = (x: number, y: number, z: number) => {
  const before = z - GLADE_Z;
  return y > 9 && y < 17 && before > -5 && before < 26 && Math.abs(x - pathX(GLADE_Z) - 0.5) < 10.8 - Math.max(0, before - 2) * 0.3;
};
export const PORTAL_Z = -124;
const STREAM_Z = -27;

type Block = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
// air grass dirt stone path sand planks log leaves blossom dark cobble moss lantern gravel
const FACES: Record<number, [number, number, number]> = {
  1: [TILE.grassTop, TILE.grassSide, TILE.dirt], 2: [TILE.dirt, TILE.dirt, TILE.dirt], 3: [TILE.stone, TILE.stone, TILE.stone],
  4: [TILE.path, TILE.dirt, TILE.dirt], 5: [TILE.sand, TILE.sand, TILE.sand], 6: [TILE.planks, TILE.planks, TILE.planks],
  7: [TILE.logTop, TILE.log, TILE.logTop], 8: [TILE.leaves, TILE.leaves, TILE.leaves], 9: [TILE.blossom, TILE.blossom, TILE.blossom],
  10: [TILE.logTop, TILE.barkDark, TILE.logTop], 11: [TILE.cobble, TILE.cobble, TILE.cobble], 12: [TILE.mossStone, TILE.mossStone, TILE.mossStone],
  13: [TILE.lantern, TILE.lantern, TILE.lantern], 14: [TILE.gravel, TILE.gravel, TILE.gravel],
};

export interface Terrain {
  solid: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
  /** Six numbers per exposed leaf face: centre x y z, normal x y, block kind (9 = blossom). */
  leafFaces: Float32Array;
  ground(x: number, z: number): number;
  lanterns: THREE.Vector3[];
  /** Sunlight reaching a point, 0..1, found by walking through the blocks toward the sun. */
  sunlit(p: THREE.Vector3, sun: THREE.Vector3): number;
  /** Grassy spots near the path for tufts and flowers. */
  spots: THREE.Vector3[];
}

/** A growing typed array: vertex data goes straight in, without millions of boxed numbers. */
class Floats {
  private a = new Float32Array(1 << 17);
  n = 0;
  add(x: number, y?: number, z?: number) {
    if (this.n + 3 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x;
    if (y !== undefined) this.a[this.n++] = y;
    if (z !== undefined) this.a[this.n++] = z;
  }
  array() { return this.a.subarray(0, this.n); }
  attribute(size: number) { return new THREE.BufferAttribute(this.a.slice(0, this.n), size); }
}

/** `spread`: distance from the middle block to the outer ones. */
export function* buildTerrain(detail: number, spread: number): Building<Terrain> {
  const vox = new Uint8Array(W * H * D);
  const at = (x: number, y: number, z: number) => (x < 0 || z < 0 || x >= W || z >= D || y >= H ? 0 : y < 0 ? 3 : vox[(y * D + z) * W + x]);
  const set = (wx: number, y: number, wz: number, b: Block, force = true) => {
    const x = Math.floor(wx - OX), z = Math.floor(wz - OZ);
    if (x < 0 || z < 0 || x >= W || z >= D || y < 0 || y >= H) return;
    const i = (y * D + z) * W + x;
    if (force || !vox[i]) vox[i] = b;
  };
  const heights = new Int16Array(W * D);
  const r = rng(77);
  const ground = (wx: number, wz: number) => {
    const dx = Math.abs(wx - pathX(wz));
    const glade = 1 - smooth(8, 17, Math.hypot((wx - pathX(GLADE_Z)) * 0.9, wz - GLADE_Z));
    const hills = smooth(5, 34, dx) * (5 + fbm(wx * 0.045 + 4, wz * 0.045, 4) * 25);
    const roll = (fbm(wx * 0.07, wz * 0.07, 3) - 0.42) * 5 * smooth(2, 8, dx);
    let h = 8 + (hills + roll) * (1 - glade);
    // The far wall of mountains frames the portal.
    h += smooth(-126, -150, wz) * (6 + fbm(wx * 0.06, wz * 0.06) * 24);
    const bed = 1 - smooth(1.6, 5.2, Math.abs(wz - STREAM_Z - Math.sin(wx * 0.13) * 3.2));
    h = h * (1 - bed) + 4 * bed;
    return Math.max(3, Math.min(H - 10, Math.floor(h)));
  };
  for (let z = 0; z < D; z++) {
    if (z % 12 === 0) yield;
    for (let x = 0; x < W; x++) {
      const wx = x + OX, wz = z + OZ;
      const h = ground(wx, wz);
      heights[z * W + x] = h;
      const dx = Math.abs(wx + 0.5 - pathX(wz));
      const onPath = dx < 1.6 + noise2(wx * 0.6, wz * 0.6) * 1.1 && h >= 7 && wz > PORTAL_Z + 2;
      const rocky = h > 24 + noise2(wx * 0.2, wz * 0.2) * 6;
      const wet = h <= 7 && Math.abs(wz - STREAM_Z) < 9;
      for (let y = 0; y <= h; y++) {
        let b: Block = y < h - 3 ? 3 : 2;
        if (y === h) b = rocky ? 3 : wet ? (h < 5 ? 14 : 5) : onPath ? 4 : 1;
        else if (rocky) b = 3;
        vox[(y * D + z) * W + x] = b;
      }
    }
  }
  yield;
  const top = (wx: number, wz: number) => heights[Math.floor(wz - OZ) * W + Math.floor(wx - OX)] ?? 8;

  // Bridge.
  for (let z = STREAM_Z - 7; z <= STREAM_Z + 7; z++) {
    const c = Math.round(pathX(z));
    for (let x = -2; x <= 2; x++) {
      set(c + x, 8, z, 6);
      set(c + x, 9, z, 0);
      if (Math.abs(x) === 2 && (z - STREAM_Z) % 3 === 0) for (let y = 3; y < 10; y++) set(c + x, y, z, 7);
      // Posts only: a closed rail would hide the water from someone crossing.
      if (Math.abs(x) === 2 && (z - STREAM_Z) % 3 === 0) set(c + x, 10, z, 6);
    }
  }

  const tree = (x: number, z: number, blossom: boolean, big: number) => {
    const y0 = top(x, z);
    if (at(Math.floor(x - OX), y0, Math.floor(z - OZ)) !== 1) return;
    const hgt = 4 + Math.floor(r() * 3) + big;
    const wood: Block = blossom ? 10 : 7;
    const leaf: Block = blossom ? 9 : 8;
    let cx = x;
    const cz = z;
    const lx = r() < 0.5 ? -1 : 1;
    for (let i = 1; i <= hgt; i++) {
      if (blossom && i > hgt * 0.5 && r() < 0.55) cx += lx;
      set(cx, y0 + i, cz, wood);
      if (big > 1) { set(cx + 1, y0 + i, cz, wood); set(cx, y0 + i, cz + 1, wood); set(cx + 1, y0 + i, cz + 1, wood); }
    }
    const blobs = blossom ? 3 + big : 1 + big;
    for (let b = 0; b < blobs; b++) {
      const bx = cx + (b ? Math.round((r() - 0.5) * (5 + big)) : 0);
      const bz = cz + (b ? Math.round((r() - 0.5) * (5 + big)) : 0);
      const by = y0 + hgt + (b ? Math.round((r() - 0.6) * 3) : 1);
      const rad = 2.3 + r() * 0.9 + big * 0.35;
      const f = blossom ? 0.62 : 0.85;
      for (let dy = -3; dy <= 3; dy++)
        for (let dz = -4; dz <= 4; dz++)
          for (let dx = -4; dx <= 4; dx++)
            if (dx * dx + (dy * dy) / (f * f) + dz * dz < rad * rad - r() * 1.6) { if (!boardsInView(bx + dx, by + dy, bz + dz)) set(bx + dx, by + dy, bz + dz, leaf, false); }
      if (blossom) for (let k = 0; k < 7; k++) {
        const vx = bx + Math.round((r() - 0.5) * 5), vz = bz + Math.round((r() - 0.5) * 5);
        for (let d = 0; d < 1 + r() * 2; d++) if (at(vx - OX, by - 1 - d, vz - OZ) === 0 && !boardsInView(vx, by - 1 - d, vz)) set(vx, by - 1 - d, vz, leaf, false);
      }
    }
  };
  // Blossom avenue around the glade, oaks elsewhere.
  for (let i = 0; i < 230; i++) {
    if (i % 40 === 39) yield;
    const z = 6 - r() * 142;
    const side = r() < 0.5 ? -1 : 1;
    const nearGlade = Math.abs(z - GLADE_Z) < 21;
    const off = (nearGlade ? 10.5 : 5.5) + Math.pow(r(), 1.3) * 34;
    const x = Math.round(pathX(z) + side * off);
    if (Math.abs(z - STREAM_Z) < 6 || top(x, z) > 27) continue;
    const pink = noise2(z * 0.05 + 3, side * 4) + (nearGlade ? 0.45 : -0.12) > 0.5;
    tree(x, Math.round(z), pink && off < 25, r() < 0.16 ? 2 : 0);
  }
  // Hand-placed hero trees that frame the first view and the glade.
  for (const [x, z, p, b] of [[-7, -9, 1, 1], [8, -13, 1, 1], [-10, -47, 1, 1], [11, -50, 1, 1], [-13, -66, 1, 2], [14, -70, 1, 1], [-9, -96, 0, 2], [9, -100, 1, 1]] as const)
    tree(Math.round(pathX(z)) + x, z, !!p, b);

  // Lantern posts along the path.
  const lanterns: THREE.Vector3[] = [];
  for (const [z, s] of [[-6, 1], [-17, -1], [-37, 1], [-48, -1], [-80, 1], [-92, -1], [-104, 1], [-114, -1]] as const) {
    const x = Math.round(pathX(z) + s * 3.4);
    const y = top(x, z);
    set(x, y + 1, z, 11); set(x, y + 2, z, 7); set(x, y + 3, z, 7); set(x, y + 4, z, 13);
    lanterns.push(new THREE.Vector3(x + 0.5, y + 4.5, z + 0.5));
  }
  // Three pedestals.
  const gx = Math.round(pathX(GLADE_Z));
  for (const [dx, dz] of [[-spread, 0], [0, -4], [spread, 0]] as const)
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
      set(gx + dx + x, 9, GLADE_Z + dz + z, (x + z) % 2 ? 12 : 11);
      if (!x && !z) set(gx + dx, 10, GLADE_Z + dz, 11);
    }
  // Ruined arch steps up to the portal.
  for (let s = 0; s < 3; s++) for (let x = -5 + s; x <= 5 - s; x++) for (let z = 0; z < 7; z++) {
    const px = Math.round(pathX(PORTAL_Z)) + x, pz = PORTAL_Z + 3 - s - z + 1;
    if (z < 6 - s) set(px, 9 + s, pz, r() < 0.4 ? 12 : 11);
  }

  // ---- meshing ----
  const N: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const make = () => ({ p: new Floats(), n: new Floats(), u: new Floats(), c: new Floats(), l: new Floats(), g: new Floats(), i: [] as number[] });
  const solid = make(), leafy = make();
  const opaque = (b: number) => b !== 0;
  /** Every exposed leaf face, seen or not: centre, then normal x and y with the block kind. */
  const tufts = new Floats();
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++) {
      if (z % 44 === 0) yield;
      for (let x = 0; x < W; x++) {
        const c = (y * D + z) * W + x;
        const b = vox[c];
        if (!b) continue;
        const isLeaf = b === 8 || b === 9;
        // Most cells are buried on all sides; leave them before any real work.
        if (!isLeaf && x > 0 && x < W - 1 && y > 0 && y < H - 1 && z > 0 && z < D - 1) {
          const buried = (n: number) => n !== 0 && n !== 8 && n !== 9;
          if (buried(vox[c + 1]) && buried(vox[c - 1]) && buried(vox[c + W]) && buried(vox[c - W]) && buried(vox[c + W * D]) && buried(vox[c - W * D])) continue;
        }
        const leafTint = isLeaf ? 0.9 + noise2(x * 0.3, z * 0.3 + y) * 0.25 : 1;
        const out = isLeaf ? leafy : solid;
        for (let f = 0; f < 6; f++) {
          const [nx, ny, nz] = N[f];
          const nb = at(x + nx, y + ny, z + nz);
          if (isLeaf ? nb === b || (nb && nb !== 8 && nb !== 9) : nb && nb !== 8 && nb !== 9) continue;
          if (ny === -1 && y === 0) continue;
          const wz = z + OZ + 0.5;
          if (isLeaf) {
            tufts.add(x + OX + 0.5 + nx / 2, y + 0.5 + ny / 2, wz + nz / 2);
            tufts.add(nx, ny, b);
          }
          // The visitor always looks toward -z from eye height, so these faces
          // can never be seen. They also face the sun, and the shadow map is
          // drawn from the faces turned away from it, so no shadow is lost.
          if (nz < 0 || (ny > 0 && y > 15) || (nx < 0 && x + OX < -9)) continue;
          const face = FACES[b];
          const layer = ny > 0 ? face[0] : ny < 0 ? face[2] : face[1];
          const base = out.p.n / 3;
          const ao: number[] = [];
          const tint = isLeaf ? leafTint : layer === TILE.grassTop ? 0.86 + noise2(x * 0.09, z * 0.09) * 0.3 : 1;
          for (let k = 0; k < 4; k++) {
            // Corner in the face plane: (s,t) in {-1,1}.
            const s = k === 1 || k === 2 ? 1 : -1;
            const t = k >= 2 ? 1 : -1;
            let vx = 0, vy = 0, vz = 0;
            if (nx) { vy = t; vz = -s * nx; } else if (ny) { vx = s; vz = -t * ny; } else { vx = s * nz; vy = t; }
            out.p.add(x + OX + 0.5 + (nx + vx) / 2, y + 0.5 + (ny + vy) / 2, wz + (nz + vz) / 2);
            out.n.add(nx, ny, nz);
            out.u.add((s + 1) / 2, (t + 1) / 2);
            const bx = x + nx, by = y + ny, bz = z + nz;
            const s1 = opaque(nx ? at(bx, by + vy, bz) : at(bx + vx, by, bz)) ? 1 : 0;
            const s2 = opaque(nx || ny ? at(bx, by, bz + vz) : at(bx, by + vy, bz)) ? 1 : 0;
            const cn = opaque(at(bx + vx, by + vy, bz + vz)) ? 1 : 0;
            const a = [1, 0.8, 0.62, 0.46][s1 && s2 ? 3 : s1 + s2 + cn];
            ao.push(a);
            out.c.add(a * tint, a * tint, a * (isLeaf ? 1 : tint));
            out.l.add(layer);
            out.g.add(b === 13 ? 5.5 : b === 9 ? 0.05 : 0);
          }
          if (ao[0] + ao[2] > ao[1] + ao[3]) out.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
          else out.i.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
        }
      }
    }
  yield;
  const geo = (o: ReturnType<typeof make>) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", o.p.attribute(3));
    g.setAttribute("normal", o.n.attribute(3));
    g.setAttribute("uv", o.u.attribute(2));
    g.setAttribute("color", o.c.attribute(3));
    g.setAttribute("layer", o.l.attribute(1));
    g.setAttribute("glow", o.g.attribute(1));
    g.setIndex(o.i);
    return g;
  };

  const spots: THREE.Vector3[] = [];
  for (let i = 0; i < 9000 * detail; i++) {
    const z = 8 - r() * 134;
    const x = pathX(z) + (r() < 0.5 ? -1 : 1) * (2.4 + Math.pow(r(), 1.7) * 26);
    const y = top(x, z);
    const xi = Math.floor(x - OX), zi = Math.floor(z - OZ);
    if (at(xi, y, zi) === 1 && !at(xi, y + 1, zi)) spots.push(new THREE.Vector3(Math.floor(x) + 0.2 + r() * 0.6, y + 1, Math.floor(z) + 0.2 + r() * 0.6));
  }
  const sunlit = (p: THREE.Vector3, sun: THREE.Vector3) => {
    let open = 1;
    for (let d = 0.9; d < 26; d += 0.8) {
      const y = p.y + sun.y * d;
      if (y >= H) break;
      const b = at(Math.floor(p.x + sun.x * d - OX), Math.floor(y), Math.floor(p.z + sun.z * d - OZ));
      // Leaves let some light through.
      if (b) open -= b === 8 || b === 9 ? 0.34 : 1;
      if (open <= 0) return 0;
    }
    return open;
  };

  yield;
  const ground3 = geo(solid);
  yield;
  return { sunlit, leafFaces: tufts.array(), solid: ground3, leaves: geo(leafy), ground: (x, z) => top(x, z) + 1, lanterns, spots };
}
