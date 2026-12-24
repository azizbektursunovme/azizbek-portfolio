import * as THREE from "three";
import type { cloudSky, LeafLook } from "./nature";
import { rng, smooth, type Building } from "./util";
import { TILE } from "./voxelTiles";

/*
 * What the valley is made of: hewn stone, timber, hedge and turf instead of
 * flat pixels, under one sky that turns from a blue morning at the gate into
 * green daylight where the overgrown city begins. All detail is computed once
 * into small textures, so a pixel costs a few lookups and no noise.
 */

/** 0 in the blue half, 1 in the green half, by world z. The same curve is used in every shader below. */
const TURN = [-22, -106] as const;
export const turn = (z: number) => smooth(TURN[0], TURN[1], z);
const TURN_GLSL = `float turnAt(float z){ return smoothstep(0.,1.,clamp((z-(${TURN[0].toFixed(1)}))/(${(TURN[1] - TURN[0]).toFixed(1)}),0.,1.)); }`;

const pair = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const;
const LIGHT = {
  top: pair("#2a6fc4", "#3a86c8"),
  mid: pair("#86bdea", "#a3d2e6"),
  low: pair("#e2f0f8", "#f1f5e2"),
  fog: pair("#b4d6ee", "#cfe3d2"),
  sun: pair("#ffedd0", "#fff1c8"),
  hemi: pair("#c3deff", "#dcefee"),
  bounce: pair("#5b7f9c", "#84955c"),
  gain: [new THREE.Color(0.94, 1.0, 1.08), new THREE.Color(1.01, 1.02, 0.97)] as const,
};

/** Colours of sky, haze and light for one moment of the walk; every material shares these objects. */
export class Air {
  top = new THREE.Color();
  mid = new THREE.Color();
  low = new THREE.Color();
  fog = new THREE.Color();
  sun = new THREE.Color();
  hemi = new THREE.Color();
  bounce = new THREE.Color();
  gain = new THREE.Color();
  constructor() { this.at(0); }
  at(k: number) { for (const n of Object.keys(LIGHT) as (keyof typeof LIGHT)[]) this[n].copy(LIGHT[n][0]).lerp(LIGHT[n][1], k); }
}

/** Tiling detail: r broad stains, g fine relief, b grain, a moss patches. */
export function* detailTexture(size: number): Building<THREE.DataTexture> {
  const out = new Uint8Array(size * size * 4);
  // One octave: a random lattice of `n` cells across the tile, read with smooth steps.
  const layer = (n: number, seed: number) => {
    const r = rng(seed);
    const g = Float32Array.from({ length: n * n }, () => r());
    const step = Float32Array.from({ length: size }, (_, i) => { const f = ((i / size) * n) % 1; return f * f * (3 - 2 * f); });
    const cell = Int32Array.from({ length: size }, (_, i) => Math.floor((i / size) * n));
    return (x: number, y: number) => {
      const i = cell[x], j = cell[y], i1 = (i + 1) % n, j1 = (j + 1) % n, u = step[x], v = step[y];
      const a = g[j * n + i] + (g[j * n + i1] - g[j * n + i]) * u, b = g[j1 * n + i] + (g[j1 * n + i1] - g[j1 * n + i]) * u;
      return a + (b - a) * v;
    };
  };
  const spec: number[][] = [[3, 7, 13, 27], [11, 23, 47, 95], [64, 127], [5, 11, 23, 53]];
  for (let c = 0; c < 4; c++) {
    const oct = spec[c].map((n, i) => layer(n, 11 + c * 17 + i));
    const sum = oct.reduce((s, _, i) => s + 0.5 ** i, 0);
    for (let y = 0; y < size; y++) {
      if (y % 64 === 63) yield;
      for (let x = 0; x < size; x++) {
        let v = 0, a = 1;
        for (const o of oct) { v += o(x, y) * a; a *= 0.5; }
        out[(y * size + x) * 4 + c] = (v / sum) * 255;
      }
    }
  }
  const t = new THREE.DataTexture(out, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Leaf colour from the brightness of the painted leaf: kind 0 = broad crowns, 1 = blossom, 2 = grass. */
const TONES = /* glsl */ `
${TURN_GLSL}
vec3 leafTone(vec3 c,float kind,float g){ float L=dot(c,vec3(.3,.6,.1)); float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
  if(kind>1.5){ float white=1.-smoothstep(.22,.42,(mx-mn)/(mx+.001)); vec3 b=mix(vec3(.01,.06,.055),vec3(.24,.58,.4),clamp(L*4.2,0.,1.)); b=mix(b,vec3(.78,.9,1.)*L*1.25,white); return mix(b,c*vec3(.86,1.04,.8),g); }
  float k=clamp(L*6.5,0.,1.);
  vec3 b=kind>.5?mix(vec3(.05,.1,.33),vec3(.62,.76,1.02),k):mix(vec3(.012,.085,.12),vec3(.2,.6,.62),k);
  vec3 n=kind>.5?mix(vec3(.05,.15,.035),vec3(.72,.9,.42),k):mix(vec3(.012,.085,.035),vec3(.27,.6,.24),k);
  return mix(b,n,g); }`;

/** Average colour of every tile layer, linear. */
function averages(tiles: THREE.DataArrayTexture) {
  const { data, width: w, height: h, depth: n } = tiles.image as { data: Uint8Array; width: number; height: number; depth: number };
  return Array.from({ length: n }, (_, l) => {
    const c = [0, 0, 0];
    let k = 0;
    for (let i = l * w * h * 4; i < (l + 1) * w * h * 4; i += 4) if (data[i + 3] > 100) { k++; for (let j = 0; j < 3; j++) c[j] += data[i + j] / 255; }
    return new THREE.Color().setRGB(c[0] / (k || 1), c[1] / (k || 1), c[2] / (k || 1), THREE.SRGBColorSpace);
  });
}

interface Skins { tiles: THREE.DataArrayTexture; detail: THREE.Texture; atlas: THREE.Texture }

/**
 * Block material. Reads the block's kind from the tile array but only its
 * average colour; grain, joints and moss come from the detail texture. Ores,
 * lanterns and the gate keep their drawn pattern and glow. `hedge` is for leaf
 * blocks, which are covered in painted leaves.
 */
export function blockMaterial(s: Skins, hedge = false) {
  const m = new THREE.MeshLambertMaterial();
  const avg = averages(s.tiles);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTiles: { value: s.tiles }, uDetail: { value: s.detail }, uAtlas: { value: s.atlas }, uAvg: { value: avg } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float layer; attribute float glow; attribute vec3 color; varying float vLayer,vGlow; varying vec2 vT; varying vec3 vAo,vP,vN0,vAv; uniform vec3 uAvg[${avg.length}];`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLayer=layer; vGlow=glow; vT=uv; vAo=color; vP=position; vN0=normal; vAv=uAvg[int(layer+.5)];");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uTiles; uniform sampler2D uDetail,uAtlas; varying float vLayer,vGlow; varying vec2 vT; varying vec3 vAo,vP,vN0,vAv; float gH=0.; vec3 gE=vec3(0.);
        float hashB(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*4375.5); }
        ${TONES}`)
      .replace("#include <map_fragment>", `{
        vec3 A=abs(vN0); float lay=floor(vLayer+.5), g=turnAt(vP.z); vec2 U=A.y>.6?vP.xz:(A.x>A.z?vP.zy:vP.xy);
        float id=hashB(floor(vP-vN0*.5)); vec2 e2=min(vT,1.-vT);
        ${hedge ? `
        float ed=min(e2.x,e2.y); vec2 t=vec2(id>.5?1.-vT.x:vT.x,fract(id*7.)>.5?1.-vT.y:vT.y); vec4 lf=texture2D(uAtlas,(vec2(1.2)+t*.6)/vec2(3.,2.));
        vec4 d=texture2D(uDetail,U*.17); float kind=abs(lay-${TILE.blossom.toFixed(1)})<.5?1.:0.;
        vec3 col=leafTone(lf.rgb*smoothstep(.25,.6,lf.a),kind,g)*.86; col*=.62+.7*d.r; col*=mix(.6,1.,smoothstep(0.,.1,ed)); gH=dot(lf.rgb,vec3(3.))+smoothstep(0.,.1,ed)*.9;` : `
        bool way=abs(lay-${TILE.path.toFixed(1)})<.5;
        // The path is laid in flagstones: each block is split where its own number says.
        if(way){ vec2 cut=.34+.32*fract(id*vec2(17.,31.)); if(fract(id*5.)>.3){ e2.x=min(e2.x,abs(vT.x-cut.x)); id+=step(cut.x,vT.x)*.317; } if(fract(id*9.)>.45){ e2.y=min(e2.y,abs(vT.y-cut.y)); id+=step(cut.y,vT.y)*.171; } id=fract(id); }
        float ed=min(e2.x,e2.y);
        bool wood=abs(lay-${TILE.log.toFixed(1)})<.5||abs(lay-${TILE.barkDark.toFixed(1)})<.5; bool plank=abs(lay-${TILE.planks.toFixed(1)})<.5;
        vec4 d2=texture2D(uDetail,wood?vec2(U.x*.5,U.y*.05):plank?vec2(U.x*.05,U.y*.6):U*.21);
        float drawn=(lay>${(TILE.oreA - 0.5).toFixed(1)}&&lay<${(TILE.oreC + 0.5).toFixed(1)})||(lay>${(TILE.lantern - 0.5).toFixed(1)}&&lay<${(TILE.gate + 0.5).toFixed(1)})?1.:0.;
        float bev=smoothstep(.0,way?.05:.085,ed+(d2.g-.5)*(way?.09:.07)); vec3 px=drawn>.5?textureLod(uTiles,vec3(vT,lay),clamp(log2(length(vViewPosition)*.025),0.,3.)).rgb:vAv; vec3 col=px;
        float lum=dot(col,vec3(.3,.6,.1)); vec3 cool=mix(vec3(.6,.82,1.18),vec3(.9,1.04,.88),g);
        if(drawn<.5){
          col=mix(vec3(lum),col,wood||plank?.8:.3)*mix(vec3(1.),cool,wood||plank?.35:1.);
          col*=(.42+1.2*d2.g)*(way?.74+.52*id:.86+.3*id)*(.86+.3*d2.b);
          float turf=1.-step(.5,abs(lay-${TILE.grassTop.toFixed(1)})); float up=smoothstep(.5,.9,vN0.y);
          vec3 mossC=mix(vec3(.02,.12,.13),vec3(.075,.13,.025),g)*(.55+1.1*d2.g);
          float stain=texture2D(uDetail,U*.075+id*.37).a; col*=.76+.48*stain; float moss=smoothstep(.56,.7,stain+(way?-.03:up*.1)+g*.05+(1.-bev)*(way?.3:.08)); col=mix(col,mossC,wood?moss*.45:plank?0.:moss*.85); if(plank) col*=1.5; col=mix(col,mossC*(.8+.7*stain),turf);
          bev=mix(bev,1.,turf); col*=mix(way?.5:.4,1.,bev); gH=bev*1.5+d2.g*1.1+d2.b*.25+moss*.4;
        } else gH=bev*1.2;
        gE=px*vGlow*(vGlow>4.?vec3(.42,.34,.22)*(.7+.6*d2.g):vec3(1.))*smoothstep(.25,.75,max(px.r,max(px.g,px.b)));`}
        diffuseColor.rgb=col*vAo; }`)
      .replace("#include <normal_fragment_maps>", `{ vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition), r1=cross(dy,normal), r2=cross(normal,dx); float dt=dot(dx,r1), fade=1.-smoothstep(10.,42.,vViewPosition.z);
        float hs=gH*${hedge ? ".05" : ".055"}; normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(hs)*r1+dFdy(hs)*r2)*fade); }`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=gE;");
  };
  m.customProgramCacheKey = () => `valley${hedge ? 1 : 0}`;
  return m;
}

/** Worn timber, metal and leather for the mallet and the hand that holds it: plain colours with real grain. */
export function toolMaterial(detail: THREE.Texture, o: { color?: string; vertexColors?: boolean; weave?: boolean } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? "#ffffff", vertexColors: !!o.vertexColors, roughness: 0.62 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uDetail = { value: detail };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vL,vLN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvL=position; vLN=normal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vL,vLN; uniform sampler2D uDetail; float gR=0.;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        { vec3 A=abs(vLN); vec2 U=A.y>.6?vL.xz:(A.x>A.z?vL.zy:vL.xy); ${o.weave
          ? "U*=9.; vec2 w=abs(fract(U*7.)-.5); float k=.62+.75*max(w.x,w.y); vec4 d=texture2D(uDetail,U*.4); diffuseColor.rgb*=k*(.7+.6*d.g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.5,.16),step(.5,fract(U.y*1.1+.2))*step(fract(U.y*1.1+.2),.62)); gR=.3;"
          : "vec4 d=texture2D(uDetail,U*vec2(.035,.21)), e=texture2D(uDetail,U*.11+.3); float wear=smoothstep(.52,.72,e.a); diffuseColor.rgb*=.28+1.5*d.g; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.7+.03,wear*.5); gR=d.g*.5-.2-wear*.15;"} }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(roughness+gR,.2,1.);");
  };
  m.customProgramCacheKey = () => `tool${o.weave ? 1 : 0}`;
  return m;
}

/** Valley leaves. The kind is packed into the tint: tint + 2·kind. */
export const valleyLook = (air: Air, sun: THREE.Vector3): LeafLook => ({
  key: "valley", sun, sunColor: air.sun, hemi: air.hemi, bounce: air.bounce, power: [1.62, 1.3, 0.74], sway: 0.05,
  head: `${TONES} float zoneAt(vec3 p){ return turnAt(p.z); }`,
  tone: `float kind=floor(tint*.5); diffuseColor.rgb=leafTone(leaf.rgb,kind,zone)*mix(mix(vec3(.55,.66,.8),vec3(.6,.72,.6),zone),mix(kind>1.5?vec3(1.02,1.12,.98):vec3(1.36,1.46,1.58),vec3(1.6,1.52,1.1),zone),tint-2.*kind);`,
  through: "mix(vec3(.62,.95,1.2),vec3(1.1,1.05,.5),zone)",
});

/** The stream. It mirrors the sky it lies under. */
export function stream(air: Air, sky: ReturnType<typeof cloudSky>, time: { value: number }, detail: THREE.Texture) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(96, 34).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { ...sky.uniforms, uTime: time, uDetail: { value: detail }, uFogC: { value: air.fog }, uFogD: { value: 0.0085 } },
      vertexShader: "varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform float uTime,uFogD; uniform vec3 uFogC; uniform sampler2D uDetail; ${sky.glsl}
        void main(){ vec2 p=vW.xz; vec2 f=vec2(uTime*.045,uTime*.006);
          vec3 a=texture2D(uDetail,p*.05+f).rgb, b=texture2D(uDetail,p*.085-f*.6).rgb;
          vec3 N=normalize(vec3((a.r+b.g-1.)*.34,1.,(a.g+b.r-1.)*.34)), V=normalize(cameraPosition-vW); float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
          vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 sky=skyAt(normalize(R)); float sp=pow(max(dot(R,uSun),0.),220.);
          // The bed follows the same curve as the terrain, so the water knows its own depth.
          float bank=abs(vW.z+27.-sin(vW.x*.13)*3.2); float shallow=smoothstep(1.6,4.6,bank); float foam=smoothstep(.56,.7,b.b*.5+a.g*.5+shallow*.12)*smoothstep(3.2,4.7,bank);
          vec3 c=mix(mix(vec3(.01,.1,.16),vec3(.05,.27,.3),shallow),sky,clamp(fr*1.15,0.,1.))+uSunC*sp*6.; c=mix(c,vec3(.8,.9,.94),foam*.55);
          float d=length(cameraPosition-vW); c=mix(c,uFogC,1.-exp(-uFogD*uFogD*d*d)); gl_FragColor=vec4(c,mix(.93,.6,shallow)); }`,
    }),
  );
}
