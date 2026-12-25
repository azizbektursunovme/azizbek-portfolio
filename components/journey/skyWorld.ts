import * as THREE from "three";
import { AHEAD, FLIGHT, paperPlane, printed, seat, WRITTEN } from "./paperPlane";
import { ungrade } from "./photo";
import { forget, grab } from "./screens";
import { canvas, clamp, lerp, rng, smooth, type Building, type Frame, type Grade, type World } from "./util";
import type { Quality } from "./quality";

/*
 * The end of the walk: the visitor rides the paper plane out over the city,
 * through a cloud and up to where the sun goes down. There it leaves them, writes
 * a line in the sky and circles over it, while the page offers the contacts.
 *
 * Nobody scrolls here; time passes by itself. Everything far away is a picture:
 * the city the window looks out on, and a sea of clouds that was worked out once
 * (docs/photographs.md). The clouds are moved by looking up where each point of
 * their flat top was before, which gives true depth for one texture read.
 */
const SUN = new THREE.Vector3(0.34, 0.115, -0.93).normalize();

/** When it all happens, in seconds. */
const CLOUD = [2.9, 4.6, 6.2] as const, LEAVE = 8.4, WRITE = 10.2, DONE = FLIGHT * WRITTEN;

/** What part of the picture's height the colours take; the rest is the mask. */
const CUT = (1456 / 1843).toFixed(6), REST = (387 / 1843).toFixed(6);

const DOME = /* glsl */ `
  uniform sampler2D uCity,uClouds; uniform float uUp,uMist,uFar,uGo,uT; uniform vec3 uSun; uniform vec2 uHave; uniform float uSpan;
  const vec3 LOW=vec3(.74,.30,.16), HIGH=vec3(.032,.062,.20), GLOW=vec3(1.5,.66,.25);
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+9.)*.15+n(p*9.1)*.08; }
  vec3 evening(vec3 d){ float y=max(d.y,0.), s=max(dot(d,uSun),0.); vec3 c=mix(LOW,HIGH,1.-exp(-y*3.6)); c=mix(c,vec3(.40,.15,.21),smoothstep(.02,.22,y)*smoothstep(.6,.2,y)*.42);
    return c+GLOW*(pow(s,5.)*.26+pow(s,48.)*.75+pow(s,900.)*1.6+smoothstep(.9991,.9998,s)*9.); }`;

export function* createSkyWorld(words: string, page: string, serif: string, quality: Quality, narrow: boolean, still = false): Building<World> {
  const low = quality.tier === "low", scene = new THREE.Scene(), gone = new AbortController(), owner = {};
  const grade: Grade = { lift: new THREE.Color(0.006, 0.003, 0.008), gain: new THREE.Color(1.03, 1, 0.97), saturation: 1.1, contrast: 1.14, exposure: 0.96, vignette: 0.22, grain: 0.008, bloom: 0.13, rays: 0, crt: 0, ao: 0 };
  const none = Object.assign(new THREE.DataTexture(new Uint8Array([205, 150, 120, 255]), 1, 1), { needsUpdate: true });
  const u = {
    uCity: { value: none as THREE.Texture }, uClouds: { value: none as THREE.Texture }, uHave: { value: new THREE.Vector2() },
    /** How far the city has sunk; how thick the cloud around us is; 1 once we are above; how far we have come up there. */
    uUp: { value: 0 }, uMist: { value: 0 }, uFar: { value: 0 }, uGo: { value: 0 }, uT: { value: 0 }, uSun: { value: SUN },
    /** How many degrees the picture of the clouds is wide. */
    uSpan: { value: narrow ? 80 : 180 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(380, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
      vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); }",
      fragmentShader: /* glsl */ `
        varying vec3 vD; ${DOME} ${ungrade(grade)}
        // The same picture and the same place in it as from the workshop's window; above its edge the air goes on.
        vec3 city(vec3 d){ float a=atan(d.x,-d.z), y=d.y/max(length(d.xz),.05)+uUp; vec2 q=vec2(.5+a/1.3,.555+y*1.367); float top=smoothstep(.80,.97,q.y);
          vec3 c=ungrade(pow(pow(texture2D(uCity,vec2(q.x,1.-clamp(q.y,-.9,.97))).rgb,vec3(1.28)),vec3(1./2.2))); vec3 edge=ungrade(pow(pow(texture2D(uCity,vec2(.5,.05),6.).rgb,vec3(1.28)),vec3(1./2.2))); vec3 air=mix(edge,vec3(.26,.38,.62),smoothstep(.95,2.2,q.y)); return mix(c,air,top); }
        // Colours from 50 degrees below the horizon to 14 above, and under them how solid the clouds are along the horizon.
        vec4 clouds(vec3 d){ float el=clamp(degrees(asin(clamp(d.y,-1.,1.))),-49.8,13.8), x=clamp(degrees(atan(d.x,-d.z))/uSpan+.5,.002,.998);
          vec3 c=texture2D(uClouds,vec2(x,(14.-el)/64.*${CUT})).rgb; float a=el<-2.8?1.:texture2D(uClouds,vec2(x,${CUT}+(14.-el)/17.*${REST})).g; return vec4(pow(c,vec3(2.35))*1.55,a); }
        void main(){ vec3 d=normalize(vD); vec3 c;
          if(uFar<.5) c=uHave.x>.5?city(d):vec3(.95,.72,.5);
          else { c=evening(d);
            // The clouds' top is all but flat: this point of it lay farther ahead when the picture was taken.
            vec3 e=d; float down=smoothstep(-.012,-.09,d.y); if(d.y<-.012){ vec2 f=d.xz/-d.y; f.y-=uGo*down; e=normalize(vec3(f.x,-1.,f.y)); }
            if(uHave.y>.5){ vec4 k=clouds(e); c=mix(c,k.rgb,smoothstep(.12,.9,k.a)); } else c=mix(c,vec3(.7,.42,.36),smoothstep(.0,-.04,d.y)); }
          if(uMist>0.){ vec2 p=vec2(atan(d.x,-d.z)*2.2,d.y*3.)*(1.+.25*sin(uT*.7)); float r=length(vec2(d.x,d.y+.1)); vec2 w=normalize(vec2(d.x,d.y+.1)+1e-4)*(-uT*1.5);
            float m=fb(p*1.7+w)*.6+fb(p*4.+w*2.2)*.4; vec3 fog=mix(vec3(.52,.44,.49),vec3(1.12,.84,.66),smoothstep(.25,.75,m)*.8+.35*max(dot(d,uSun),0.)); float a=clamp(uMist*1.9-.55+(m-.45)*1.1*step(.001,1.-uMist)+.55*uMist*(1.-r*.3),0.,1.); c=mix(c,fog,uMist>.985?1.:a); }
          gl_FragColor=vec4(c,1.); }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = 10;
  scene.add(dome);
  yield;

  // ---------- the plane ----------
  const folded = paperPlane();
  folded.fold(1);
  // Nose to -z, top to +y.
  folded.geometry.rotateX(-Math.PI / 2);
  const paper = printed(new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.9, side: THREE.DoubleSide, emissive: "#ffc9a0", emissiveIntensity: 0.1 }));
  const plane = new THREE.Mesh(folded.geometry, paper);
  const sun = new THREE.DirectionalLight("#ffc48c", 1.5);
  sun.position.copy(SUN).multiplyScalar(30).setY(16);
  const sky = new THREE.HemisphereLight("#e9ecff", "#ffc9a0", 1.75);
  scene.add(plane, sun, sky);
  yield;

  // ---------- wisps that rush by ----------
  const N = low ? 26 : 46, r = rng(515), seeds = Array.from({ length: N }, () => ({ x: (r() - 0.5) * 2, y: (r() - 0.5) * 2, z: r(), s: 0.6 + r() * 0.9, k: r() }));
  const puff = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uA: { value: 0 }, uWarm: { value: 0 }, uPuff: { value: billow() } },
      vertexShader: "attribute float kind; varying vec2 vU; varying float vA,vK; void main(){ vU=uv; vK=kind; vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float s=length(instanceMatrix[0].xyz), an=kind*6.28; vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xy; vA=smoothstep(1.2,7.,-c.z)*smoothstep(62.,38.,-c.z); c.xy+=q*s*vec2(1.5,1.); gl_Position=projectionMatrix*c; }",
      fragmentShader: "varying vec2 vU; varying float vA,vK; uniform float uA,uWarm; uniform sampler2D uPuff; void main(){ vec4 t=texture2D(uPuff,vU); float a=t.a*vA*uA; if(a<.004) discard; vec3 day=mix(vec3(.62,.57,.58),vec3(1.12,.94,.78),t.r), eve=mix(vec3(.52,.36,.44),vec3(1.25,.74,.52),t.r); gl_FragColor=vec4(mix(day,eve,uWarm),a); }",
    }),
    N,
  );
  puff.geometry.setAttribute("kind", new THREE.InstancedBufferAttribute(new Float32Array(seeds.map((s) => s.k)), 1));
  puff.frustumCulled = false;
  puff.renderOrder = 12;
  scene.add(puff);
  yield;

  // ---------- the line in the sky ----------
  // On an upright phone it takes two lines; both are written from left to right.
  const parts = narrow && words.includes(" ") ? split(words) : [words];
  const FAR = 58, WIDE = narrow ? 27 : 50, ROW = narrow ? 10.5 : 14, TOP = narrow ? 19.5 : 14.5, MID = narrow ? 0 : -14;
  const text = skywriting(parts, serif, low);
  const smoke = new THREE.Mesh(
    new THREE.PlaneGeometry(WIDE, ROW * parts.length).translate(MID, TOP - (ROW * (parts.length - 1)) / 2, -FAR),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uText: { value: text.texture }, uW: { value: 0 }, uT: u.uT, uAge: { value: 0 }, uSize: { value: new THREE.Vector2(WIDE, ROW * parts.length) } },
      vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: /* glsl */ `
        varying vec2 vU; uniform sampler2D uText; uniform float uW,uT,uAge; uniform vec2 uSize;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ if(uW<=0.) discard; const float R=${parts.length}.; float row=floor((1.-vU.y)*R), along=(row+vU.x)/R, since=uW*(1.+.02/R)-along; if(since<=0.) discard;
          // Fresh smoke is narrow and bright; it spreads and frays a little with time.
          vec2 q=vU*uSize; float old=clamp(since*5.+uAge*.05,0.,1.6); vec2 w=(vec2(n(q*1.1+uT*.07),n(q*1.1+9.-uT*.05))-.5)*.42*old+(vec2(n(q*3.4+uT*.12),n(q*3.4+4.))-.5)*.20*old;
          vec4 t=texture2D(uText,vU+w/uSize); float a=mix(t.r,t.g,clamp(old*.55,0.,.8)); a*=.80+.42*n(q*2.3+uT*.09)-.12; a*=smoothstep(0.,.012,since);
          gl_FragColor=vec4(mix(vec3(2.1,1.65,1.3),vec3(1.75,1.35,1.15),t.g),clamp(a*1.15,0.,1.)); }`,
    }),
  );
  smoke.renderOrder = 11;
  scene.add(smoke);
  yield;

  const small = low ? "-s" : "";
  const put = (to: { value: THREE.Texture }, done?: () => void) => (t: THREE.Texture) => { t.generateMipmaps = true; to.value = t; done?.(); };
  grab(owner, `/journey/room/city-day${small}.webp`, gone.signal, (t) => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; put(u.uCity, () => (u.uHave.value.x = 1))(t); });
  // Upright phones see a narrow slice, so theirs is only that, and as sharp as the big one.
  grab(owner, `/journey/sky/clouds${narrow ? "-m" : small}.webp`, gone.signal, (t) => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; u.uClouds.value = t; u.uHave.value.y = 1; });
  grab(owner, page, gone.signal, (t) => { t.wrapT = THREE.RepeatWrapping; t.repeat.y = -1; t.generateMipmaps = true; paper.map = t; paper.emissiveMap = t; paper.needsUpdate = true; });

  // ---------- its way ----------
  const line = (i: number) => TOP - i * ROW, left = MID - WIDE / 2, right = MID + WIDE / 2;
  const rows = parts.length, turn = rows > 1 ? 0.9 : 0, stroke = (DONE - WRITE - turn * (rows - 1)) / rows;
  const hermite = (a: THREE.Vector3, va: THREE.Vector3, b: THREE.Vector3, vb: THREE.Vector3, T: number, s: number, out: THREE.Vector3) => {
    const k = s / T, k2 = k * k, k3 = k2 * k;
    return out.set(0, 0, 0).addScaledVector(a, 2 * k3 - 3 * k2 + 1).addScaledVector(va, (k3 - 2 * k2 + k) * T).addScaledVector(b, 3 * k2 - 2 * k3).addScaledVector(vb, (k3 - k2) * T);
  };
  const speed = new THREE.Vector3(WIDE / stroke, 0, 0), RING = narrow ? 9 : 13;
  const { at: RIDE, scale: SIZE } = seat(narrow);
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  // It begins exactly as the workshop left it.
  const loose = (s: number) => smooth(0, 1.4, s);
  const ride = (s: number, out: THREE.Vector3) => out.set(RIDE.x + Math.sin(s * 0.9) * 0.1 * loose(s), RIDE.y + Math.sin(s * 1.3) * 0.05 * loose(s), RIDE.z + Math.sin(s * 0.6) * 0.12 * loose(s));
  /** Where it is after `s` seconds. */
  const way = (s: number, out: THREE.Vector3): THREE.Vector3 => {
    if (s < LEAVE) return ride(s, out);
    if (s < WRITE) return hermite(ride(LEAVE, A), new THREE.Vector3(0.6, 1.2, -9), B.set(left, line(0), -FAR), speed, WRITE - LEAVE, s - LEAVE, out);
    let k = s - WRITE;
    for (let i = 0; i < rows; i++) {
      if (k < stroke || (i === rows - 1 && k <= stroke)) return out.set(left + (WIDE * k) / stroke, line(i) + Math.sin((k / stroke) * 16) * 0.5, -FAR);
      k -= stroke;
      if (i < rows - 1) { if (k < turn) return hermite(A.set(right, line(i), -FAR), speed, B.set(left, line(i + 1), -FAR), speed, turn, k, out); k -= turn; }
    }
    // Done: it goes round and round behind its line.
    const a = (k * speed.x) / RING / (1 + k * 0.32), w = Math.min(1, k * 0.4);
    return out.set(right + Math.sin(a) * RING - w * RING * 0.55, line(rows - 1) + Math.sin(a * 0.5) * 1.6 * w + w * 1.5, -FAR - RING + Math.cos(a) * RING);
  };
  /** How much of the text is there after `s` seconds, 0..1 over all lines. */
  const written = (s: number) => {
    let k = s - WRITE, done = 0;
    for (let i = 0; i < rows; i++) { done += clamp(k / stroke); k -= stroke + turn; }
    return done / rows;
  };

  let clock = 0;
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), fwd = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3();
  const puffs = puff.material as THREE.ShaderMaterial, ink = smoke.material as THREE.ShaderMaterial;
  return {
    scene, grade, screens: [],
    pose(t, out) {
      const s = t * FLIGHT, up = smooth(CLOUD[1], CLOUD[2] + 1.4, s), sway = still ? 0 : loose(s) * (1 - smooth(LEAVE, WRITE, s));
      out.pos.set(Math.sin(s * 0.5) * 0.12 * sway, Math.sin(s * 0.8) * 0.06 * sway, 0);
      // It climbs into the cloud nose first and comes out of it looking level.
      const climb = smooth(0.4, CLOUD[1], s) * (1 - up) * 0.2;
      out.look.set(out.pos.x + Math.sin(s * 0.45) * 0.35 * sway, out.pos.y + AHEAD.y + climb * 10 + up * (narrow ? 0.35 : 0.95), AHEAD.z);
      out.roll = Math.sin(s * 0.7 + 0.4) * 0.05 * sway;
    },
    update(f: Frame) {
      // Past the end the clock runs on: the plane keeps circling.
      clock = f.t < 1 ? f.t * FLIGHT : still ? FLIGHT : Math.max(clock, FLIGHT) + f.dt;
      const s = clock;
      u.uT.value = f.time;
      u.uUp.value = smooth(0.2, CLOUD[1] + 0.4, s) * 0.62;
      u.uMist.value = s < CLOUD[1] ? smooth(CLOUD[0], CLOUD[1] - 0.25, s) : 1 - smooth(CLOUD[1] + 0.25, CLOUD[2], s);
      u.uFar.value = s < CLOUD[1] ? 0 : 1;
      // Quick at first, then all but still: the picture may not be stretched far.
      u.uGo.value = 1.15 * (1 - Math.exp(-Math.max(0, s - CLOUD[1]) * 0.21)) + (still ? 0 : 0.012 * Math.sin(f.time * 0.1));

      // --- the plane: nose along its way, leaning into its turns ---
      const e = 0.06;
      way(s, p1); way(Math.max(0, s - e), p0); way(s + e, p2);
      plane.position.copy(p1);
      sun.intensity = 1.5 + 1.6 * u.uFar.value;
      sky.intensity = 1.75 - 0.55 * u.uFar.value;
      const free = smooth(LEAVE + 0.1, LEAVE + 0.9, s);
      fwd.subVectors(p2, p0).multiplyScalar(1 / (2 * e));
      const bend = (p2.x + p0.x - 2 * p1.x) / (e * e), pull = (p2.z + p0.z - 2 * p1.z) / (e * e);
      const side = fwd.lengthSq() > 1e-6 ? (bend * -fwd.z + pull * fwd.x) / fwd.length() : 0;
      fwd.normalize().lerp(new THREE.Vector3(Math.cos(s * 0.9) * 0.05 * loose(s), 0.035 + Math.cos(s * 1.3) * 0.03 * loose(s), -1), 1 - free).normalize();
      m.lookAt(one.set(0, 0, 0), fwd, UP);
      plane.quaternion.setFromRotationMatrix(m);
      const lean = lerp(-Math.sin(s * 0.9 + 0.5) * 0.12 * loose(s), clamp(-side * 0.035, -1.1, 1.1), free);
      plane.quaternion.multiply(roll.setFromAxisAngle(Z, lean));
      // Carrying us it is as long as a boat; far off it is drawn larger than life, or it would be a dot.
      plane.scale.setScalar(lerp(SIZE, narrow ? 27 : 36, smooth(LEAVE, WRITE, s)));

      ink.uniforms.uW.value = written(s);
      ink.uniforms.uAge.value = Math.max(0, s - DONE);

      // --- wisps: a few over the city, many in the cloud, hardly any above ---
      const thick = 0.16 + 0.84 * smooth(CLOUD[0] - 0.8, CLOUD[1] - 0.4, s) - 0.92 * smooth(CLOUD[1], CLOUD[2] + 0.6, s);
      puffs.uniforms.uA.value = thick * smooth(0, 0.6, s) * (1 - smooth(LEAVE, WRITE, s));
      puffs.uniforms.uWarm.value = u.uFar.value;
      puff.visible = puffs.uniforms.uA.value > 0.005;
      if (puff.visible) seeds.forEach((w, i) => {
        const z = ((w.z * 60 + s * 21) % 60) - 60, wide = 5 + -z * 0.55, off = Math.sign(w.y || 1) * 1.7;
        m.compose(one.set(w.x * wide * 1.4, w.y * wide * 0.5 - 1.2 + off, z), q.identity(), p0.setScalar(w.s * 9));
        puff.setMatrixAt(i, m);
      });
      puff.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      gone.abort();
      forget(owner);
      for (const t of [u.uCity.value, u.uClouds.value, none, text.texture, puffs.uniforms.uPuff.value as THREE.Texture, paper.map]) t?.dispose();
    },
  };
}

/** In two halves, where the space nearest the middle is. */
function split(s: string) {
  let at = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === " " && (at < 0 || Math.abs(i - s.length / 2) < Math.abs(at - s.length / 2))) at = i;
  return [s.slice(0, at), s.slice(at + 1)];
}

/** The words as smoke: r sharp, g spread out. */
function skywriting(lines: string[], serif: string, low: boolean) {
  const W = low ? 1024 : 2048, H = Math.round((W * (lines.length > 1 ? 10.5 / 27 : 14 / 50)) * lines.length), { c, g } = canvas(W, H), row = H / lines.length;
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = row * 0.95;
  g.font = `400 ${size}px ${serif}`;
  size *= Math.min(1, (W * 0.94) / Math.max(...lines.map((l) => g.measureText(l).width)));
  g.font = `400 ${size}px ${serif}`;
  g.globalCompositeOperation = "lighter";
  g.lineJoin = "round";
  // A trail of smoke is never as thin as a hairline.
  const draw = (color: string, extra: number, blur: number) => {
    g.save();
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = size * extra;
    g.shadowColor = color;
    g.shadowBlur = blur;
    lines.forEach((l, i) => { g.strokeText(l, W / 2, row * (i + 0.5)); g.fillText(l, W / 2, row * (i + 0.5)); });
    g.restore();
  };
  draw("#f00", 0.022, size * 0.02);
  draw("#0b0", 0.045, size * 0.09);
  const texture = new THREE.CanvasTexture(c);
  texture.anisotropy = 4;
  return { texture };
}

/** One soft billow: r how lit, a how thick. */
function billow() {
  const S = 128, d = new Uint8Array(S * S * 4), r = rng(77), blobs = Array.from({ length: 34 }, () => { const a = r() * 6.283, k = Math.sqrt(r()) * 0.27; return [0.5 + Math.cos(a) * k * 1.15, 0.5 + Math.sin(a) * k * 0.8, 0.06 + r() * 0.13]; });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, l = 0;
    for (const [bx, by, br] of blobs) { const dx = x / S - bx, dy = y / S - by, e = Math.exp(-(dx * dx + dy * dy) / (br * br)); a += e * 0.32; l += e * 0.32 * clamp(0.5 + (dy * 0.8 + dx * 0.4) / br); }
    const i = (y * S + x) * 4, edge = smooth(0.5, 0.32, Math.hypot(x / S - 0.5, y / S - 0.5));
    d.set([255 * clamp(l / Math.max(a, 1e-3)), 0, 0, 255 * (1 - Math.exp(-a)) * edge], i);
  }
  const t = new THREE.DataTexture(d, S, S);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
