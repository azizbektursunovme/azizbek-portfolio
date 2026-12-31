import * as THREE from "three";
import { starShape } from "./parts";
import { clamp, lerp, smooth } from "./util";

/*
 * The way from one world into the next: a star of eight points opens in the
 * gate ahead, inside glowing outlines that turn against each other, and grows
 * past the edges of the picture. What is in it is the next world itself.
 * Drawn over the finished scene, in coordinates of the picture: 1 is half its height.
 */
/** A star reaches this far in at its corners; a picture whose corners lie nearer is covered by it. */
const INNER = 0.765;
/** From here on nothing of the old world is left to be seen. */
export const COVERED = 0.95;

export interface Opening { k: number; x: number; y: number; r: number; full: boolean }

/** `k` 0..1: how far along. `gate`: how large the gate itself is seen, and where. `aspect`: width to height of the picture. */
export function opening(k: number, gate: { x: number; y: number; r: number }, aspect: number): Opening {
  const mid = smooth(0.2, 0.75, k), x = lerp(gate.x, 0, mid), y = lerp(gate.y, 0, mid);
  const corner = Math.hypot(aspect + Math.abs(x), 1 + Math.abs(y));
  const r = clamp(gate.r, 0.1, 0.42) * (1 - Math.pow(1 - clamp(k / 0.3), 3)) + ((corner / INNER) * 1.04) * Math.pow(smooth(0.26, COVERED, k), 2.2);
  return { k, x, y, r, full: r * INNER > corner };
}
/** The next world is seen from a little nearer at first, and as it is at the end. */
export const zoom = (k: number) => 1.5 - 0.5 * smooth(0.1, COVERED, k);

export class Crossing {
  readonly group = new THREE.Group();
  private u = {
    uNext: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) },
    uAt: { value: new THREE.Vector2() }, uR: { value: 0 }, uA: { value: 0 }, uK: { value: 0 }, uAspect: { value: 1 },
  };
  constructor() {
    const pane = new THREE.Mesh(new THREE.ShapeGeometry(starShape(1)), new THREE.ShaderMaterial({
      uniforms: this.u, fog: false, side: THREE.DoubleSide,
      vertexShader: "uniform vec2 uAt; uniform float uR,uA,uAspect; void main(){ float c=cos(uA),s=sin(uA); vec2 p=uAt+mat2(c,s,-s,c)*position.xy*uR; gl_Position=vec4(p.x/uAspect,p.y,-.9999,1.); }",
      fragmentShader: "uniform sampler2D uNext; uniform vec2 uRes; void main(){ gl_FragColor=vec4(texture2D(uNext,gl_FragCoord.xy/uRes).rgb,1.); }",
    }));
    // First of all: what it hides is then never shaded.
    pane.renderOrder = -100;
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, fog: false, transparent: true, depthTest: false, depthWrite: false,
      // Light on top, and what lies round the star darker by the alpha.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
      vertexShader: "varying vec2 vP; uniform float uAspect; void main(){ vP=position.xy*vec2(uAspect,1.); gl_Position=vec4(position.xy,-.9999,1.); }",
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform vec2 uAt; uniform float uR,uA,uK;
        // Distance to the outline of a star that reaches out to r; below zero inside.
        float star(float l,float at,float r,float a){ float t=mod(at-a,.785398); t=min(t,.785398-t); return l*cos(.785398-t)-r*.707107; }
        void main(){
          vec2 p=vP-uAt; float px=fwidth(vP.y), in_=smoothstep(0.,.12,uK), l=length(p), at=atan(p.y,p.x), d=star(l,at,uR,uA);
          float w=.007+uR*.009, core=1.-smoothstep(w,w+px*1.5,abs(d));
          vec3 c=vec3(1.25,1.02,.96)*core+vec3(1.05,.06,.04)*exp(-abs(d)/(w*2.6));
          c+=vec3(.42,.02,.013)*exp(-max(d,0.)/(.04+uR*.14))*step(0.,d);
          float d1=abs(star(l,at,uR*1.1+.025,uA)), d2=abs(star(l,at,uR*1.24+.05,-uA)), d3=abs(star(l,at,uR*1.42+.08,uA*1.6+.2));
          c+=vec3(1.2,.1,.07)*(1.-smoothstep(.0035,.0035+px*1.5,d1))+vec3(.95,.14,.11)*(1.-smoothstep(.0022,.0022+px*1.5,d2))*.85+vec3(.9,.25,.2)*(1.-smoothstep(.0014,.0014+px*1.5,d3))*.6;
          gl_FragColor=vec4(c*in_,mix(1.,1.-.55*smoothstep(0.,.4,uK),step(0.,d))); }`,
    }));
    rays.renderOrder = 100;
    for (const m of [pane, rays]) { m.frustumCulled = false; this.group.add(m); }
  }
  /** `calm`: nothing turns. */
  set(o: Opening, aspect: number, calm: boolean) {
    const { u } = this;
    u.uAt.value.set(o.x, o.y);
    u.uR.value = o.r;
    u.uK.value = o.k;
    u.uA.value = calm ? 0 : 2 * Math.pow(1 - clamp(o.k / COVERED), 2);
    u.uAspect.value = aspect;
  }
  picture(t: THREE.Texture, w: number, h: number) { this.u.uNext.value = t; this.u.uRes.value.set(w, h); }
  dispose() { for (const m of this.group.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
