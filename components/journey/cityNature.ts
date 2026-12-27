import * as THREE from "three";
import { paint, type Horizon, type LeafLook } from "./nature";

/* The avenue's daylight, its leaves and the mountains behind it. */

const c = (h: string) => new THREE.Color(h);
/** Late-morning light; it takes over where the valley's green half ends. */
export const DAY = {
  top: c("#2f74bd"), mid: c("#8cbfe6"), low: c("#dbe9ee"), sun: c("#fff0d0"), fog: c("#bcd0d6"), hemi: c("#d3e6f5"), bounce: c("#8a8f74"),
};

export const cityLook = (sun: THREE.Vector3, sway: number): LeafLook => ({
  key: "city", sun, sunColor: DAY.sun, hemi: DAY.hemi, bounce: DAY.bounce, power: [1.42, 1.15, 0.92], sway,
  head: "float zoneAt(vec3 p){ return 0.; }",
  // The painted leaf is a fresh green; dust and season take some of it away.
  tone: "float L=dot(leaf.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=mix(vec3(L)*vec3(1.12,1.04,.72),leaf.rgb,.66)*mix(vec3(.62,.7,.62),vec3(1.5,1.4,1.06),tint);",
  through: "vec3(.86,.86,.4)",
});

/**
 * The Chimgan range stands behind Tashkent on a clear day. It is far enough
 * never to shift as the visitor walks, so it is marched once into a strip of
 * texture and then costs the sky one lookup, on phones too.
 */
export function mountains(width: number) {
  // Lit from the visitor's left shoulder rather than by the avenue's own sun:
  // against the light every ridge would be one flat shape.
  const sun = new THREE.Vector3(-0.78, 0.5, 0.36).normalize();
  const target = new THREE.WebGLRenderTarget(width, width / 6, { depthBuffer: false });
  const horizon: Horizon = { texture: target.texture, halfAngle: 1.45, from: -0.02, height: 0.46 };
  const frag = /* glsl */ `
    varying vec2 vUv; uniform vec3 uSun;
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    // Value noise with its slope.
    vec3 nd(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.); float a=h(i),b=h(i+vec2(1,0)),c=h(i+vec2(0,1)),d=h(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
    const mat2 R=mat2(.8,-.6,.6,.8);
    float fbm(vec2 p,int k){ float s=0.,a=.5; for(int i=0;i<k;i++){ s+=a*nd(p).x; p=R*p*2.02+3.7; a*=.5; } return s; }
    // Steep ground keeps less of the finer detail, as if water had carried it off: sharp crests, smooth gullies.
    float worn(vec2 p,int k){ float s=0.,a=1.; vec2 d=vec2(0.); for(int i=0;i<k;i++){ vec3 n=nd(p); d+=n.yz; s+=a*n.x/(1.+dot(d,d)); a*=.5; p=R*p*2.; } return s; }
    // Kilometres: x across, y away from the city.
    float land(vec2 p,int k){ float far=smoothstep(10.,17.,p.y)*(1.-smoothstep(25.,34.,p.y)), hill=smoothstep(5.,8.5,p.y)*(1.-smoothstep(10.5,15.,p.y));
      float peak=1.05+.5*exp(-(p.x+1.9)*(p.x+1.9)/11.56)+.34*exp(-(p.x-4.6)*(p.x-4.6)/6.76);
      return far*peak*(.5+4.1*worn(p*.15+vec2(3.05,7.1),k))+hill*(.1+1.15*worn(p*.24+11.,k)); }
    void main(){
      float az=(vUv.x-.5)*2.9-.13, y=-.02+vUv.y*.46; float r=sqrt(max(0.,1.-y*y)); vec2 dir=vec2(sin(az),cos(az)); float slope=y/r;
      // Strides as long as the clearance over the ground allows.
      float t=5.,last=5.; bool hit=false; for(int i=0;i<140;i++){ float gap=slope*t-land(dir*t,5); if(gap<0.){ hit=true; break; } last=t; t+=clamp(gap*.42,.02+.004*t,1.6); if(t>35.) break; }
      if(!hit){ gl_FragColor=vec4(0.); return; }
      for(int i=0;i<9;i++){ float m=.5*(last+t); if(land(dir*m,9)>slope*m) t=m; else last=m; }
      vec2 p=dir*t; float e=.008+.0011*t; float hc=land(p,10);
      // World -z is "away", so the second axis flips.
      vec3 N=normalize(vec3(land(p-vec2(e,0),10)-land(p+vec2(e,0),10),2.*e,land(p+vec2(0,e),10)-land(p-vec2(0,e),10)));
      float g=fbm(p*2.6,5), fine=fbm(p*15.,4);
      vec3 rock=mix(vec3(.19,.175,.165),vec3(.42,.38,.33),g*.5+fine*.6), grass=mix(vec3(.13,.15,.06),vec3(.3,.29,.14),fine), wood=mix(vec3(.035,.07,.035),vec3(.1,.14,.055),fine);
      vec3 col=mix(rock,grass,smoothstep(.62,.8,N.y+(g-.5)*.2)*(1.-smoothstep(1.7,2.7,hc))); col=mix(wood,col,smoothstep(.7,1.5,hc+(g-.5)*1.4));
      float snow=smoothstep(2.35,3.1,hc+(g-.5)*1.3)*smoothstep(.5,.72,N.y+(fine-.5)*.3+smoothstep(3.,4.2,hc)*.12); col=mix(col,vec3(.9,.94,1.),snow);
      float dif=max(dot(N,uSun),0.); col*=dif*vec3(1.75,1.58,1.3)+(.45+.55*N.y)*vec3(.2,.27,.4);
      // Air between here and there: bluer with height and distance, whiter near the ground.
      vec3 air=mix(vec3(.6,.72,.82),vec3(.4,.58,.84),smoothstep(0.,.18,y)); col=mix(col,air,1.-exp(-pow(t*.04,1.5)));
      col=mix(col,vec3(.7,.8,.86),(1.-smoothstep(-.01,.05,y))*.5);
      gl_FragColor=vec4(sqrt(clamp(col/1.5,0.,1.)),1.); }`;
  const parts = 8;
  return {
    horizon,
    bake: Array.from({ length: parts }, (_, i) => (r: THREE.WebGLRenderer) => paint(r, target, frag, { uSun: { value: sun } }, [i / parts, (i + 1) / parts])),
    dispose: () => target.dispose(),
  };
}
