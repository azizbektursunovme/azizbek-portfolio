import * as THREE from "three";
import { asset, numbers } from "@/lib/asset";
import { SKIN_MEAN } from "./cityShots";
import { BOARD, FLIGHT, OUTSIDE } from "./flight";
import { ungrade } from "./photo";
import { screenOptions } from "./screens";
import { clamp, handOver, lent, lerp, smooth, type Building, type Frame, type Grade, type Later, type Pose, type World } from "./util";
import type { Quality } from "./quality";

/*
 * The end of the walk. A door in the workshop leads out onto an apron where a
 * small aeroplane waits: across the concrete, up its stairs, into a seat by the
 * window, off over the city, through a cloud and into the evening above it.
 *
 * Time passes by itself here. What makes it look real was worked out ahead of
 * time with a path tracer (scripts/jet): the light on the aeroplane and on the
 * ground around it, and all of the cabin as one picture seen from the seat, with
 * holes where its windows are. Behind them the world really moves: a runway,
 * then the picture of the city that the workshop looks out on, then the clouds.
 */
type T = { value: THREE.Texture };
/** Eye height on the apron, and the aeroplane's place on it: the foot of its stairs lies straight ahead of the door. */
const EYE = 1.64, AT = new THREE.Vector3(14.15, 2.36, -3.35), FOOT = 10.6, TOP = 12.9;
/** The square of ground whose light is known: x and z of its corner, and its size. */
const LIT = [AT.x - 13, AT.z - 6, 26, 28] as const;
const SUN = new THREE.Vector3(0.34, 0.115, -0.93).normalize();
/** The seat's view: straight ahead of it is the picture's middle, `SIDE` is to its right. */
const AHEAD = new THREE.Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2), SIDE = new THREE.Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2);
/** How light is written into the pictures of it. */
const RANGE = "2.6";

/** When it happens, in seconds. */
const ROLL = 8.6, LIFT = 12.1, CLOUD = [14.2, 15.5, 16.6] as const;

const NOISE = /* glsl */ `
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }`;

/** The evening above the clouds. What part of the picture's height the colours take; the rest is the mask. */
const CUT = (1456 / 1843).toFixed(6), REST = (387 / 1843).toFixed(6);
const EVENING = /* glsl */ `
  uniform sampler2D uClouds; uniform float uSpan; uniform vec2 uGo; uniform vec3 uSun;
  const vec3 LOW=vec3(.74,.30,.16), HIGH=vec3(.032,.062,.20), GLOW=vec3(1.5,.66,.25);
  vec3 evening(vec3 d){ float y=max(d.y,0.), s=max(dot(d,uSun),0.); vec3 c=mix(LOW,HIGH,1.-exp(-y*3.6)); c=mix(c,vec3(.40,.15,.21),smoothstep(.02,.22,y)*smoothstep(.6,.2,y)*.42);
    return c+GLOW*(pow(s,5.)*.26+pow(s,48.)*.75+pow(s,900.)*1.6); }
  // Colours from 50 degrees below the horizon to 14 above, and under them how solid the clouds are along the horizon.
  // Past its edges the picture goes on mirrored: a phone may be turned on its side up there.
  vec4 clouds(vec3 d){ float el=clamp(degrees(asin(clamp(d.y,-1.,1.))),-49.8,13.8), x=clamp(abs(mod(degrees(atan(d.x,-d.z))/uSpan+1.5,2.)-1.),.002,.998);
    vec3 c=textureLod(uClouds,vec2(x,(14.-el)/64.*${CUT}),0.).rgb; float a=el<-2.8?1.:textureLod(uClouds,vec2(x,${CUT}+(14.-el)/17.*${REST}),0.).g; return vec4(pow(c,vec3(2.35))*1.55,a); }
  vec3 above(vec3 d){ vec3 c=evening(d)+GLOW*smoothstep(.9991,.9998,dot(d,uSun))*9.;
    // The clouds' top is all but flat: this point of it lay elsewhere when the picture was taken.
    vec3 e=d; float down=smoothstep(-.012,-.09,d.y); if(d.y<-.012){ vec2 f=d.xz/-d.y+uGo*down; e=normalize(vec3(f.x,-1.,f.y)); }
    vec4 k=clouds(e); return mix(c,k.rgb,smoothstep(.12,.9,k.a)); }`;

export const createJetWorld = (quality: Quality, narrow: boolean, still = false) => lent((later, end) => aeroplane(quality, narrow, still, later, end));
function* aeroplane(quality: Quality, narrow: boolean, still: boolean, later: Later, end: () => void): Building<World> {
  const low = quality.tier === "low", scene = new THREE.Scene(), gone = new AbortController(), made: THREE.Texture[] = [];
  const grade: Grade = { lift: new THREE.Color(0.006, 0.004, 0.006), gain: new THREE.Color(1.02, 1, 0.98), saturation: 1.08, contrast: 1.16, exposure: 0.94, vignette: 0.18, grain: 0.006, bloom: 0.07, rays: 0, crt: 0, ao: 0 };

  later(() => { gone.abort(); made.forEach((t) => t.dispose()); });
  // ---------- everything it needs, before anyone is let in ----------
  const fetched = (at: string) => fetch(at, { signal: gone.signal }).then((r) => (r.ok ? r : Promise.reject(new Error(`${r.status} ${at}`)))), get = (url: string) => fetched(asset(url));
  const picture = async (url: string, o: { mips?: boolean; wrap?: THREE.Wrapping; flat?: boolean } = {}) => {
    let bmp = await createImageBitmap(await (await get(url)).blob());
    // The lightest devices get by with half the pixels here as well (screens.ts).
    if (screenOptions.tiny && bmp.width * bmp.height > 7e5) {
      const big = bmp;
      bmp = await createImageBitmap(big, { resizeWidth: Math.round(big.width * 0.7), resizeHeight: Math.round(big.height * 0.7), resizeQuality: "medium" });
      big.close();
    }
    // Turned round before it came: nobody will ask for it.
    if (gone.signal.aborted) { bmp.close(); throw new DOMException("The flight was called off", "AbortError"); }
    const t = handOver(new THREE.Texture(bmp));
    t.flipY = false;
    if (!o.flat) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = o.mips !== false;
    if (!t.generateMipmaps) t.minFilter = THREE.LinearFilter;
    if (o.wrap) t.wrapS = t.wrapT = o.wrap;
    t.needsUpdate = true;
    made.push(t);
    return t;
  };
  const s = low ? "-s" : "", tile = { wrap: THREE.RepeatWrapping };
  let data!: ArrayBuffer, day!: THREE.Texture, eve!: THREE.Texture, light!: THREE.Texture, around!: THREE.Texture, cabin!: THREE.Texture, city!: THREE.Texture, sea!: THREE.Texture, concrete!: THREE.Texture, meadow!: THREE.Texture;
  yield Promise.all([
    numbers("/journey/jet/jet.bin", fetched).then((b) => (data = b)),
    picture(`/journey/jet/day${s}.webp`, { flat: true }).then((t) => (day = t)), picture(`/journey/jet/evening${s}.webp`, { flat: true }).then((t) => (eve = t)),
    picture("/journey/jet/ground.webp", { flat: true }).then((t) => (light = t)), picture("/journey/jet/around.webp", { flat: true }).then((t) => (around = t)),
    // Upright phones see a narrow slice, so theirs is only that, and as sharp as the big one.
    picture(`/journey/jet/cabin${narrow ? "-m" : s}.webp`, { flat: true }).then((t) => (cabin = t)), picture(`/journey/sky/clouds${narrow ? "-m" : s}.webp`, { flat: true, mips: false }).then((t) => (sea = t)),
    picture(`/journey/room/city-day${s}.webp`, { wrap: THREE.MirroredRepeatWrapping }).then((t) => (city = t)),
    picture(`/journey/city/concrete${s}.webp`, tile).then((t) => (concrete = t)), picture(`/journey/city/meadow${s}.webp`, tile).then((t) => (meadow = t)),
  ]);

  const sky = { uClouds: { value: sea } as T, uSpan: { value: narrow ? 80 : 180 }, uGo: { value: new THREE.Vector2() }, uSun: { value: SUN } };
  const mean = (k: "concrete" | "meadow") => `vec3(${SKIN_MEAN[k].map((v) => v.toFixed(4)).join(",")})`;
  const GROUND = /* glsl */ `
    uniform sampler2D uConcrete,uMeadow; const vec3 WARM=vec3(1.05,.88,.68);
    // One tile over and over would show; two sizes of it, multiplied, do not.
    vec3 skin(sampler2D t, vec2 p, vec2 gx, vec2 gy, vec3 m){ vec3 a=textureGrad(t,p,gx,gy).rgb, b=textureGrad(t,p.yx*.173+.31,gx.yx*.173,gy.yx*.173).rgb; return a*mix(vec3(1.),b/m,.75); }
    vec3 slabs(vec2 p, vec2 gx, vec2 gy, float w){ vec3 c=skin(uConcrete,p*.22,gx*.22,gy*.22,${mean("concrete")})*.86; vec2 id=floor(p/6.), q=abs(fract(p/6.)-.5)*6.; c*=.90+.2*h(id);
      float j=max(q.x,q.y); c*=1.-.62*smoothstep(3.-.035-w,3.-.012,j)*min(1.,.03/w+.2); c*=1.-.30*smoothstep(.55,.85,n(p*.09+5.))*n(p*vec2(.5,.35)); return c; }
    vec3 grass(vec2 p, vec2 gx, vec2 gy){ vec3 c=skin(uMeadow,p*.30,gx*.30,gy*.30,${mean("meadow")}); c*=mix(vec3(1.05,1.,.8),vec3(.8,.95,.85),n(p*.07))*(.75+.5*n(p*.35)); return c*1.25+vec3(.030,.026,.008); }`;
  const CITY = /* glsl */ `
    uniform sampler2D uCity;
    vec3 seen(vec2 q){ return ungrade(pow(pow(texture2D(uCity,q).rgb,vec3(1.28)),vec3(1./2.2))); }
    // The same picture and the same place in it as from the workshop's window; above its edge the air goes on.
    vec3 city(vec3 d, float up){ float a=atan(d.x,-d.z), y=d.y/max(length(d.xz),.05)+up; vec2 q=vec2(.5+a/1.3,.555+y*1.367);
      vec3 c=seen(vec2(q.x,1.-clamp(q.y,-.9,.97))), edge=ungrade(pow(pow(textureLod(uCity,vec2(.5,.05),6.).rgb,vec3(1.28)),vec3(1./2.2))); return mix(c,mix(edge,vec3(.26,.38,.62),smoothstep(.95,2.2,q.y)),smoothstep(.80,.97,q.y)); }`;
  const u = {
    ...sky, uCity: { value: city } as T, uConcrete: { value: concrete } as T, uMeadow: { value: meadow } as T,
    /** 0 on the apron, 1 in the seat, 2 outside again; whether we are above the clouds. */
    uWhere: { value: 0 }, uFar: { value: 0 },
    /** Metres above the runway, how far along it, how fast; how far the city has sunk; pitch and bank. */
    uHigh: { value: 2.8 }, uAlong: { value: 0 }, uFast: { value: 0 }, uUp: { value: 0 }, uTilt: { value: new THREE.Vector2() },
    uMist: { value: 0 }, uT: { value: 0 },
  };
  /** The windows lie between these degrees; the colours take this part of the picture. */
  const HIGH = 12, LOW_ = 28, ROOF = (95 / (95 + HIGH + LOW_)).toFixed(6), [from, to] = narrow ? [-38, 48] : [-75, 75];
  const CABIN = /* glsl */ `
    uniform sampler2D uCabin;
    vec2 seat(vec3 d){ float a=dot(d,vec3(${AHEAD.toArray().join(",")})), b=dot(d,vec3(${SIDE.toArray().join(",")})); return clamp(vec2((degrees(atan(b,a))-(${from}.))/${to - from}.,(45.-degrees(asin(clamp(d.y,-1.,1.))))/95.),.001,.999); }
    // 1 where there is cabin, 0 in the openings of the windows: that band lies under the colours.
    float solid(vec2 q){ float el=45.-q.y*95.; return el<${HIGH - 0.6}&&el>-${LOW_ - 1}.?textureLod(uCabin,vec2(q.x,${ROOF}+(${HIGH}.-el)/${HIGH + LOW_}.*(1.-${ROOF})),0.).g:1.; }`;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(380, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...u, uCabin: { value: cabin } as T },
      vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); }",
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform float uWhere,uFar,uHigh,uAlong,uFast,uUp,uMist,uT; uniform vec2 uTilt;
        ${NOISE} ${ungrade(grade)} ${EVENING} ${GROUND} ${CITY} ${CABIN}
        void main(){ vec3 d=normalize(vD), c;
          // Behind the cabin's walls nothing needs to be worked out; a little past the edge it still is, so that the edge is clean.
          if(uWhere>.5&&uWhere<1.5){ vec2 q=seat(d); const float E=.005; if(min(min(solid(q+vec2(E,E)),solid(q-vec2(E,E))),min(solid(q+vec2(E,-E)),solid(q+vec2(-E,E))))>.985&&min(min(solid(q+vec2(E*.45,0.)),solid(q-vec2(E*.45,0.))),min(solid(q+vec2(0.,E*.7)),solid(q-vec2(0.,E*.7))))>.985&&solid(q)>.985){ gl_FragColor=vec4(1.1,.86,.62,1.); return; } }
          if(uWhere<.5) c=city(vec3(d.z,d.y,-d.x),0.);
          else {
            if(uWhere<1.5){
              // From the aeroplane's axes to the world's: its nose is up by one angle, its wing down by the other.
              float a=uTilt.x,b=uTilt.y; d=vec3(d.x*cos(b)-d.y*sin(b),d.x*sin(b)+d.y*cos(b),d.z); d=vec3(d.x,d.y*cos(a)-d.z*sin(a),d.y*sin(a)+d.z*cos(a)); }
            vec3 v=uWhere<1.5?vec3(-d.z,d.y,d.x):d;
            if(uFar>.5) c=above(v);
            else { c=city(v,uUp);
              // Low down the runway goes by, and the grass beyond it.
              float near=smoothstep(26.,5.,uHigh);
              if(d.y<-.004&&near>0.){ vec2 p=d.xz/-d.y*uHigh, gx=dFdx(p), gy=dFdy(p); p.y-=uAlong; vec2 smear=vec2(0.,uFast/50.); gx+=smear*.5; gy+=smear*.5; float w=max(length(gx),length(gy));
                float side=-p.x; vec3 g=grass(p,gx,gy); vec3 r=slabs(p,gx,gy,w); float paint=smoothstep(w+.02,0.,abs(side-15.)-.28)*min(1.,.5/w+.3); r=mix(r,vec3(.74,.72,.68),paint*.8);
                float dash=smoothstep(w+.02,0.,abs(side-4.6)-.2)*mix(step(fract(p.y/18.),.55),.55,smoothstep(3.,14.,w)); r=mix(r,vec3(.74,.72,.68),dash*.75);
                vec3 k=mix(r,g,smoothstep(17.2,17.5+w,side))*WARM; float dist=length(d.xz/-d.y*uHigh);
                // Edge lights, drawn out into lines as they go by.
                vec2 l=vec2(side-17.,(fract(p.y/14.)-.5)*14.); k+=vec3(3.4,2.5,1.3)*smoothstep(.16+w*.4,0.,abs(l.x))*mix(smoothstep(.2+w,0.,abs(l.y)),.05,smoothstep(1.,8.,w));
                c=mix(c,k,near*smoothstep(170.,95.,dist)); }
            }
          }
          if(uMist>0.){ vec2 way=uWhere<1.5?vec2(uT*2.6,0.):vec2(0.); vec2 p=uWhere<1.5?vec2(atan(-d.z,-d.x)*2.4,d.y*3.4):vec2(atan(d.x,-d.z)*2.2,d.y*3.);
            float m=n(p*1.3+way)*.45+n(p*2.9+way*2.1)*.33+n(p*6.3+way*3.7)*.22; vec3 f=mix(vec3(.50,.44,.48),vec3(1.10,.86,.70),smoothstep(.25,.75,m)*.8+.2); float a=clamp(uMist*2.1-.7+(m-.45)*1.5,0.,1.); c=mix(c,f,uMist>.985?1.:a); }
          gl_FragColor=vec4(c,1.); }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = 10;
  scene.add(dome);
  yield;

  // ---------- the apron ----------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(330, 330).rotateX(-Math.PI / 2).translate(40, 0, 0),
    new THREE.ShaderMaterial({
      uniforms: { uConcrete: u.uConcrete, uMeadow: u.uMeadow, uCity: u.uCity, uLight: { value: light } as T },
      vertexShader: "varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform sampler2D uLight; ${NOISE} ${ungrade(grade)} ${GROUND} ${CITY}
        float line(float d,float half_,float w){ return smoothstep(w+.015,0.,abs(d)-half_)*min(1.,half_*2./w+.15); }
        void main(){ vec2 p=vP.xz, gx=dFdx(p), gy=dFdy(p); float w=max(length(gx),length(gy)); vec3 c=slabs(p+vec2(0.,1.7),gx,gy,w);
          // The yellow line the nose wheel stands on, with its turn, and the white edge of the stand.
          float worn=.55+.45*smoothstep(.3,.6,n(p*2.3)); float y=line(p.x-${AT.x.toFixed(2)},.09,w); vec2 o=p-vec2(${AT.x.toFixed(2)}-22.,-14.); if(p.y<-14.&&p.x<${AT.x.toFixed(2)}) y=max(y*step(p.y,-14.)*0.,line(length(o)-22.,.09,w)); c=mix(c,vec3(.62,.40,.05),y*worn*.85);
          float e=max(line(p.x-3.1,.07,w)*step(abs(p.y-4.5),13.),max(line(p.y+8.5,.07,w),line(p.y-17.5,.07,w))*step(3.1,p.x)*step(p.x,29.)); c=mix(c,vec3(.68,.66,.62),e*worn*.75);
          c=mix(c,grass(p,gx,gy),smoothstep(46.,46.4+w,p.x+1.5*n(p*.3)));
          vec2 q=(p-vec2(${LIT[0].toFixed(3)},${LIT[1].toFixed(3)}))/vec2(${LIT[2]}.,${LIT[3]}.); vec2 b=min(q,1.-q); float in_=smoothstep(0.,.06,min(b.x,b.y)); vec3 l=pow(texture2D(uLight,clamp(q,0.,1.)).rgb,vec3(2.2))*${RANGE};
          c*=mix(vec3(1.33,1.15,.95),l,in_)*.60;
          vec3 v=vP-cameraPosition; float d=length(v); v/=d; c=mix(c,city(vec3(v.z,.004,-v.x),0.),smoothstep(70.,175.,d)); gl_FragColor=vec4(c,1.); }`,
    }),
  );
  scene.add(ground);
  yield;

  // ---------- the aeroplane ----------
  const { geometry, part } = plane(data);
  part(false);
  const jet = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...sky, uSheet: { value: day } as T, uAround: { value: around } as T, uFar: u.uFar },
      vertexShader: "attribute float kind; varying vec3 vP,vN; varying vec2 vU; varying float vK; void main(){ vU=uv; vK=kind; vN=mat3(modelMatrix)*normal; vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: /* glsl */ `
        varying vec3 vP,vN; varying vec2 vU; varying float vK; uniform sampler2D uSheet,uAround; uniform float uFar; ${EVENING}
        void main(){ vec3 n=normalize(vN), v=normalize(vP-cameraPosition); if(dot(n,v)>0.) n=-n; vec3 r=reflect(v,n); float nv=max(-dot(n,v),0.), fr=pow(1.-nv,5.);
          vec3 c=pow(texture2D(uSheet,vU).rgb,vec3(2.2))*${RANGE}*mix(vec3(.47,.49,.52),vec3(1.),step(.5,uFar));
          // 0 dull, 1 paint, 2 metal, 3 glass, 4 a lamp
          float paint=step(.5,vK)*step(vK,1.5), metal=step(1.5,vK)*step(vK,2.5), glass=step(2.5,vK)*step(vK,3.5), lamp=step(3.5,vK);
          float how=paint*(.04+.8*fr)+metal*.72+glass*(.07+.85*fr);
          if(how>0.){ vec3 m; if(uFar>.5){ m=evening(r); vec4 k=clouds(vec3(r.x,min(r.y,-.05),r.z)); m=mix(m,k.rgb*.9,smoothstep(.06,-.10,r.y)); } else { vec2 q=vec2(atan(r.x,-r.z)/6.2831853+.5,.5-asin(clamp(r.y,-1.,1.))/3.14159265); m=pow(textureLod(uAround,q,metal*1.5).rgb,vec3(2.2))*6.; }
            c+=m*how*mix(vec3(1.),vec3(.95,.93,.9),metal); }
          c=mix(c,vec3(2.6,1.7,.95),lamp); gl_FragColor=vec4(c,1.); }`,
    }),
  );
  jet.frustumCulled = false;
  scene.add(jet);
  yield;

  // ---------- the cabin, and a veil for passing from one place to the next ----------
  const inside = new THREE.Mesh(
    new THREE.SphereGeometry(6, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uCabin: { value: cabin } as T, uDim: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); }",
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uDim; ${ungrade(grade)} ${CABIN}
        void main(){ vec2 q=seat(normalize(vD)); vec3 c=texture2D(uCabin,vec2(q.x,min(q.y*${ROOF},${ROOF}-.002))).rgb; float open=solid(q); gl_FragColor=vec4(ungrade(c)*uDim,smoothstep(.04,.96,open)); }`,
    }),
  );
  const veil = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
  inside.renderOrder = 20;
  veil.renderOrder = 30;
  inside.frustumCulled = veil.frustumCulled = false;
  scene.add(inside, veil);
  const cover = veil.material as THREE.MeshBasicMaterial, LAMP = new THREE.Color(2.4, 1.55, 0.85), WHITE = new THREE.Color(1.02, 0.78, 0.66);

  // ---------- its way ----------
  const dir = new THREE.Vector3(), HEIGHT = 1.56;
  /** Looking `l` degrees to the right of straight ahead and `b` up, from the seat. */
  const gaze = (l: number, b: number, out: THREE.Vector3) => { const x = (l * Math.PI) / 180, y = (b * Math.PI) / 180; return out.copy(AHEAD).multiplyScalar(Math.cos(x) * Math.cos(y)).addScaledVector(SIDE, Math.sin(x) * Math.cos(y)).setY(Math.sin(y)); };
  const speed = (s: number) => (s < ROLL ? 5 * smooth(BOARD - 0.4, BOARD + 1, s) : 5 + 78 * Math.pow(clamp((s - ROLL) / (LIFT - ROLL)), 1.35));
  // How far along the runway, summed up once.
  const STEP = 0.05, along = [0];
  for (let i = 1; i < (OUTSIDE - BOARD) / STEP + 2; i++) along.push(along[i - 1] + speed(BOARD + i * STEP) * STEP);
  const far = (s: number) => { const k = clamp((s - BOARD) / STEP, 0, along.length - 1.001), i = Math.floor(k); return lerp(along[i], along[i + 1], k - i); };
  const pitch = (s: number) => 0.155 * smooth(LIFT - 0.5, LIFT + 1.4, s) * (1 - 0.72 * smooth(CLOUD[1], CLOUD[2] + 1, s)), bank = (s: number) => 0.13 * smooth(LIFT + 0.9, LIFT + 2.6, s) * (1 - smooth(CLOUD[1], CLOUD[2] + 0.6, s)) + 0.05 * Math.sin((s - CLOUD[2]) * 0.9) * smooth(CLOUD[2], CLOUD[2] + 1, s);
  const shake = (s: number) => (still ? 0 : 0.0032 * smooth(ROLL, LIFT - 0.4, s) * (1 - smooth(LIFT, LIFT + 0.25, s)) + 0.0021 * smooth(CLOUD[0] - 0.4, CLOUD[1], s) * (1 - smooth(CLOUD[1] + 0.2, CLOUD[2], s)));
  /** The last picture: it flies past from behind on the right and on towards the sun. */
  const path = new THREE.CatmullRomCurve3((narrow ? [[7, 3, 9], [4.2, 2.6, -9], [2.4, 2.4, -24], [1.6, 3.4, -44], [2.4, 6.2, -74], [6, 10.5, -118], [13, 16, -178]] : [[12, 3.4, 7], [8.6, 2.6, -8], [6.8, 2.2, -21], [6.4, 3, -38], [9, 5.6, -64], [16, 9.8, -104], [28, 15, -160]]).map((p) => new THREE.Vector3(...(p as [number, number, number]))), false, "centripetal");
  const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), O = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  /** Width to height of the window, as last drawn. */
  let clock = 0, shown = -1, shape = 0.46;
  return {
    scene, grade, screens: [],
    pose(t, out: Pose) {
      const s = t * FLIGHT;
      out.roll = 0;
      if (s < BOARD) {
        // Across the concrete, then seven steps up.
        const w = clamp(s / 5.1), k = w * w * (3 - 2 * w) * 0.55 + w * 0.45, up = smooth(5.0, BOARD, s), x = lerp(k * FOOT, TOP, up), step = still ? 0 : (1 - smooth(6.6, BOARD, s)) * smooth(0, 0.7, s);
        out.pos.set(x, EYE + up * HEIGHT + Math.abs(Math.sin(s * 5.6)) * 0.032 * step, -1.5 * Math.sin(Math.PI * smooth(0.02, 1, k)) * (1 - up) + Math.sin(s * 5.6) * 0.012 * step);
        // First along the whole of it, then to the door.
        const see = smooth(0.7, 3.6, s);
        out.look.set(lerp(FOOT + 6, 13.4, see), lerp(2.35, EYE + HEIGHT - 0.12, see), lerp(lerp(0, 3.2, smooth(0, 0.9, s)), 0, see));
        return;
      }
      if (s < OUTSIDE) {
        // The ticket on the table first, then out of the window.
        const a = smooth(BOARD + 0.5, ROLL + 1.1, s), rest = still ? 0 : 1, l = lerp(narrow ? -20 : -24, narrow ? 21 : 11, a) + Math.sin(s * 0.5) * 1.6 * a * rest, b = lerp(narrow ? -24 : -20, narrow ? -5 : -6, a) + Math.sin(s * 0.7) * 0.8 * a * rest;
        out.pos.set(0, 0, 0);
        const j = shake(s);
        gaze(l + (Math.sin(s * 71) + Math.sin(s * 43)) * j * 40, b + (Math.sin(s * 89 + 1) + Math.sin(s * 57)) * j * 55, dir);
        out.look.copy(dir).multiplyScalar(5);
        out.roll = Math.sin(s * 63) * j;
        return;
      }
      const e = s - OUTSIDE, on = 1 - Math.exp(-e * 0.5);
      out.pos.set(0, 0, 0);
      // On short upright phones the contacts reach up to where the aeroplane flies: they look down a little, and it flies above them.
      out.look.set(lerp(narrow ? 1.2 : 2.6, 0.4, on), lerp(0.2, narrow ? lerp(0.25, -0.85, smooth(0.48, 0.55, shape)) : 0.45, on), -10);
      out.roll = still ? 0 : -0.05 * Math.exp(-e * 0.8);
    },
    update(f: Frame) {
      shape = (f.camera as THREE.PerspectiveCamera).aspect;
      // Past the end the clock runs on: the aeroplane shrinks into the light, the clouds drift.
      clock = f.t < 1 ? f.t * FLIGHT : still ? FLIGHT : Math.max(clock, FLIGHT) + f.dt;
      const s = clock, where = s < BOARD ? 0 : s < OUTSIDE ? 1 : 2, over = s >= CLOUD[1];
      u.uT.value = f.time;
      u.uWhere.value = where;
      u.uFar.value = over ? 1 : 0;
      ground.visible = where === 0;
      jet.visible = where !== 1;
      inside.visible = where === 1;
      if (where !== shown) {
        shown = where;
        (jet.material as THREE.ShaderMaterial).uniforms.uSheet.value = where === 2 ? eve : day;
        part(where === 2);
        // Whoever left in the middle of a cloud finds the sky clear next time.
        if (where === 0) { u.uMist.value = 0; jet.position.copy(AT); jet.quaternion.identity(); jet.scale.setScalar(1); }
      }
      if (where === 1) {
        const rise = Math.max(0, s - LIFT);
        u.uAlong.value = -far(s);
        u.uFast.value = speed(s);
        u.uHigh.value = 2.8 + 2.2 * rise * rise + 7 * smooth(0, 3, rise) * rise;
        u.uUp.value = smooth(LIFT + 0.5, CLOUD[1] + 0.2, s) * 0.42;
        u.uTilt.value.set(pitch(s), bank(s));
        u.uMist.value = over ? 1 - smooth(CLOUD[1] + 0.2, CLOUD[2], s) : smooth(CLOUD[0], CLOUD[1] - 0.2, s);
        // Moving towards the nose, which out of this window is to the right.
        sky.uGo.value.set(0.09 * Math.max(0, s - CLOUD[1]), 0);
        // In the cloud the sun is gone from the cabin; above it the light is the evening's.
        const grey = u.uMist.value, dusk = smooth(CLOUD[1], CLOUD[2], s);
        (inside.material as THREE.ShaderMaterial).uniforms.uDim.value.set(1 - 0.34 * grey + 0.02 * dusk, 1 - 0.30 * grey - 0.10 * dusk, 1 - 0.20 * grey - 0.14 * dusk);
      }
      if (where === 2) {
        const e = s - OUTSIDE, k = Math.min(0.999, 0.02 + 0.98 * (1 - Math.exp(-e * 0.092)));
        u.uMist.value = 1 - smooth(0.05, 1.3, e);
        sky.uGo.value.set(0, -1.05 * (1 - Math.exp(-e * 0.19)) - (still ? 0 : 0.012 * Math.sin(f.time * 0.1)));
        path.getPointAt(k, p1);
        path.getTangentAt(k, p2);
        jet.position.copy(p1);
        // Its nose is at its own origin; it turns about its middle.
        m.lookAt(O, p2, UP);
        jet.quaternion.setFromRotationMatrix(m).multiply(q.setFromAxisAngle(Z, -0.30 * Math.exp(-Math.pow((e - 2.2) / 1.7, 2)) + 0.10 * Math.sin(e * 0.5)));
        jet.position.sub(O.set(0, 0, 8.6).applyQuaternion(jet.quaternion));
        O.set(0, 0, 0);
      }
      // Warm light at the aeroplane's door, white cloud between the seat and the last picture.
      const lamp = smooth(BOARD - 0.75, BOARD - 0.08, s) * (1 - smooth(BOARD + 0.05, BOARD + 0.9, s)), cloud = smooth(OUTSIDE - 0.7, OUTSIDE - 0.05, s) * (1 - smooth(OUTSIDE, OUTSIDE + 0.8, s));
      cover.opacity = Math.max(lamp, cloud);
      cover.color.copy(lamp > cloud ? LAMP : WHITE);
      veil.visible = cover.opacity > 0.002;
      veil.position.copy(f.camera.position);
    },
    dispose: end,
  };
}

/**
 * Points (place in 1/1500 m, normal, kind, place on the sheet), then three to a
 * triangle: first the shut door, which only flies, then the aeroplane, then what
 * stays on the ground or folds away: stairs, wheels, the lobby behind the door.
 */
function plane(b: ArrayBuffer) {
  const [n, tri, door, below] = new Uint32Array(b, 0, 4), g = new THREE.BufferGeometry(), at = new Int16Array(b, 16, n * 4), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = at[i * 4 + k] / 1500;
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const rest = new THREE.InterleavedBuffer(new Int8Array(b, 16 + n * 8, n * 4), 4);
  g.setAttribute("normal", new THREE.InterleavedBufferAttribute(rest, 3, 0, true));
  g.setAttribute("kind", new THREE.InterleavedBufferAttribute(rest, 1, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(b, 16 + n * 12, n * 2), 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, 16 + n * 16, tri * 3), 1));
  return { geometry: g, part: (flying: boolean) => (flying ? g.setDrawRange(0, (tri - below) * 3) : g.setDrawRange(door * 3, (tri - door) * 3)) };
}
