import * as THREE from "three";
import { canvas, rng, type Building } from "./util";

/*
 * Surfaces of the overgrown city. Everything is computed in world space on the
 * GPU (stains, cracks, moss, relief), so it stays sharp at any resolution and
 * costs no downloads.
 */
/** Noise octaves; fewer on weaker devices. Set once, before any surface is made. */
export const surface = { octaves: 5 };

const noise = (n: number) => /* glsl */ `
float wh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
float wf(vec2 p){ float s=0.,a=.5; for(int i=0;i<${n};i++){ s+=a*wn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=.5; } return s*${((1 - 1 / 32) / (1 - 0.5 ** n)).toFixed(4)}; }
float crack(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(wh(i+g),wh(i+g+71.)); float d=length(g+o-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return b-a; }
`;

export interface WeatherOpts {
  color: string;
  color2?: string;
  rough?: number;
  metal?: number;
  /** 0..1 */
  moss?: number;
  streak?: number;
  bump?: number;
  rust?: number;
  /** Extra GLSL run with: vec3 P (world), vec3 N (world normal), vec2 U (triplanar uv), vec3 col, float rg, float hgt */
  extra?: string;
  uniforms?: Record<string, { value: unknown }>;
  side?: THREE.Side;
  env?: number;
}

export function weathered(o: WeatherOpts) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: o.rough ?? 0.9, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, envMapIntensity: o.env ?? 1 });
  const u = {
    uC1: { value: new THREE.Color(o.color) }, uC2: { value: new THREE.Color(o.color2 ?? o.color) },
    uK: { value: new THREE.Vector4(o.moss ?? 0, o.streak ?? 0, o.bump ?? 0.5, o.rust ?? 0) }, ...o.uniforms,
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vId;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec4 wp=vec4(transformed,1.); vec3 wn_=objectNormal; vId=0.;
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp; wn_=mat3(instanceMatrix)*wn_; vId=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9,78.2,37.7)))*4375.5);
        #endif
        vWP=(modelMatrix*wp).xyz; vWN=normalize(mat3(modelMatrix)*wn_); }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vId; uniform vec3 uC1,uC2; uniform vec4 uK; ${Object.entries(o.uniforms ?? {}).map(([k, v]) => `uniform ${v.value instanceof THREE.Texture ? "sampler2D" : v.value instanceof THREE.Matrix4 ? "mat4" : "float"} ${k};`).join("")}\n${noise(surface.octaves)}\nfloat gH=0.; float gR=0.; float gM=0.; vec3 gE=vec3(0.);`)
      .replace("#include <map_fragment>", `
        { vec3 P=vWP; vec3 N=normalize(vWN); vec3 A=abs(N);
          vec2 U=A.y>.6?P.xz:(A.x>A.z?P.zy:P.xy);
          float big=wf(U*.33+vId*7.), fine=wf(U*3.1+11.), grit=wn(U*46.);
          vec3 col=mix(uC1,uC2,smoothstep(.3,.7,big)); float rg=0., hgt=fine*.6+grit*.12;
          col*=.82+.34*fine; col*=.94+.12*grit;
          float st=A.y<.6?smoothstep(.45,.85,wf(vec2((A.x>A.z?P.z:P.x)*2.3,P.y*.16+vId*5.)))*uK.y:0.; col*=1.-.55*st;
          col*=1.-.4*uK.y*exp(-max(P.y,0.)*.55);
          ${o.extra ?? ""}
          float ru=smoothstep(.56,.74,wf(U*1.7+30.))*uK.w; col=mix(col,mix(vec3(.23,.09,.035),vec3(.42,.2,.08),fine),ru); rg+=ru*.5; gM=ru;
          float up=smoothstep(.25,.9,N.y); float mo=uK.x*smoothstep(.62-.34*up-.12*exp(-max(P.y,0.)*.7),.8-.24*up,wf(U*1.1+5.)*.7+fine*.36);
          col=mix(col,mix(vec3(.05,.085,.02),vec3(.17,.24,.05),wn(U*17.)),mo); hgt+=mo*(.5+.5*wn(U*30.)); rg+=mo*.6;
          diffuseColor.rgb*=col; gH=hgt; gR=rg; }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(roughness+gR,.04,1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=metalness*(1.-gM);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { float hs=gH*uK.z*.035; vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float dt=dot(dpx,r1);
          vec3 gr=sign(dt)*(dFdx(hs)*r1+dFdy(hs)*r2); float fade=1.-smoothstep(12.,45.,length(vViewPosition)); normal=normalize(abs(dt)*normal-gr*fade); }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;");
  };
  const key = JSON.stringify([surface.octaves, o.extra, Object.keys(o.uniforms ?? {})]);
  m.customProgramCacheKey = () => key;
  return m;
}

let shared: { tex: THREE.DataTexture; users: number } | undefined;
/** The leaf atlas is the same in every world, so it is painted once and handed back when nobody needs it. */
export function* borrowAtlas(scale: number): Building<{ atlas: THREE.DataTexture; release(): void }> {
  if (!shared) {
    const tex = yield* foliageAtlas(scale);
    tex.userData.shared = true;
    shared ??= { tex, users: 0 };
  }
  const own = shared;
  own.users++;
  return { atlas: own.tex, release: () => { if (--own.users === 0) { own.tex.dispose(); if (shared === own) shared = undefined; } } };
}

/** Leaf-cluster atlas (2×2): ivy, small round leaves, grass, fern. Colour + alpha. */
function* foliageAtlas(scale: number): Building<THREE.DataTexture> {
  const H = 512, W = H * 3, S = H * 2;
  const { g } = canvas(W * scale, S * scale);
  g.scale(scale, scale);
  const r = rng(91);
  const leaf = (x: number, y: number, len: number, wid: number, rot: number, hue: number, light: number, shape: 0 | 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const gr = g.createLinearGradient(-wid, 0, wid, 0);
    gr.addColorStop(0, `hsl(${hue} 44% ${light * 0.72}%)`);
    gr.addColorStop(0.49, `hsl(${hue} 46% ${light * 0.95}%)`);
    gr.addColorStop(0.51, `hsl(${hue - 4} 50% ${light * 1.18}%)`);
    gr.addColorStop(1, `hsl(${hue - 6} 48% ${light}%)`);
    g.fillStyle = gr;
    g.beginPath();
    if (shape === 0) {
      // Five-lobed ivy leaf.
      const pts: [number, number][] = [[0, 0], [0.55, -0.06], [0.95, 0.22], [0.55, 0.42], [0.62, 0.72], [0.24, 0.7], [0, 1.05]];
      g.moveTo(0, 0);
      for (let i = 1; i < pts.length; i++) g.quadraticCurveTo((pts[i - 1][0] * 1.12) * wid, ((pts[i - 1][1] + pts[i][1]) / 2) * len, pts[i][0] * wid, pts[i][1] * len);
      for (let i = pts.length - 2; i >= 0; i--) g.quadraticCurveTo(-(pts[i][0] * 1.12) * wid, ((pts[i + 1][1] + pts[i][1]) / 2) * len, -pts[i][0] * wid, pts[i][1] * len);
    } else {
      g.moveTo(0, 0);
      g.quadraticCurveTo(wid, len * 0.4, 0, len);
      g.quadraticCurveTo(-wid, len * 0.4, 0, 0);
    }
    g.fill();
    g.strokeStyle = `hsl(${hue - 8} 40% ${light * 1.45}% / .55)`;
    g.lineWidth = Math.max(1, wid * 0.05);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, len * 0.92);
    if (shape === 0) for (const s of [-1, 1]) { g.moveTo(0, len * 0.12); g.lineTo(s * wid * 0.75, len * 0.24); g.moveTo(0, len * 0.3); g.lineTo(s * wid * 0.45, len * 0.66); }
    g.stroke();
    g.restore();
  };
  const cell = (cx: number, cy: number, fn: () => void) => { g.save(); g.beginPath(); g.rect(cx * H, cy * H, H, H); g.clip(); g.translate(cx * H, cy * H); fn(); g.restore(); };
  cell(0, 0, () => {
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * H * 0.36, k = i / 46;
      const L = 58 + r() * 44;
      leaf(H / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d - 40, L, L * 0.62, (r() - 0.5) * 1.5, 84 + r() * 22, 13 + k * 17 + r() * 5, 0);
    }
  });
  yield;
  cell(1, 0, () => {
    for (let i = 0; i < 120; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * H * 0.4, k = i / 120;
      const L = 38 + r() * 30;
      leaf(H / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d - 14, L, L * 0.42, r() * 6.28, 72 + r() * 20, 15 + k * 17 + r() * 6, 1);
    }
  });
  yield;
  cell(0, 1, () => {
    for (let i = 0; i < 74; i++) {
      const x = H * (0.1 + r() * 0.8), h = H * (0.35 + r() * 0.6), lean = (r() - 0.5) * H * 0.42, w = 4 + r() * 6;
      const hue = 66 + r() * 24, l = 18 + r() * 20;
      const gr = g.createLinearGradient(0, H, 0, H - h);
      gr.addColorStop(0, `hsl(${hue} 42% ${l * 0.8}%)`);
      gr.addColorStop(1, `hsl(${hue - 14} 48% ${l * 1.5}%)`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - w, H);
      g.quadraticCurveTo(x - w * 0.4 + lean * 0.25, H - h * 0.6, x + lean, H - h);
      g.quadraticCurveTo(x + w * 0.8 + lean * 0.25, H - h * 0.55, x + w, H);
      g.fill();
    }
  });
  yield;
  cell(1, 1, () => {
    for (let f = 0; f < 7; f++) {
      const a = -Math.PI / 2 + (f - 3) * 0.36 + (r() - 0.5) * 0.12;
      let x = H / 2, y = H - 4, dir = a;
      for (let i = 0; i < 26; i++) {
        x += Math.cos(dir) * 17;
        y += Math.sin(dir) * 17;
        dir += (f - 3) * 0.022;
        const L = 74 * Math.sin(Math.min(1, (i + 3) / 9) * 1.57) * (1 - i / 27);
        for (const s of [-1, 1]) leaf(x, y, L, L * 0.2, dir - Math.PI / 2 + s * 1.15, 82 + r() * 10, 17 + i * 0.55 + r() * 3, 1);
      }
    }
  });
  // Tall seeding grass, drier.
  yield;
  cell(2, 1, () => {
    for (let i = 0; i < 46; i++) {
      const x = H * (0.12 + r() * 0.76), h = H * (0.45 + r() * 0.5), lean = (r() - 0.5) * H * 0.4, hue = 48 + r() * 26, l = 26 + r() * 18;
      const w = 2.5 + r() * 3;
      g.strokeStyle = `hsl(${hue} 34% ${l}%)`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, H);
      g.quadraticCurveTo(x + lean * 0.2, H - h * 0.6, x + lean, H - h);
      g.stroke();
      if (i % 3 === 0) for (let k = 0; k < 16; k++) leaf(x + lean * (1 - k * 0.012), H - h + k * 6, 17, 4, (k % 2 ? -1 : 1) * 0.5 + Math.PI, 42 + r() * 8, 46 + r() * 14, 1);
    }
  });
  // Low weeds with small white umbels.
  yield;
  cell(2, 0, () => {
    for (let i = 0; i < 60; i++) leaf(H * (0.15 + r() * 0.7), H * (0.62 + r() * 0.36), 60 + r() * 40, 15, Math.PI + (r() - 0.5) * 1.9, 84 + r() * 16, 17 + r() * 13, 1);
    for (let i = 0; i < 13; i++) {
      const x = H * (0.14 + r() * 0.72), y = H * (0.12 + r() * 0.36);
      g.strokeStyle = "hsl(84 34% 27%)";
      g.lineWidth = 4;
      g.beginPath(); g.moveTo(H / 2 + (x - H / 2) * 0.5, H * 0.95); g.quadraticCurveTo(x, H * 0.7, x, y); g.stroke();
      for (let k = 0; k < 34; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 40; g.fillStyle = `hsl(${50 + r() * 20} 30% ${80 + r() * 16}%)`; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5, 4 + r() * 3.4, 0, 6.3); g.fill(); }
    }
  });
  // Bleed colour under transparent pixels so mipmaps keep clean edges.
  yield;
  const im = g.getImageData(0, 0, W * scale, S * scale);
  yield;
  for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 8) { im.data[i] = 46; im.data[i + 1] = 62; im.data[i + 2] = 18; }
  const t = new THREE.DataTexture(new Uint8Array(im.data.buffer), W * scale, S * scale);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = true;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Leaves that sway, take light on both sides and glow when the sun is behind them. */
export function foliageMaterial(atlas: THREE.Texture, time: { value: number }, sun: THREE.Vector3, sway: number) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.75 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uSunW: { value: sun }, uSway: { value: sway } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 cell; varying vec3 vWP; varying float vTint; uniform float uTime,uSway;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv=vec2((uv.x+cell.x)/3.,(uv.y+cell.y)*.5); vTint=cell.z;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 ip=instanceMatrix[3].xyz; float g_=(cell.w>.5?uv.y:1.); transformed.x+=uSway*g_*sin(uTime*1.25+ip.x*.7+ip.z*.5+ip.y*.4); transformed.z+=uSway*.6*g_*cos(uTime*1.6+ip.x+ip.y*.8);`)
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying float vTint; uniform vec3 uSunW;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb*=mix(vec3(.62,.72,.62),vec3(1.62,1.5,1.05),vTint);")
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=normalize(vNormal);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float b=pow(max(dot(normalize(vWP-cameraPosition),uSunW),0.),3.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.1,1.05,.45)*b*.8; }");
  };
  return m;
}

/** Collects foliage cards, then becomes one instanced mesh. */
export class Foliage {
  private m: THREE.Matrix4[] = [];
  private c: number[] = [];
  /** `sun`: how much sunlight reaches it, 0..1, for materials that light it from there. */
  add(pos: THREE.Vector3, q: THREE.Quaternion, sx: number, sy: number, kind: 0 | 1 | 2 | 3 | 4 | 5, tint: number, sun = 0) {
    this.m.push(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(sx, sy, sx)));
    this.c.push(kind > 3 ? 2 : kind & 1, kind > 3 ? (kind === 4 ? 0 : 1) : kind & 2 ? 0 : 1, tint, (kind > 1 ? 1 : 0) + sun * 0.4);
  }
  get size() { return this.m.length; }
  build(mat: THREE.Material, geo?: THREE.BufferGeometry) {
    const g = geo ?? new THREE.PlaneGeometry(1, 1);
    g.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(this.c), 4));
    const mesh = new THREE.InstancedMesh(g, mat, this.m.length);
    this.m.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }
}
