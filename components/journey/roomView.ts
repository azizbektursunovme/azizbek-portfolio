import * as THREE from "three";
import { mast } from "./cityParts";
import type { Horizon } from "./nature";
import { ungrade } from "./photo";
import { forget, grab } from "./screens";
import { ahead } from "./traffic";
import { damp, type Grade } from "./util";

/** What one sees out of the window and back through the star: pictures, with the drawn views standing in until they are there. */
export class Views {
  private gone = new AbortController();
  private asked = false;
  private night = false;
  private none = Object.assign(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), { needsUpdate: true });
  readonly uniforms = {
    uStar: { value: this.none as THREE.Texture }, uCityDay: { value: this.none as THREE.Texture }, uCityDusk: { value: this.none as THREE.Texture },
    /** 1 once the pictures are up: star, city. */
    uHave: { value: new THREE.Vector2() },
    /** Daylight outside. It stays until the evening's picture is there. */
    uOut: { value: 1 },
  };
  readonly glsl: string;
  constructor(g: Grade, private small: boolean) {
    this.glsl = `${ungrade(g)} uniform sampler2D uStar,uCityDay,uCityDusk; uniform vec2 uHave; uniform float uOut; vec3 shown(vec3 c){ return ungrade(pow(c,vec3(1./2.2))); }`;
  }
  /** `day` 0..1: the evening's picture is only unpacked once the lamp has been lit. */
  load(day: number, dt: number) {
    const { uCityDay, uCityDusk, uOut } = this.uniforms;
    uOut.value = damp(uOut.value, uCityDusk.value === this.none || uCityDusk.value === uCityDay.value ? 1 : day, 3, dt);
    if (this.asked && (this.night || day >= 0.99)) return;
    const u = this.uniforms, get = (name: string, put: (t: THREE.Texture) => void) => grab(this, `/journey/room/${name}${this.small ? "-s" : ""}.webp`, this.gone.signal, (t) => { t.generateMipmaps = true; put(t); });
    if (!this.asked) {
      this.asked = true;
      get("star", (t) => { u.uStar.value = t; u.uHave.value.x = 1; });
      get("city-day", (t) => {
        t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
        u.uCityDay.value = t;
        // Until the evening's own is there.
        if (u.uCityDusk.value === this.none) u.uCityDusk.value = t;
        u.uHave.value.y = 1;
        // Behind everything else, so that it is at hand when the lamp is lit.
        void ahead([`/journey/room/city-dusk${this.small ? "-s" : ""}.webp`], this.gone.signal);
      });
    }
    if (this.night || day >= 0.99) return;
    this.night = true;
    get("city-dusk", (t) => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; u.uCityDusk.value = t; });
  }
  dispose() {
    this.gone.abort();
    forget(this);
    for (const k of ["uStar", "uCityDay", "uCityDusk"] as const) if (this.uniforms[k].value !== this.none) this.uniforms[k].value.dispose();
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
            vec3 day=pow(texture2D(uCityDay,k).rgb,vec3(1.28)), dusk=texture2D(uCityDusk,k).rgb; gl_FragColor=vec4(shown(mix(dusk,day,uOut)),1.); return; }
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

/** The star the visitor came through: beyond it glows the world behind the glass, with its floor of keys. */
export function starDoor(shape: THREE.Shape, uDay: { value: number }, time: { value: number }, views: Views) {
  return new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.ShaderMaterial({
      uniforms: { uDay, uT: time, ...views.uniforms },
      vertexShader: "varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: `varying vec3 vP; uniform float uDay,uT; ${views.glsl} float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        void main(){ vec3 d=normalize(vP-cameraPosition); d.z=max(d.z,.05); float y=d.y/length(d.xz);
          // The hall of televisions, as deep as it was: the picture was taken through a lens 66 degrees high.
          if(uHave.x>.5){ vec2 k=vec2(-d.x,d.y)/d.z/vec2(1.1545,.6494)*.5; k=clamp(k/(1.+.35*dot(k,k))+vec2(.5,.52),.004,.996); vec3 c=texture2D(uStar,vec2(k.x,1.-k.y)).rgb; gl_FragColor=vec4(shown(c)*(1.+.05*sin(uT*7.)*sin(uT*2.3)),1.); return; }
          vec3 c=mix(vec3(.3,.085,.085),vec3(.035,.014,.05),smoothstep(-.02,.4,y)); c+=vec3(.5,.2,.09)*exp(-abs(y)*8.)*.5;
          if(y<0.){ float k=(cameraPosition.y+.9)/max(-d.y,.02); vec2 p=vec2(vP.x,vP.z)+d.xz*k*.55; vec2 g=p*vec2(1.5,1.7); g.x+=step(1.,mod(g.y,2.))*.4; vec2 i=floor(g),f=abs(fract(g)-.5); float r=h(i); float cap=smoothstep(.47,.41,max(f.x,f.y)); float top=smoothstep(.4,.3,max(f.x,f.y));
            vec3 q=r<.45?vec3(.09,.06,.1):r<.6?vec3(.8,.75,.62):r<.72?vec3(.85,.28,.12):r<.84?vec3(.08,.5,.45):r<.93?vec3(.95,.62,.12):vec3(.75,.16,.38); vec3 keys=q*(.35+.65*top)*cap+vec3(.015,.008,.02); c=mix(keys,c,smoothstep(7.,46.,k)); }
          float s=step(.9975,h(floor(d.xy*160.)))*step(.12,y); c+=vec3(1.,.8,.6)*s*(.5+.5*sin(uT*2.+d.x*90.));
          gl_FragColor=vec4(c,1.); }`,
    }),
  );
}
