import * as THREE from "three";
import { mast } from "./cityParts";
import type { Horizon } from "./nature";
import { ungrade } from "./photo";
import { forget, grab } from "./screens";
import type { Grade } from "./util";

/** What one sees out of the window: pictures, with the drawn views standing in until they are there. */
export class Views {
  private gone = new AbortController();
  private asked = false;
  private night = false;
  private none = Object.assign(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), { needsUpdate: true });
  readonly uniforms = {
    uCityDay: { value: this.none as THREE.Texture }, uCityDusk: { value: this.none as THREE.Texture },
    /** y: 1 once the picture of the city is up. */
    uHave: { value: new THREE.Vector2() },
    /** How much of the evening's own picture has faded in; before it comes, the day's in blue light stands in for it. */
    uEve: { value: 0 },
  };
  readonly glsl: string;
  constructor(g: Grade, private small: boolean) {
    this.glsl = `${ungrade(g)} uniform sampler2D uCityDay,uCityDusk; uniform vec2 uHave; uniform float uEve; vec3 shown(vec3 c){ return ungrade(pow(c,vec3(1./2.2))); }`;
  }
  /** `day` 0..1: the evening's picture is only fetched once the lamp has been lit. */
  load(day: number, dt: number) {
    const u = this.uniforms;
    if (u.uCityDusk.value !== this.none) u.uEve.value = Math.min(1, u.uEve.value + dt / 1.2);
    if (this.asked && (this.night || day >= 0.99)) return;
    const get = (name: string, put: (t: THREE.Texture) => void) => grab(this, `/journey/room/${name}${this.small ? "-s" : ""}.webp`, this.gone.signal, (t) => { t.generateMipmaps = true; put(t); });
    if (!this.asked) {
      this.asked = true;
      get("city-day", (t) => {
        t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
        u.uCityDay.value = t;
        u.uHave.value.y = 1;
      });
    }
    if (this.night || day >= 0.99) return;
    this.night = true;
    get("city-dusk", (t) => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; u.uCityDusk.value = t; });
  }
  dispose() {
    this.gone.abort();
    forget(this);
    for (const k of ["uCityDay", "uCityDusk"] as const) if (this.uniforms[k].value !== this.none) this.uniforms[k].value.dispose();
    this.none.dispose();
  }
}

const COMMON = /* glsl */ `
  uniform float uDay;
  float h1(float x){ return fract(sin(x*91.17)*43758.55); }
  float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
  vec3 haze(){ return mix(vec3(.12,.085,.14),vec3(.86,.72,.54),uDay); }
  // Block k of 0 (far) to 3 (near) at azimuth a: its number, where across it we are, how high it reaches.
  vec3 row(float k, float a){ float s=a*mix(34.,11.,k/3.)+k*17.3, id=floor(s); float top=mix(.004,-.15,k/3.)+(h1(id+k*31.)-.4)*mix(.05,.13,k/3.); if(h1(id*1.7+k)<.2) top-=.06; return vec3(id,fract(s),top); }
  float trees(float a){ return -.19+.04*n1(a*38.)+.02*n1(a*120.); }`;

/** What the window looks out on: the city below, the mast, the range behind it. By day and after sunset. */
export function outlook(h: Horizon, uDay: { value: number }, views: Views) {
  const out = new THREE.Group();
  const back = new THREE.Mesh(
    // All the way round: from beside the window the visitor looks out sideways.
    new THREE.SphereGeometry(58, 32, 16),
    new THREE.ShaderMaterial({
      depthWrite: false, fog: false, side: THREE.BackSide,
      uniforms: { uDay, uLand: { value: h.texture }, uLandA: { value: new THREE.Vector3(h.halfAngle, h.from, h.height) }, ...views.uniforms },
      vertexShader: "varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform sampler2D uLand; uniform vec3 uLandA; ${COMMON} ${views.glsl}
        void main(){
          vec3 d=normalize(vP-cameraPosition); float a=atan(d.x,-d.z), y=d.y;
          // The picture is wrapped around the window; past its edges it goes on mirrored. Far as the city is, it moves a little with a step to the side.
          if(uHave.y>.5){ vec2 q=vec2(.5+(a+cameraPosition.x*.02)/1.3,.555+(y/max(length(d.xz),.05)-(cameraPosition.y-1.64)*.02)*1.367); q.y=min(q.y,.995); vec2 k=vec2(q.x,1.-q.y);
            vec3 lit=texture2D(uCityDay,k).rgb, day=pow(lit,vec3(1.28)), dusk=mix(lit*vec3(.08,.2,.45),texture2D(uCityDusk,k).rgb,smoothstep(0.,1.,uEve)); gl_FragColor=vec4(shown(mix(dusk,day,uDay)),1.); return; }
          vec3 day=mix(vec3(1.2,.9,.58),vec3(.42,.62,.9),smoothstep(-.02,.4,y)); day+=vec3(.9,.5,.16)*exp(-length(vec2(a+.5,y-.4))*3.4);
          float cl=n1(a*7.+3.)*.5+n1(a*17.+y*30.)*.3+n1(y*70.+a*5.)*.2; day=mix(day,vec3(1.3,1.02,.76),smoothstep(.5,.75,cl)*smoothstep(.06,.2,y)*.55);
          vec3 dusk=mix(vec3(.95,.34,.15),vec3(.05,.085,.2),smoothstep(-.02,.26,y)); dusk=mix(dusk,vec3(.018,.03,.085),smoothstep(.2,.6,y));
          vec3 c=mix(dusk,day,uDay);
          // Seen from up here the range sits lower than it does from the avenue.
          vec2 q=vec2(a*1.3/uLandA.x*.5+.5,(y*1.7-uLandA.y+.02)/uLandA.z);
          if(q.y<1.){ vec4 l=texture2D(uLand,vec2(q.x,max(q.y,.002))); vec3 r=l.rgb*l.rgb*1.5; r=mix(r*vec3(.09,.11,.21)+vec3(.05,.03,.05),r*vec3(1.05,.86,.68)+vec3(.09,.06,.025),uDay); c=mix(c,r,l.a*smoothstep(1.1,.98,abs(a))); }
          for(int i=0;i<4;i++){ float k=float(i); vec3 b=row(k,a); if(y<b.z&&b.y>.04){
            // The sun is behind them, so the sides we see are in shade; a lit edge gives them body.
            vec3 wall=mix(vec3(.17,.145,.135),vec3(.27,.22,.185),h1(b.x+5.)); float edge=smoothstep(.16,.04,b.y); wall=mix(wall,vec3(.95,.62,.34),edge*.8); wall=mix(wall,vec3(.7,.5,.32),smoothstep(.0025,.0,b.z-y)*.7);
            vec2 g=vec2(b.y*mix(9.,15.,h1(b.x+9.)),(b.z-y)*mix(230.,80.,k/3.)); vec2 cell=floor(g), w=fract(g); float win=step(.22,w.x)*step(w.x,.78)*step(.28,w.y)*step(w.y,.78)*step(1.,g.y)*step(.2,b.y);
            float glint=step(.93,h1(cell.x*3.1+cell.y*7.7+b.x*13.));
            vec3 o=mix(mix(vec3(.3,.25,.22),vec3(.42,.35,.29),h1(b.x+5.))*vec3(.05,.06,.12)+vec3(1.7,.92,.4)*win*step(.6,h1(cell.x*3.1+cell.y*7.7+b.x*13.)),mix(wall,mix(vec3(.07,.075,.085),vec3(1.5,1.1,.65),glint),win*.8),uDay);
            c=mix(o,haze()*mix(.6,.82,uDay),mix(.46,.02,k/3.)); } }
          if(y<trees(a)){ vec3 g=mix(vec3(.06,.085,.025),vec3(.27,.29,.075),n1(a*260.+y*40.)*n1(y*170.+a*30.)*1.6); g+=vec3(.5,.36,.12)*smoothstep(.012,.0,trees(a)-y); c=mix(g*vec3(.05,.06,.1),g,uDay)+haze()*.05*uDay; }
          gl_FragColor=vec4(c,1.); }`,
    }),
  );
  const spire = new THREE.Mesh(
    mast().scale(0.092, 0.092, 0.092).translate(-9.4, -4.6, -52),
    new THREE.ShaderMaterial({
      fog: false, uniforms: { uDay, uHave: views.uniforms.uHave },
      vertexShader: "varying vec3 vP,vN; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: `varying vec3 vP,vN; uniform vec2 uHave; ${COMMON} void main(){ if(uHave.y>.5) discard; vec3 d=normalize(vP-cameraPosition); float a=atan(d.x,-d.z);
        if(d.y<trees(a)) discard; for(int i=1;i<4;i++){ vec3 b=row(float(i),a); if(d.y<b.z&&b.y>.04) discard; }
        float l=max(dot(normalize(vN),normalize(vec3(-.8,.3,-.35))),0.); vec3 c=mix(vec3(.05,.05,.075),vec3(.36,.33,.32)+vec3(1.2,.78,.42)*l,uDay); c=mix(c,haze(),.3); float t=(vP.y+4.6)/13.8; c+=vec3(3.,.3,.12)*(1.-uDay)*smoothstep(.012,.0,abs(fract(t*5.)-.5)*.1)*step(.4,t); gl_FragColor=vec4(c,1.); }`,
    }),
  );
  back.renderOrder = 10;
  back.frustumCulled = spire.frustumCulled = false;
  out.add(back, spire);
  return out;
}

/** Dust lit by the sun on its way from the window to the floor. */
export function shafts(w: number, y0: number, y1: number, z: number, sun: THREE.Vector3, uDay: { value: number }, time: { value: number }) {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = 11, L = 6;
  for (let i = 0; i < N; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / N, o = i * 4;
    for (const [y, l] of [[y0, 0], [y1, 0], [y0, L], [y1, L]]) { pos.push(x - sun.x * l, y - sun.y * l, z - sun.z * l); uv.push((y - y0) / (y1 - y0), l / L); }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)).setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uDay, uT: time },
    vertexShader: "varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform float uDay,uT; float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),b=mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y); return mix(a,b,f.z); }
      void main(){ if(vP.y<.0) discard; float e=smoothstep(0.,.12,vUv.x)*smoothstep(1.,.88,vUv.x)*(1.-smoothstep(.2,1.,vUv.y))*smoothstep(0.,.06,vUv.y); float a=.35+.9*n(vP*1.7+vec3(uT*.05,-uT*.03,uT*.04)); float near=smoothstep(.2,1.4,length(vP-cameraPosition));
        gl_FragColor=vec4(vec3(1.,.72,.42)*e*a*near*.013*uDay,1.); }`,
  }));
  m.renderOrder = 12;
  return m;
}

/** The star the visitor came through: beyond it the corridor of red lines goes back the way they came. */
export function starDoor(shape: THREE.Shape, time: { value: number }, g: Grade) {
  return new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.ShaderMaterial({
      uniforms: { uT: time },
      vertexShader: "varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: `varying vec3 vP; uniform float uT; ${ungrade(g)} float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        // Where the look through the star meets the four walls of a corridor that turns as it goes: found in a few steps, each with the walls as they lean there.
        void main(){ vec3 d=normalize(vP-cameraPosition); d.z=max(d.z,.05); vec2 o=vP.xy-vec2(0.,1.64); float z=6.; vec2 p=o;
          for(int i=0;i<5;i++){ float a=z*.05, c=cos(a), s=sin(a); mat2 m=mat2(c,-s,s,c); p=m*o; vec2 e=m*(d.xy/d.z)+vec2(1e-4), t=(sign(e)*2.6-p)/e; float n=clamp(min(t.x,t.y),0.,90.); z=mix(z,n,.75); }
          float a=z*.05, c=cos(a), s=sin(a); vec2 q=mat2(c,-s,s,c)*(o+d.xy/d.z*z); bool side=abs(q.x)>abs(q.y);
          vec2 g=vec2((side?q.y:q.x)*1.2,z*1.2), w=max(fwidth(g),1e-4); w=min(w,vec2(.5)); vec2 l=(1.-smoothstep(vec2(.4),vec2(1.5),abs(fract(g-.5)-.5)/w))*(1.-smoothstep(vec2(.22),vec2(.5),w));
          float far=exp(-z*.05), wave=exp(-pow((z-mod(uT*13.,72.))*.4,2.)), r=h(floor(g)+(side?3.:11.)+step(0.,side?q.x:q.y)*7.);
          vec3 k=vec3(.055,.045,.045)+vec3(.86,.14,.12)*max(l.x,l.y)*(.6+.6*wave)*far+vec3(.55,.08,.07)*smoothstep(.955,1.,r)*far+vec3(.25,.03,.025)*wave*far*.4;
          gl_FragColor=vec4(ungrade(k),1.); }`,
    }),
  );
}
