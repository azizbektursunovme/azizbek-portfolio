import * as THREE from "three";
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

/** One lamp, glowing block or gate that throws light around it. */
export interface Glow { position: THREE.Vector3; color: THREE.Color; intensity: number; reach: number }

/**
 * Every light source costs every pixel, near or far. So only the few closest
 * ones are real at any moment; one that drops out of the group has already
 * faded to nothing.
 */
export class Lamps {
  readonly lights: THREE.PointLight[];
  readonly uniforms;
  constructor(readonly all: Glow[], n: number) {
    this.lights = Array.from({ length: n }, () => new THREE.PointLight("#ffffff", 0, 12, 1.9));
    this.uniforms = { uLampP: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uLampC: { value: Array.from({ length: n }, () => new THREE.Color()) } };
  }
  update(eye: THREE.Vector3) {
    const n = this.lights.length;
    // A little ahead of the visitor, where they are looking.
    const far = (g: Glow) => Math.hypot(g.position.x - eye.x, g.position.y - eye.y, g.position.z - eye.z + 7) / g.reach;
    const near = this.all.map((g) => [far(g), g] as const).sort((a, b) => a[0] - b[0]);
    const edge = near[n]?.[0] ?? Infinity;
    this.lights.forEach((l, i) => {
      const [d, g] = near[i];
      const k = g.intensity * (1 - smooth(edge * 0.72, edge * 0.99, d));
      l.position.copy(g.position);
      l.color.copy(g.color);
      l.distance = g.reach;
      l.intensity = k;
      this.uniforms.uLampP.value[i].set(g.position.x, g.position.y, g.position.z, g.reach);
      this.uniforms.uLampC.value[i].copy(g.color).multiplyScalar(k / Math.PI);
    });
  }
}

/**
 * Leaves, vines and grass. The sun never moves here, so how much of it reaches
 * a card is found once while building; the light itself is worked out per
 * corner, and a pixel only has to read the painted leaf and tone it.
 * The kind is packed into the tint: tint + 2·kind.
 */
export function leafMaterial(atlas: THREE.Texture, time: { value: number }, air: Air, sun: THREE.Vector3, lamps: Lamps) {
  const m = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.4, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uSunW: { value: sun }, uSunC: { value: air.sun }, uHemi: { value: air.hemi }, uBounce: { value: air.bounce }, ...lamps.uniforms });
    const n = lamps.lights.length;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 cell; varying vec3 vLit; varying float vTint,vTurn; uniform float uTime; uniform vec3 uSunW,uSunC,uHemi,uBounce; uniform vec4 uLampP[${n}]; uniform vec3 uLampC[${n}];
        ${TURN_GLSL}`)
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv=vec2((uv.x+cell.x)/3.,(uv.y+cell.y)*.5); vTint=cell.z;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 ip=instanceMatrix[3].xyz; float sw=.05*(cell.w>.9?uv.y:1.); transformed.x+=sw*sin(uTime*1.25+ip.x*.7+ip.z*.5+ip.y*.4); transformed.z+=sw*.6*cos(uTime*1.6+ip.x+ip.y*.8);
        { vec3 wp=(instanceMatrix*vec4(position,1.)).xyz, N=normalize(mat3(instanceMatrix)*normal); float g=turnAt(ip.z), grass=step(3.5,cell.z), open=fract(cell.w+.001)*2.5; vTurn=g;
          float face=mix(.45+.55*abs(dot(N,uSunW)),.5+.5*uv.y,grass);
          vLit=mix(uBounce,uHemi,mix(.5+.35*abs(N.y)+.15*uv.y,.35+.6*uv.y,grass))*.74+uSunC*mix(1.62,1.3,grass)*face*open;
          float back=max(dot(normalize(wp-cameraPosition),uSunW),0.); vLit+=mix(vec3(.62,.95,1.2),vec3(1.1,1.05,.5),g)*back*back*back*.85*(.25+.75*open);
          for(int i=0;i<${n};i++){ vec3 d=uLampP[i].xyz-wp; float r=length(d), c=clamp(1.-pow(r/uLampP[i].w,4.),0.,1.); vLit+=uLampC[i]*c*c/max(pow(r,1.9),.4)*.75; } }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vLit; varying float vTint,vTurn; ${TONES}`)
      .replace("#include <map_fragment>", `vec4 leaf=texture2D(map,vMapUv); diffuseColor.a=leaf.a; if(leaf.a<.4) discard;
        float kind=floor(vTint*.5); diffuseColor.rgb=leafTone(leaf.rgb,kind,vTurn)*mix(mix(vec3(.55,.66,.8),vec3(.6,.72,.6),vTurn),mix(kind>1.5?vec3(1.02,1.12,.98):vec3(1.36,1.46,1.58),vec3(1.6,1.52,1.1),vTurn),vTint-2.*kind)*vLit;`);
  };
  m.customProgramCacheKey = () => `valley-leaf${lamps.lights.length}`;
  return m;
}

const SKY = /* glsl */ `
uniform vec3 uTop,uMid,uLow,uSunC,uSun; uniform sampler2D uClouds; uniform float uDrift;
vec3 skyAt(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uLow,uMid,smoothstep(0.,.2,y)); c=mix(c,uTop,smoothstep(.1,.62,y));
  float sd=max(dot(d,uSun),0.); c+=uSunC*(pow(sd,7.)*.2+pow(sd,48.)*.4);
  vec2 k=texture2D(uClouds,vec2(atan(d.z,d.x)*.15915494+.5+uDrift,y)).rg; vec3 lit=mix(uMid*.62+.05,uSunC*1.28,k.g);
  return mix(c,mix(uLow,lit,smoothstep(0.,.2,y)),k.r*smoothstep(.004,.08,y)); }`;

/** Sky and water. The heaped clouds are drawn once into a small texture by `bake`, then only looked up. */
export function valleySky(air: Air, sun: THREE.Vector3, width: number, time: { value: number }, detail: THREE.Texture) {
  const clouds = new THREE.WebGLRenderTarget(width, width / 4, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  const shared = {
    uTop: { value: air.top }, uMid: { value: air.mid }, uLow: { value: air.low }, uSunC: { value: air.sun }, uSun: { value: sun }, uClouds: { value: clouds.texture }, uDrift: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: shared,
      vertexShader: "varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }",
      fragmentShader: `varying vec3 vD; ${SKY} void main(){ vec3 d=normalize(vD); vec3 c=skyAt(d); float s=dot(d,uSun); c+=uSunC*smoothstep(.99885,.9992,s)*7.; gl_FragColor=vec4(c,1.); }`,
    }),
  );
  // After everything solid, so only visible sky is shaded.
  dome.renderOrder = 10;
  dome.frustumCulled = false;

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 34).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { ...shared, uTime: time, uDetail: { value: detail }, uFogC: { value: air.fog }, uFogD: { value: 0.0085 } },
      vertexShader: "varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform float uTime,uFogD; uniform vec3 uFogC; uniform sampler2D uDetail; ${SKY}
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

  const bake = (r: THREE.WebGLRenderer) => {
    const m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { uSun: { value: sun } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform vec3 uSun;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+7.3; a*=.5; } return s; }
        void main(){ float az=(vUv.x-.5)*6.2831853, y=vUv.y, r=sqrt(max(0.,1.-y*y)); vec3 d=vec3(cos(az)*r,y,sin(az)*r);
          vec2 q=d.xz/(d.y+.3)*1.6+vec2(4.3,1.2); vec2 w=vec2(fbm(q*1.1+3.),fbm(q*1.1+31.))-.5; float a=fbm(q+w*.8), a2=fbm(q*2.7+w*1.6+9.), dn=a*.78+a2*.22;
          float b=fbm(q+w*.8+uSun.xz*.13)*.78+a2*.22; float k=smoothstep(.505,.6,dn), th=smoothstep(.5,.78,dn);
          gl_FragColor=vec4(k,clamp(.7+(dn-b)*4.4-th*.34,0.,1.),0.,1.); }`,
    });
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
    r.setRenderTarget(clouds);
    r.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    r.setRenderTarget(null);
    m.dispose();
  };
  return { dome, water, bake, drift: shared.uDrift, dispose: () => clouds.dispose() };
}
