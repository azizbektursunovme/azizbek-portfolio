import * as THREE from "three";
import { paint } from "./nature";
import type { RoomPhotos } from "./photo";
import { canvas, handOver, rng } from "./util";

/*
 * Light and surfaces of the workshop. Only the sun is a real light with a
 * shadow. What it does after that (sky from the window, the glow off the sunny
 * patch of floor, the lamp, the dark in the corners) is worked out per pixel
 * from the shape of the room, which costs less than a handful of lamps.
 */
export const ROOM = { x: 3.7, top: 3.15, near: 0.6, far: -6.4 };
/** Where the desk lamp's bulb is, and the ring light. */
export const LAMP = new THREE.Vector3(-0.93, 1.27, -5.72);
export const RING = new THREE.Vector3(-2.35, 1.5, -5.15);

const LIGHT = /* glsl */ `
  uniform float uDay, uLamp, uRing; uniform vec2 uChair;
  vec3 roomLight(vec3 p, vec3 n, out float occ){
    vec3 a=max(p-vec3(-${ROOM.x},0.,${ROOM.far.toFixed(1)}),0.), b=max(vec3(${ROOM.x},${ROOM.top},${ROOM.near})-p,0.);
    vec3 k=(1.-.44*exp(-a*3.)*(1.-abs(n)))*(1.-.44*exp(-b*3.)*(1.-abs(n))); occ=k.x*k.y*k.z;
    vec3 d=vec3(0.,1.95,-6.35)-p; float r2=dot(d,d); vec3 l=d/sqrt(r2);
    vec3 e=mix(vec3(.12,.2,.42),vec3(1.9,1.68,1.42),uDay)*max(dot(n,l)*.78+.22,0.)*max(-l.z*.85+.15,0.)*9./(r2+3.);
    d=vec3(.9,0.,-2.9)-p; r2=dot(d,d); l=d/sqrt(r2);
    e+=vec3(2.3,1.36,.72)*uDay*max(dot(n,l)*.7+.3,0.)*max(-l.y*.7+.3,0.)*7./(r2+2.6);
    d=vec3(${LAMP.toArray().map((v) => v.toFixed(2)).join(",")})-p; r2=dot(d,d); l=d/sqrt(r2);
    e+=vec3(1.7,.92,.42)*uLamp*max(dot(n,l)*.8+.2,0.)*(.35+.65*smoothstep(-.2,.6,l.y))*1.5/(r2+.16);
    e+=vec3(1.5,.82,.42)*uLamp*max(n.y*-.3+.45,0.)*.32;
    d=vec3(${RING.toArray().map((v) => v.toFixed(2)).join(",")})-p; r2=dot(d,d); l=d/sqrt(r2);
    e+=vec3(1.1,1.02,.94)*uRing*max(dot(n,l)*.8+.2,0.)*1.1/(r2+.5);
    d=vec3(0.,1.2,-5.9)-p; r2=dot(d,d); l=d/sqrt(r2);
    e+=vec3(.3,.75,.78)*(1.2-uDay)*max(dot(n,l)*.8+.2,0.)*max(-l.z,0.)*.5/(r2+.25);
    // After dark the niches are lit from inside, and a rail washes the wall with the pictures.
    e+=vec3(2.1,1.25,.6)*uLamp*smoothstep(-3.66,-3.74,p.x)*(.3+.7*smoothstep(1.4,2.5,p.y));
    e+=vec3(1.5,.92,.48)*uLamp*exp(-max(3.7-p.x,0.)*2.4)*smoothstep(.6,2.8,p.y)*exp(-(p.z+4.)*(p.z+4.)/7.29);
    e+=mix(vec3(.2,.19,.26),vec3(1.62,1.38,1.15),uDay)*(.8+.2*n.y);
    return e*occ; }`;

export interface RoomLight { uDay: { value: number }; uLamp: { value: number }; uRing: { value: number }; uChair: { value: THREE.Vector2 } }

type Opts = THREE.MeshStandardMaterialParameters & {
  /** Things standing on this surface: [x, z, half width, half depth]. They darken it around their feet. */
  under?: [number, number, number, number][];
  /** How far that darkness reaches. */
  soft?: number;
  /** Belongs to the empty room, which has photographs. */
  real?: boolean;
  /** Like `under`, for things that are not in those photographs; their shade is. */
  stand?: [number, number, number, number][];
  /** The chair rolls over this one. */
  chair?: boolean;
  /** Light coming through from behind, for cloth and leaves. */
  through?: number;
};

export function roomMaterials(light: RoomLight, photos: RoomPhotos) {
  return (o: Opts = {}) => {
    const { under, soft = 0.3, through = 0, chair = false, real = false, stand, ...rest } = o;
    const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, shadowSide: THREE.DoubleSide, ...rest });
    m.userData.real = real;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, light, real ? photos.uniforms : undefined);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vRoom, vRoomN;${real ? " attribute vec2 sheet; varying vec2 vSheet;" : ""}`)
        .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 rp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nrp=instanceMatrix*rp;\n#endif\nvRoom=(modelMatrix*rp).xyz; vRoomN=mat3(modelMatrix)*objectNormal;" + (real ? " vSheet=sheet*2.-.5;" : ""));
      const feet = (list?: number[][]) => list?.map(([x, z, w, d]) => `{ vec2 q=abs(vRoom.xz-vec2(${x.toFixed(3)},${z.toFixed(3)}))-vec2(${w.toFixed(3)},${d.toFixed(3)}); float g=length(max(q,0.))+min(max(q.x,q.y),0.)*.6; foot*=1.-.62*(1.-smoothstep(${(-soft).toFixed(3)},${soft.toFixed(3)},g)); }`).join("\n") ?? "";
      const rolls = chair ? "foot*=1.-.6*(1.-smoothstep(-.1,.42,length(vRoom.xz-uChair)-.16));" : "";
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vRoom, vRoomN;\n${LIGHT}\n${real ? photos.head : ""}`)
        .replace("#include <clipping_planes_fragment>", (x) => real ? `${x}
          float rs_; { float foot=1.; ${rolls} rs_=foot; }
          vec4 rp_=roomPhoto(); if(rp_.a>.995){ gl_FragColor=vec4(rp_.rgb*rs_,1.); return; }` : x)
        // Where a face is seen edge-on the bump has no slope to go by and the normal comes out as not-a-number.
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif(!(dot(normal,normal)<2.)) normal=nonPerturbedNormal;")
        .replace("#include <opaque_fragment>", (x) => real ? `${x}\ngl_FragColor.rgb=mix(gl_FragColor.rgb*mix(1.,${through ? ".45" : ".8"},uRpOn),rp_.rgb*rs_,rp_.a);` : x)
        .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
          { vec3 rn=inverseTransformDirection(geometryNormal,viewMatrix); float occ; float foot=1.; ${feet(under)} ${feet(stand)} ${rolls}
            irradiance=roomLight(vRoom,rn,occ)*foot;
            ${through ? `irradiance+=mix(vec3(.1,.16,.3),vec3(2.3,1.75,1.2),uDay)*${through.toFixed(2)};` : ""}
            radiance*=occ*foot*mix(.16,1.,uDay); }`);
    };
    m.customProgramCacheKey = () => `room${feetKey(under)}|${feetKey(stand)}${soft}${through}${chair}${real}`;
    return m;
  };
}
const feetKey = (u?: number[][]) => (u ? u.flat().map((v) => v.toFixed(2)).join() : "");

// ---------- baked surfaces ----------

const NOISE = /* glsl */ `
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n(vec2 p, vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,per), b=mod(i+1.,per); return mix(mix(h(a),h(vec2(b.x,a.y)),f.x),mix(h(vec2(a.x,b.y)),h(b),f.x),f.y); }
  float fbm(vec2 p, vec2 per){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p,per); p=p*2.+17.; per*=2.; a*=.5; } return s; }`;

const tile = (w: number, h: number, color: boolean) => {
  const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  if (color) t.texture.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Timber, floor and plaster, drawn once on the graphics card. The bump textures keep height in red. */
export function surfaces(fine: boolean) {
  const S = fine ? 2048 : 1024;
  const wood = tile(S / 2, S, true), woodUp = tile(S / 2, S, false), floor = tile(S, S, true), floorUp = tile(S, S, false), plaster = tile(512, 512, false);
  // One metre of veneer; the grain runs along v.
  const timber = `${NOISE} varying vec2 vUv;
    vec4 plank(vec2 u){ float warp=fbm(vec2(u.x*3.,u.y*2.),vec2(3.,2.)); float ring=fract(u.x*7.+warp*3.2); ring=smoothstep(0.,.75,ring)*(1.-smoothstep(.75,1.,ring));
      float fib=n(vec2(u.x*260.,u.y*9.),vec2(260.,9.)), fib2=n(vec2(u.x*90.,u.y*4.),vec2(90.,4.)); float pore=smoothstep(.72,.95,n(vec2(u.x*180.,u.y*14.),vec2(180.,14.)));
      float t=.25+.4*ring+.25*fib2+.14*fib; vec3 c=mix(vec3(.42,.3,.2),vec3(1.,.8,.58),t); c*=1.-.4*pore; return vec4(c,.5+.25*ring+.2*fib-.5*pore); }`;
  // Herringbone: 10 by 60 cm staves on a 2.4 m tile.
  const staves = `${NOISE} varying vec2 vUv;
    vec4 stave(){ vec2 g=vUv*24.; vec2 c=floor(g), f=fract(g); float d=mod(c.x-c.y,12.); vec2 id; vec2 q;
      if(d<6.){ id=vec2(c.x-d,c.y); q=vec2(f.y,(d+f.x)/6.); } else { float e=11.-d; id=vec2(c.x,c.y-e)+vec2(.5); q=vec2(f.x,(e+f.y)/6.); }
      id=mod(id,24.); float r=h(id+3.1), r2=h(id+11.7);
      float edge=min(min(q.x,1.-q.x)*.1,min(q.y,1.-q.y)*.6); float gap=1.-smoothstep(.0004,.0016,edge), bev=1.-smoothstep(.001,.005,edge);
      vec2 u=vec2(q.x*.1+r*7.,q.y*.6+r2*5.); float warp=n(vec2(u.x*40.,u.y*5.),vec2(999.)); float ring=.5+.5*sin(u.x*120.+warp*9.+r*40.); float fib=n(vec2(u.x*620.,u.y*22.),vec2(9999.)); float fib2=n(vec2(u.x*160.,u.y*5.),vec2(9999.));
      vec3 col=mix(vec3(.36,.2,.095),vec3(.62,.38,.2),.3+.2*ring+.3*fib2+.12*fib); col*=.76+.42*r; col=mix(col,col*vec3(1.08,.95,.82),r2);
      float worn=fbm(vUv*6.,vec2(6.)); col*=.86+.24*worn; col=mix(col,vec3(.03,.018,.01),gap*.9);
      return vec4(col,(.7+.06*ring+.05*fib)*(1.-.4*bev)*(1.-gap)); }`;
  const bake = [
    (r: THREE.WebGLRenderer) => paint(r, wood, `${timber} void main(){ gl_FragColor=vec4(plank(vUv).rgb,1.); }`),
    (r: THREE.WebGLRenderer) => paint(r, woodUp, `${timber} void main(){ gl_FragColor=vec4(vec3(plank(vUv).a),1.); }`),
    (r: THREE.WebGLRenderer) => paint(r, floor, `${staves} void main(){ gl_FragColor=vec4(stave().rgb,1.); }`),
    (r: THREE.WebGLRenderer) => paint(r, floorUp, `${staves} void main(){ gl_FragColor=vec4(vec3(stave().a),1.); }`),
    (r: THREE.WebGLRenderer) => paint(r, plaster, `${NOISE} varying vec2 vUv; void main(){ float a=fbm(vUv*4.,vec2(4.)), b=fbm(vUv*vec2(26.,18.)+a*2.,vec2(26.,18.)), t=smoothstep(.45,.7,b); gl_FragColor=vec4(vec3(a*.6+t*.3),1.); }`),
  ];
  const all = [wood, woodUp, floor, floorUp, plaster];
  return { wood: wood.texture, woodUp: woodUp.texture, floor: floor.texture, floorUp: floorUp.texture, plaster: plaster.texture, bake, dispose: () => all.forEach((t) => t.dispose()) };
}

const texture = (c: HTMLCanvasElement, repeat = false) => {
  const t = handOver(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** A woven carpet: madder field, indigo border, rows of eight-pointed stars. Drawn here, knot by knot. */
export function carpet() {
  const W = 1024, H = 720, K = 4;
  const { c, g } = canvas(W / K, H / K);
  const w = W / K, h = H / K;
  const star = (x: number, y: number, s: number, col: string) => {
    g.fillStyle = col;
    g.save(); g.translate(x, y); g.fillRect(-s, -s, 2 * s, 2 * s); g.rotate(Math.PI / 4); g.fillRect(-s, -s, 2 * s, 2 * s); g.restore();
  };
  g.fillStyle = "#1d2c48"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#d9c39a"; g.fillRect(4, 4, w - 8, h - 8);
  g.fillStyle = "#1d2c48"; g.fillRect(6, 6, w - 12, h - 12);
  for (let i = 0; i < 26; i++) for (const y of [15, h - 15]) star(12 + (i * (w - 24)) / 25, y, 3.2, i % 2 ? "#c8893a" : "#a83a2a");
  for (let i = 1; i < 17; i++) for (const x of [15, w - 15]) star(x, 12 + (i * (h - 24)) / 17, 3.2, i % 2 ? "#c8893a" : "#a83a2a");
  g.fillStyle = "#d9c39a"; g.fillRect(24, 24, w - 48, h - 48);
  g.fillStyle = "#8c2a20"; g.fillRect(26, 26, w - 52, h - 52);
  const nx = 5, ny = 3, cw = (w - 60) / nx, ch = (h - 60) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = 30 + cw * (i + 0.5), y = 30 + ch * (j + 0.5);
    star(x, y, 13.5, "#d9c39a"); star(x, y, 12, "#1d2c48"); star(x, y, 8.5, (i + j) % 2 ? "#c8893a" : "#2c6d6b"); star(x, y, 4.6, "#d9c39a"); star(x, y, 2.6, "#8c2a20");
  }
  for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) { star(30 + cw * i, 30 + ch * j, 5, "#d9c39a"); star(30 + cw * i, 30 + ch * j, 3.6, "#2c6d6b"); }
  // Uneven dye, one tone per row of knots.
  const r = rng(41), im = g.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) { const row = 0.9 + r() * 0.16; for (let x = 0; x < w; x++) { const k = row * (0.86 + r() * 0.26), i = (y * w + x) * 4; for (let q = 0; q < 3; q++) im.data[i + q] = Math.min(255, im.data[i + q] * k); } }
  g.putImageData(im, 0, 0);
  const big = canvas(W, H);
  big.g.imageSmoothingEnabled = false;
  big.g.drawImage(c, 0, 0, W, H);
  big.g.globalAlpha = 0.16;
  big.g.fillStyle = "#000";
  for (let x = 0; x < W; x += K) big.g.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += K) big.g.fillRect(0, y, W, 1);
  return texture(big.c);
}

/** Adras: silk whose warp was tied and dyed before weaving, so every edge feathers. One repeat of the pattern. */
export function adras() {
  const W = 256, H = 256;
  const { c, g } = canvas(W, H);
  const r = rng(9);
  const im = g.createImageData(W, H);
  const ink = [[232, 220, 192], [176, 44, 48], [24, 104, 108], [226, 158, 48], [30, 38, 74]];
  for (let x = 0; x < W; x++) {
    const jit = (r() - 0.5) * 22 + (r() - 0.5) * 12;
    for (let y = 0; y < H; y++) {
      const u = Math.abs(((x / 256) % 1) - 0.5) * 2, v = (((y + jit) / 256) % 1 + 1) % 1, q = Math.abs(v - 0.5) * 2;
      const lens = 0.86 * Math.sqrt(Math.max(0, 1 - q * q)) * (1 - 0.32 * Math.cos(q * 9));
      const k = u < lens * 0.24 ? 3 : u < lens * 0.42 ? 4 : u < lens * 0.72 ? 1 : u < lens * 0.84 ? 0 : u > 0.9 ? 1 : 2;
      const s = 0.88 + 0.18 * ((x * 7 + y * 3) % 5) / 5 + (r() - 0.5) * 0.08, i = (y * W + x) * 4;
      for (let p = 0; p < 3; p++) im.data[i + p] = ink[k][p] * s;
      im.data[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return texture(c, true);
}

/** Cobalt glaze with cotton flowers, for the tea set and the plates. u runs around, v up. */
export function glaze() {
  const W = 1024, H = 512;
  const { c, g } = canvas(W, H);
  g.fillStyle = "#12337c"; g.fillRect(0, 0, W, H);
  const flower = (x: number, y: number, s: number) => {
    g.save(); g.translate(x, y);
    g.fillStyle = "#d8a63f"; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -s * 1.12, s * 0.16, s * 0.3, 0, 0, 7); g.fill(); }
    g.fillStyle = "#f6f3ea"; for (let i = 0; i < 5; i++) { g.rotate((Math.PI * 2) / 5); g.beginPath(); g.ellipse(0, -s * 0.46, s * 0.36, s * 0.5, 0, 0, 7); g.fill(); }
    g.fillStyle = "#12337c"; g.beginPath(); g.arc(0, 0, s * 0.17, 0, 7); g.fill();
    g.restore();
  };
  for (let i = 0; i < 6; i++) { flower(W * ((i + 0.5) / 6), H * 0.42, 62); flower(W * (i / 6), H * 0.76, 30); }
  flower(W, H * 0.76, 30);
  g.fillStyle = "#f6f3ea"; g.fillRect(0, H * 0.9, W, 14); g.fillRect(0, H * 0.12, W, 10);
  g.fillStyle = "#d8a63f"; g.fillRect(0, H * 0.94, W, 8); g.fillRect(0, H * 0.08, W, 7);
  return texture(c, true);
}
