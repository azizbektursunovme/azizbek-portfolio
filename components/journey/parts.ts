import * as THREE from "three";
import { rng } from "./util";

/* Shared set pieces: sky dome, drifting particles and the see-through portal surface. */

export interface SkyOpts {
  top: string;
  mid: string;
  low: string;
  sunColor: string;
  sun: THREE.Vector3;
  sunSize: number;
  square?: boolean;
  clouds?: number;
  /** Bright midday sky with heaped white clouds. */
  day?: boolean;
}

export function makeSky(o: SkyOpts) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(o.top) }, uMid: { value: new THREE.Color(o.mid) }, uLow: { value: new THREE.Color(o.low) },
      uSunC: { value: new THREE.Color(o.sunColor) }, uSun: { value: o.sun.clone().normalize() }, uSize: { value: o.sunSize },
      uSquare: { value: o.square ? 1 : 0 }, uClouds: { value: o.clouds ?? 0 }, uTime: { value: 0 }, uDay: { value: o.day ? 1 : 0 },
    },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uTop,uMid,uLow,uSunC,uSun; uniform float uSize,uSquare,uClouds,uTime,uDay;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+7.3; a*=.5; } return s; }
      void main(){
        vec3 d=normalize(vD); float y=max(d.y,0.);
        vec3 c=mix(uLow,uMid,smoothstep(0.,.22,y)); c=mix(c,uTop,smoothstep(.14,.75,y));
        float sd=max(dot(d,uSun),0.);
        c+=uSunC*(pow(sd,6.)*.22+pow(sd,40.)*.35)*(1.-.6*uDay);
        if(uDay>.5&&d.y>.005){
          vec2 q=d.xz/(d.y+.3)*1.75+vec2(uTime*.004,uTime*.0015); vec2 w=vec2(fbm(q*1.1+3.),fbm(q*1.1+31.))-.5;
          float a=fbm(q+w*.75), a2=fbm(q*2.7+w*1.6+9.); float dn=a*.8+a2*.2;
          vec2 ls=uSun.xz*.13; float b=fbm(q+w*.75+ls)*.8+a2*.2;
          float k=smoothstep(.6-uClouds*.26,.68-uClouds*.2,dn); float th=smoothstep(.5,.78,dn);
          float li=clamp(.72+(dn-b)*4.2-th*.32,0.,1.); vec3 lit=mix(vec3(.5,.58,.68),vec3(1.32,1.3,1.26),li);
          c=mix(c,mix(lit,uLow,1.-smoothstep(0.,.2,d.y)),k*smoothstep(.005,.09,d.y));
        } else if(uClouds>0.&&d.y>.01){
          vec2 q=d.xz/(d.y+.16)*1.25+vec2(uTime*.006,0.);
          float a=fbm(q), b=fbm(q+uSun.xz*.16);
          float k=smoothstep(.56-uClouds*.34,.86-uClouds*.2,a);
          vec3 lit=mix(uMid*.72,uSunC*1.05+.12,clamp((a-b)*3.6+.42+sd*.35,0.,1.));
          c=mix(c,lit,k*.92*smoothstep(.01,.12,d.y));
        }
        vec3 r=normalize(cross(vec3(0,1,0),uSun)), u=cross(uSun,r);
        vec2 p=vec2(dot(d,r),dot(d,u))/uSize; float disc=uSquare>.5?max(abs(p.x),abs(p.y)):length(p);
        if(dot(d,uSun)>0.) c+=uSunC*(1.-smoothstep(.94,1.,disc))*(uSquare>.5?9.:7.);
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), m);
  // Last of the solid things: only the sky that is really visible gets shaded.
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Particles that wrap around the camera, so a few hundred fill the whole world. */
export function makeMotes(o: {
  count: number; box: THREE.Vector3; size: number; color: string; color2?: string; fall: THREE.Vector3; sway: number; soft?: boolean; additive?: boolean; opacity?: number;
}) {
  const r = rng(5);
  const p = new Float32Array(o.count * 3);
  const s = new Float32Array(o.count);
  for (let i = 0; i < o.count; i++) {
    p.set([r() * o.box.x, r() * o.box.y, r() * o.box.z], i * 3);
    s[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("seed", new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uCam: { value: new THREE.Vector3() }, uBox: { value: o.box }, uTime: { value: 0 }, uSize: { value: o.size }, uScale: { value: 900 },
      uC: { value: new THREE.Color(o.color) }, uC2: { value: new THREE.Color(o.color2 ?? o.color) }, uFall: { value: o.fall }, uSway: { value: o.sway },
      uSoft: { value: o.soft ? 1 : 0 }, uA: { value: o.opacity ?? 1 },
    },
    vertexShader: /* glsl */ `
      attribute float seed; uniform vec3 uCam,uBox,uFall; uniform float uTime,uSize,uScale,uSway; varying float vS; varying float vA; varying float vR;
      void main(){
        vec3 p=position+uFall*uTime*(.6+seed*.8);
        p+=uSway*vec3(sin(uTime*(.5+seed)+seed*40.),.4*sin(uTime*.7+seed*90.),cos(uTime*(.4+seed*.7)+seed*17.));
        p=mod(p-uCam+uBox*.5,uBox)-uBox*.5; float e=1.-smoothstep(.36,.5,max(abs(p.x/uBox.x),abs(p.z/uBox.z)));
        vec4 mv=viewMatrix*vec4(p+uCam,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=min(uSize*(.5+seed)*uScale/-mv.z,uScale*.06); vS=seed; vA=e*smoothstep(.4,1.6,-mv.z); vR=uTime*(1.+seed*2.)+seed*20.;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uC,uC2; uniform float uSoft,uA; varying float vS,vA,vR;
      void main(){ vec2 q=gl_PointCoord-.5; float a;
        if(uSoft>.5) a=smoothstep(.5,.0,length(q)); else { float c=cos(vR),s=sin(vR); q=mat2(c,s,-s,c)*q; q.x*=1.+abs(sin(vR*.7))*1.6; a=step(max(abs(q.x),abs(q.y)),.34); }
        if(a*vA<.01) discard; gl_FragColor=vec4(mix(uC,uC2,fract(vS*7.)),a*vA*uA); }`,
  });
  const pts = new THREE.Points(g, m);
  // The same size on the screen whatever resolution the scene is drawn at.
  pts.onBeforeRender = (r) => { m.uniforms.uScale.value = (r.getRenderTarget()?.height ?? 1000) * 0.87; };
  pts.frustumCulled = false;
  return pts;
}

/**
 * The portal surface samples the next world, rendered with the same lens, in
 * screen space. That makes it a real window: step through and nothing jumps.
 */
export function makePortalSurface(w: number, h: number, style: 0 | 1 | 2) {
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uNext: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uOpen: { value: 0 },
      uA: { value: new THREE.Color(style ? "#bfe6ff" : "#1fb8ac") }, uB: { value: new THREE.Color(style ? "#ffffff" : "#ffc46a") }, uStyle: { value: style },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uNext; uniform vec2 uRes; uniform float uTime,uOpen,uStyle; uniform vec3 uA,uB;
      // Without a sine: on phones with a coarse one the static would turn into stripes after a few minutes.
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 c=vUv-.5; float edge=max(abs(c.x),abs(c.y))*2.;
        // A lit star that clears from the middle.
        if(uStyle>1.5){ float r=length(c)*2.; float k=smoothstep(r-.16,r+.02,uOpen*1.2); vec3 g=uA*(.4+1.1*(1.-r))+uB*pow(max(1.-r,0.),2.)*1.5; gl_FragColor=vec4(mix(g,texture2D(uNext,gl_FragCoord.xy/uRes).rgb,k)+uB*k*(1.-k)*2.6,1.); return; }
        if(uStyle<.5){
          vec2 g=floor(vUv*vec2(32.,40.))/vec2(32.,40.);
          float a=atan(g.y-.5,g.x-.5+1e-4), r=length((g-.5)*vec2(1.,1.15));
          float sw=n(vec2(a*2.6+r*9.-uTime*.9,r*6.+uTime*.5))*.6+n(g*9.+uTime*vec2(.3,-.7))*.4;
          float veil=smoothstep(uOpen*.95,uOpen*.95+.22,r+sw*.3);
          vec2 s=gl_FragCoord.xy/uRes+(sw-.5)*.05*(1.-uOpen);
          vec3 nx=texture2D(uNext,s).rgb;
          vec3 v=mix(uA*.35,uA*1.5,sw)+uB*pow(sw,4.)*2.2;
          vec3 col=mix(nx,v,veil);
          float rim=smoothstep(uOpen*.95-.03,uOpen*.95+.08,r+sw*.3)*(1.-veil);
          col+=(uA+uB)*rim*2.4; gl_FragColor=vec4(col,1.);
        } else {
          vec2 s=gl_FragCoord.xy/uRes; float ln=.5+.5*sin(vUv.y*520.); float tm=mod(uTime,25.), st=h(floor(vUv*vec2(200.,150.))+floor(tm*22.));
          float roll=smoothstep(.0,.08,abs(fract(vUv.y+uTime*.12)-.5)-.02);
          vec3 nx=texture2D(uNext,s+vec2((h(vec2(floor(vUv.y*60.),floor(tm*15.)))-.5)*.02*(1.-uOpen),0.)).rgb;
          vec3 v=vec3(st)*uA*1.25; vec3 col=mix(v,nx,smoothstep(0.,1.,uOpen)); col*=mix(.7+.3*ln,1.,smoothstep(.75,1.,uOpen)); col*=mix(.8+.2*roll,1.,uOpen);
          col*=1.-smoothstep(.86,1.02,edge)*.8*(1.-uOpen); gl_FragColor=vec4(col,1.);
        }
      }`,
  });
  const mesh = new THREE.Mesh(style ? new THREE.PlaneGeometry(w, h) : new THREE.CircleGeometry(w / 2, 48), m);
  // Drawn first: whatever the opening hides is then never shaded.
  mesh.renderOrder = -20;
  return mesh as unknown as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
}
