import * as THREE from "three";
import { smooth } from "./util";

/*
 * Light, leaves and sky shared by the outdoor worlds. They stand under one
 * sun that never moves, which is what makes them cheap: whatever does not
 * change is worked out once, while building.
 */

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

/** How a world lights and colours its leaves. The GLSL parts see `zone` (0..1, from `zoneAt`) and `tint` (cell.z). */
export interface LeafLook {
  key: string;
  sun: THREE.Vector3;
  sunColor: THREE.Color;
  hemi: THREE.Color;
  bounce: THREE.Color;
  /** Strength of sun on leaves, sun on grass, and of the sky. */
  power: [number, number, number];
  sway: number;
  /** GLSL: must define `float zoneAt(vec3 worldPosition)`. */
  head: string;
  /** GLSL expression: colour from `leaf.rgb`, `tint` and `zone`. */
  tone: string;
  /** GLSL expression: colour of light shining through a leaf. */
  through: string;
}

/**
 * Leaves, vines and grass. How much sun reaches a card is found once while
 * building (Foliage.add); the light itself is worked out per corner, and a
 * pixel only has to read the painted leaf and tone it.
 */
export function leafMaterial(atlas: THREE.Texture, time: { value: number }, look: LeafLook, lamps: Lamps) {
  const m = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.4, side: THREE.DoubleSide });
  // Photographed blades are hair-thin; from afar their coverage has to be kept up.
  const thin = atlas.userData.photo ? "{ vec2 sz=vec2(textureSize(map,0)), dx=dFdx(vMapUv)*sz, dy=dFdy(vMapUv)*sz; leaf.a*=1.+.3*max(.5*log2(max(dot(dx,dx),dot(dy,dy))),0.); }" : "";
  const n = lamps.lights.length;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uSunW: { value: look.sun }, uSunC: { value: look.sunColor }, uHemi: { value: look.hemi }, uBounce: { value: look.bounce }, uPower: { value: new THREE.Vector4(...look.power, look.sway) }, ...lamps.uniforms });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 cell; varying vec3 vLit; varying float vTint,vZone; uniform float uTime; uniform vec4 uPower; uniform vec3 uSunW,uSunC,uHemi,uBounce; uniform vec4 uLampP[${n}]; uniform vec3 uLampC[${n}];
        ${look.head}`)
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv=vec2((uv.x+cell.x)/3.,(uv.y+cell.y)*.5); vTint=cell.z;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 ip=instanceMatrix[3].xyz; float grass=step(.9,cell.w), sw=uPower.w*mix(1.,uv.y,grass); transformed.x+=sw*sin(uTime*1.25+ip.x*.7+ip.z*.5+ip.y*.4); transformed.z+=sw*.6*cos(uTime*1.6+ip.x+ip.y*.8);
        { mat4 im=modelMatrix*instanceMatrix; vec3 wp=(im*vec4(position,1.)).xyz, N=normalize(mat3(im)*normal); float zone=zoneAt(im[3].xyz), open=fract(cell.w+.001)*2.5; vZone=zone;
          float face=mix(.45+.55*abs(dot(N,uSunW)),.5+.5*uv.y,grass);
          vLit=mix(uBounce,uHemi,mix(.5+.35*abs(N.y)+.15*uv.y,.35+.6*uv.y,grass))*uPower.z+uSunC*mix(uPower.x,uPower.y,grass)*face*open;
          float back=max(dot(normalize(wp-cameraPosition),uSunW),0.); vLit+=${look.through}*back*back*back*.85*(.25+.75*open);
          for(int i=0;i<${n};i++){ vec3 d=uLampP[i].xyz-wp; float r=length(d), c=clamp(1.-pow(r/uLampP[i].w,4.),0.,1.); vLit+=uLampC[i]*c*c/max(pow(r,1.9),.4)*.75; } }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vLit; varying float vTint,vZone; ${look.head}`)
      .replace("#include <map_fragment>", `vec4 leaf=texture2D(map,vMapUv); ${thin} diffuseColor.a=leaf.a; if(leaf.a<.4) discard;
        { float tint=vTint, zone=vZone; ${look.tone} diffuseColor.rgb*=vLit; }`);
  };
  m.customProgramCacheKey = () => `leaf-${look.key}-${n}${thin ? "-photo" : ""}`;
  return m;
}

export interface SkyColors { top: THREE.Color; mid: THREE.Color; low: THREE.Color; sun: THREE.Color }
/** Something on the horizon, painted into a texture: colour (square root, over 1.5) and coverage, by angle around -z and by height. */
export interface Horizon { texture: THREE.Texture; halfAngle: number; from: number; height: number }

const SKY = /* glsl */ `
uniform vec3 uTop,uMid,uLow,uSunC,uSun; uniform sampler2D uClouds; uniform float uDrift;
vec3 skyAt(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uLow,uMid,smoothstep(0.,.2,y)); c=mix(c,uTop,smoothstep(.1,.62,y));
  float sd=max(dot(d,uSun),0.); c+=uSunC*(pow(sd,7.)*.2+pow(sd,48.)*.4);
  vec2 k=texture2D(uClouds,vec2(atan(d.z,d.x)*.15915494+.5+uDrift,y)).rg; vec3 lit=mix(uMid*.62+.05,uSunC*1.28,k.g);
  return mix(c,mix(uLow,lit,smoothstep(0.,.2,y)),k.r*smoothstep(.004,.08,y)); }`;

/** The program of a job that is drawn in slices, kept until the last of them. */
let begun: { r: THREE.WebGLRenderer; m: THREE.ShaderMaterial } | undefined;
/** Draws a full-target quad once with a throwaway shader. `part` limits it to a slice, so a long job can be spread over frames. */
export function paint(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, fragmentShader: string, uniforms: Record<string, { value: unknown }> = {}, part: [number, number] = [0, 1]) {
  const again = begun?.r === r && begun.m.fragmentShader === fragmentShader;
  const m = again ? begun!.m : new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, fragmentShader, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }" });
  if (!again) begun?.m.dispose();
  begun = part[1] < 1 ? { r, m } : undefined;
  const g = new THREE.PlaneGeometry(2, 2);
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(g, m));
  const auto = r.autoClear;
  r.autoClear = false;
  target.scissorTest = true;
  target.scissor.set(Math.floor(part[0] * target.width), 0, Math.ceil((part[1] - part[0]) * target.width), target.height);
  r.setRenderTarget(target);
  r.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
  r.setRenderTarget(null);
  target.scissorTest = false;
  r.autoClear = auto;
  if (!begun) m.dispose();
  g.dispose();
}

/** Sky with heaped clouds. They are drawn once into a small texture by `bake`, then only looked up. */
export function cloudSky(air: SkyColors, sun: THREE.Vector3, width: number, o: { heap?: number; horizon?: Horizon; photo?: { uniforms: Record<string, { value: unknown }>; head: string } } = {}) {
  const clouds = new THREE.WebGLRenderTarget(width, width / 4, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  const uniforms = {
    uTop: { value: air.top }, uMid: { value: air.mid }, uLow: { value: air.low }, uSunC: { value: air.sun }, uSun: { value: sun }, uClouds: { value: clouds.texture }, uDrift: { value: 0 },
  };
  const h = o.horizon;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: h ? { ...uniforms, uLand: { value: h.texture }, uLandA: { value: new THREE.Vector3(h.halfAngle, h.from, h.height) }, ...o.photo?.uniforms } : uniforms,
      vertexShader: "varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }",
      fragmentShader: `varying vec3 vD; ${SKY} ${h ? "uniform sampler2D uLand; uniform vec3 uLandA;" : ""} ${o.photo?.head ?? ""}
        void main(){ vec3 d=normalize(vD); ${o.photo ? "vec4 ph=skyPhoto(d); if(ph.a>.995){ gl_FragColor=vec4(ph.rgb,1.); return; }" : ""} vec3 c=skyAt(d); float s=dot(d,uSun); c+=uSunC*smoothstep(.99885,.9992,s)*7.;
          ${h ? "vec2 q=vec2(atan(d.x,-d.z)/uLandA.x*.5+.5,(d.y-uLandA.y)/uLandA.z); if(q.y<1.){ vec4 l=texture2D(uLand,vec2(clamp(q.x,.001,.999),max(q.y,.002))); c=mix(c,l.rgb*l.rgb*1.5,l.a); }" : ""}
          ${o.photo ? "c=mix(c,ph.rgb,ph.a);" : ""} gl_FragColor=vec4(c,1.); }`,
    }),
  );
  // After everything solid, so only visible sky is shaded.
  dome.renderOrder = 10;
  dome.frustumCulled = false;
  const heap = (o.heap ?? 0.505).toFixed(3);
  const bake = (r: THREE.WebGLRenderer) => paint(r, clouds, /* glsl */ `
    varying vec2 vUv; uniform vec3 uSun;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+7.3; a*=.5; } return s; }
    void main(){ float az=(vUv.x-.5)*6.2831853, y=vUv.y, r=sqrt(max(0.,1.-y*y)); vec3 d=vec3(cos(az)*r,y,sin(az)*r);
      vec2 q=d.xz/(d.y+.3)*1.6+vec2(4.3,1.2); vec2 w=vec2(fbm(q*1.1+3.),fbm(q*1.1+31.))-.5; float a=fbm(q+w*.8), a2=fbm(q*2.7+w*1.6+9.), dn=a*.78+a2*.22;
      float b=fbm(q+w*.8+uSun.xz*.13)*.78+a2*.22; float k=smoothstep(${heap},${heap}+.095,dn), th=smoothstep(.5,.78,dn);
      gl_FragColor=vec4(k,clamp(.7+(dn-b)*4.4-th*.34,0.,1.),0.,1.); }`, { uSun: { value: sun } });
  return { dome, bake, uniforms, glsl: SKY, drift: uniforms.uDrift, dispose: () => clouds.dispose() };
}
