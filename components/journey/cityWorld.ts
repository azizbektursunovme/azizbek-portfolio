import * as THREE from "three";
import { LiveScreen, type ScreenSource } from "./screens";
import { landmarks } from "./cityLandmarks";
import { cityLook, DAY, mountains } from "./cityNature";
import { CITY_SHOTS, CITY_SKY, SKIN_MEAN } from "./cityShots";
import { cloudSky, Lamps, leafMaterial, type Glow } from "./nature";
import { makeMotes, makePortalSurface } from "./parts";
import { bay, box, CELL_H, CELL_W, dome, merge, openRoom, shelter, tram, tree } from "./cityParts";
import { borrowAtlas, Foliage, leafPhotos, loadSkins, prepareSurfaces, weathered } from "./weather";
import { canvas, chunked, clamp, damp, fbm, handOver, lent, lerp, noise2, rng, sliced, smooth, type Building, type Frame, type Grade, type Later, type Pose, type ScreenHandle, type World } from "./util";
import { Photos } from "./photo";
import type { Quality } from "./quality";
import { Mirror } from "./mirror";
import { HATCH, SEDAN, VAN, vehicle, type Vehicle } from "./vehicles";
import type { PortalInfo } from "./voxelWorld";

/*
 * The second world: a Tashkent-style panel district decades after everybody
 * left. Gardens took the avenue back; only the screens still have power.
 */
const EYE = 1.72;
/** xAt(z) below, for the shader that keeps the asphalt open under the walker. */
const pathGLSL = "(-.9*smoothstep(-14.,-26.,P.z)*(1.-smoothstep(-34.,-44.,P.z))-1.7*smoothstep(-50.,-62.,P.z)*(1.-smoothstep(-84.,-100.,P.z))+.5*smoothstep(-32.,-42.,P.z)*(1.-smoothstep(-46.,-56.,P.z)))";
const END = -118;
const Y = new THREE.Vector3(0, 1, 0);

interface Block { side: -1 | 1; z: number; cols: number; floors: number; style: number; ruin?: [number, number, number]; tint: string; /** Its near end has fallen away and shows the flats. */ torn?: boolean }
const BLOCKS: Block[] = [
  { side: -1, z: 14, cols: 10, floors: 9, style: 0, tint: "#b7a88f" },
  { side: -1, z: -28, cols: 8, floors: 6, style: 1, ruin: [0, 6, 3.6], tint: "#a9a294", torn: true },
  { side: -1, z: -63, cols: 9, floors: 11, style: 2, ruin: [0, 11, 3.2], tint: "#b9a183", torn: true },
  { side: -1, z: -99, cols: 9, floors: 7, style: 0, ruin: [0, 7, 3.4], tint: "#a8a08f", torn: true },
  { side: 1, z: 16, cols: 9, floors: 7, style: 2, tint: "#ab9f8c" },
  { side: 1, z: -21, cols: 8, floors: 10, style: 0, ruin: [0, 10, 5.2], tint: "#b5a78e", torn: true },
  { side: 1, z: -55, cols: 7, floors: 5, style: 1, tint: "#a39d92" },
  { side: 1, z: -86, cols: 12, floors: 10, style: 2, tint: "#b3a48b" },
];
const FACE = 13;
/** Street trees: x, z, height, shape. */
const TREES: [number, number, number, number][] = [[-8.4, -9, 10.5, 3], [8.8, -17, 12.5, 11], [9.2, -36, 9, 5], [-9.6, -45, 11, 8], [-5.6, -58, 7, 21], [8.2, -84, 12, 14], [-9, -94, 12, 17], [6.8, -104, 9, 23]];

type City = World & { portal?: PortalInfo; shake: () => number; setHover: (s: string | null) => void };

export const createCityWorld = (src: [ScreenSource, ScreenSource, ScreenSource], name: string, quality: Quality, withPortal: boolean) => lent((later, end) => city(src, name, quality, withPortal, later, end));
function* city(src: [ScreenSource, ScreenSource, ScreenSource], name: string, quality: Quality, withPortal: boolean, later: Later, end: () => void): Building<City> {
  const { detail } = quality;
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0xffffff, 0.0031);
  fog.color = DAY.fog;
  scene.fog = fog;
  // The valley's sun, a little higher: it comes over the left-hand roofs from ahead.
  const sunDir = new THREE.Vector3(-0.5, 0.74, -0.45).normalize();
  const time = { value: 0 };
  // With photographs the shade, the haze and the glow are already in the picture.
  const shot = CITY_SHOTS.length > 0;
  const grade: Grade = { lift: new THREE.Color(0.002, 0.005, 0.007), gain: new THREE.Color(1.02, 1.0, 0.985), saturation: 1.16, contrast: 1.2, exposure: 1.3, vignette: shot ? 0.05 : 0.14, grain: 0.004, bloom: shot ? 0.02 : 0.13, rays: shot ? 0 : 0.3, crt: 0, ao: shot ? 0 : 0.75 };
  const photos = new Photos(CITY_SHOTS, CITY_SKY, grade, quality.tier === "low");
  later(() => photos.dispose());
  // Everything it needs from the network is asked for at once; the houses go up in the meantime.
  const tiles = shot ? loadSkins((k) => `/journey/city/${k}${quality.tier === "low" ? "-s" : ""}.webp`, SKIN_MEAN) : null, gone = new AbortController();
  const plants = shot ? leafPhotos(`/journey/city/plants${quality.tier === "low" ? "-s" : ""}.webp`, gone.signal) : null, views = photos.first();
  later(() => { gone.abort(); tiles?.dispose(); });
  const range = mountains(quality.tier === "low" ? 1536 : quality.tier === "mid" ? 2560 : 4096);
  later(() => range.dispose());
  const sky = cloudSky(DAY, sunDir, quality.tier === "low" ? 1024 : quality.tier === "mid" ? 2048 : 4096, { heap: 0.485, horizon: range.horizon, photo: photos });
  later(() => sky.dispose());
  // How finely the scene is being drawn is known best while it is.
  scene.onBeforeRender = (r) => { const to = r.getRenderTarget(); if (to) photos.sharp(to.height / r.domElement.height); };
  scene.add(sky.dome);
  const skin = prepareSurfaces(quality.tier === "low" ? 512 : 1024, quality.tier === "high" ? 4 : 1, { up: new THREE.Color(0.46, 0.58, 0.72), side: new THREE.Color(0.46, 0.51, 0.53) });
  scene.add(new THREE.HemisphereLight("#dcebf8", "#8b8c66", 1.7));
  const bounce = new THREE.DirectionalLight("#e2ecf3", 0.55);
  bounce.position.set(-0.3, 0.7, 1);
  scene.add(bounce);
  const sun = new THREE.DirectionalLight(DAY.sun, 5.4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality.shadow);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 46, bottom: -40, near: 1, far: 210 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const r = rng(404);
  const rnd = (a: number, b: number) => a + r() * (b - a);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v1 = new THREE.Vector3(1, 1, 1), vp = new THREE.Vector3();

  // ---------- ground ----------
  // Phones skip the mirrored pass; their puddles look the sky and the mountains up instead.
  const light = !quality.mirror;
  /** `fresh`: how far the mirror, drawn for this very frame, is to be seen. */
  const mirror = new Mirror(quality.mirror || 1), fresh = { value: 0 };
  later(() => { mirror.dispose(); skin.dispose(); });
  const POOLS = [[0.9, -9.5, 2.1, 1.5], [-1.9, -33, 1.7, 2.3], [1.1, -46, 2.3, 1.5], [-2.4, -67, 1.7, 2.8], [-0.6, -101, 2.4, 1.9]];
  const asphalt = weathered({
    color: "#7d7a72", color2: "#64625c", rough: 0.95, bump: 2.2, moss: 0.28, skins: ["asphalt", "meadow"],
    uniforms: { uT: time, uMirror: { value: light ? range.horizon.texture : mirror.target.texture }, uMirrorM: { value: mirror.matrix }, uRange: { value: range.horizon.texture }, uFresh: fresh },
    extra: /* glsl */ `
      float cr=crack(U*.42+wf(U*.8)*.7), c2=crack(U*1.5+4.); float ck=max(1.-smoothstep(.01,.1,cr),(1.-smoothstep(.005,.1,c2))*smoothstep(.48,.66,big)*.8);
      float nr=1.-smoothstep(3.,14.,length(P-cameraPosition)); float chips=smoothstep(.5,.85,wn(U*42.))*nr; col*=.9+.22*chips; hgt+=chips*.16; col*=skinAsphalt(U/1.5);
      float paint=(1.-smoothstep(.07,.1,abs(P.x+.1)))*step(.45,fract(P.z*.16)); col=mix(col,vec3(.72,.7,.64),paint*smoothstep(.45,.6,fine)*.7);
      float path=abs(P.x-${pathGLSL}); float edge=wf(U*.55+2.)*2.6+wf(U*2.1)*.9; float soil=smoothstep(.0,.55,path-1.55-edge*.62+1.05); soil=max(soil,ck*smoothstep(.38,.6,wf(U*.6+60.)));
      vec3 earth=mix(vec3(.13,.105,.07),vec3(.24,.2,.13),fine); float gr=wf(U*9.); vec3 turf=mix(vec3(.07,.1,.028),vec3(.23,.27,.085),gr);
      vec3 gnd=mix(earth,turf,smoothstep(.32,.52,wf(U*1.3+8.)+soil*.12)); gnd*=skinMeadow(U/1.5); col=mix(col,gnd,soil); hgt=mix(hgt-ck*1.4,.4+gr*1.3,soil); col=mix(col,earth*.6,ck*(1.-soil));
      float pd=-1.; ${POOLS.map(([x, z, a, b]) => `pd=max(pd,1.-length((P.xz-vec2(${x.toFixed(2)},${z.toFixed(2)}))/vec2(${a.toFixed(2)},${b.toFixed(2)})));`).join("")}
      float shore=pd+(wf(U*1.4+3.)-.5)*.75; float wet=smoothstep(-.12,.16,shore); pd=smoothstep(.13,.19,shore);
      col*=1.-.5*wet; rg-=.35*wet;
      if(pd>0.){ vec3 V=normalize(cameraPosition-P); float fr=.05+.95*pow(1.-clamp(V.y,0.,1.),4.); vec2 rip=(vec2(wn(U*5.+uT*.6),wn(U*5.+9.-uT*.5))-.5)*.006;
        vec3 d_=vec3(-V.x+rip.x*6.,V.y,-V.z+rip.y*6.); vec2 q_=vec2(atan(d_.x,-d_.z)/2.9+.5,(d_.y+.02)/.46); vec3 rf=mix(vec3(.7,.8,.86),vec3(.16,.36,.66),smoothstep(0.,.55,d_.y)); if(q_.y<1.){ vec4 l_=textureLod(uRange,q_,0.); rf=mix(rf,l_.rgb*l_.rgb*1.5,l_.a); }
        ${light ? "" : "if(uFresh>0.){ vec4 mp=uMirrorM*vec4(P,1.); rf=mix(rf,textureLod(uMirror,mp.xy/mp.w+rip,0.).rgb,uFresh); }"}
        col=mix(col,vec3(.035,.04,.032),pd*.9); hgt=mix(hgt,.4,pd); rg+=pd*.3; gE=rf*pd*(fr*.75+.12); }`,
  });
  // Verges rise into soft mounds away from the trodden line.
  const groundY = (x: number, z: number) => {
    const d = Math.abs(x - xAt(z));
    return smooth(2.2, 6.5, d) * (0.1 + fbm(x * 0.22 + 5, z * 0.2, 3) * 0.62) * (1 - smooth(11.6, 12.8, Math.abs(x)) * 0.8) * (1 - smooth(END + 7, END + 2, z));
  };
  // Fine mesh only between the houses; beyond them a flat field will do.
  const land = new THREE.PlaneGeometry(27.6, 200, ...(quality.tier === "high" ? [46, 330] : [36, 220])).rotateX(-Math.PI / 2).translate(0, 0, -76);
  yield;
  for (let i = 0; i < land.attributes.position.count; i++) {
    if (i % 6000 === 5999) yield;
    land.attributes.position.setY(i, groundY(land.attributes.position.getX(i), land.attributes.position.getZ(i)));
  }
  yield;
  land.computeVertexNormals();
  yield;
  const lane = new THREE.Mesh(land, asphalt);
  lane.renderOrder = -1;
  lane.receiveShadow = true;
  const road = yield* sliced(lane, 40);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2).translate(0, -0.04, -170), asphalt);
  field.receiveShadow = true;
  field.renderOrder = -1;
  road.add(field);
  scene.add(road);
  const paving = weathered({
    color: "#a59b88", color2: "#8a8475", rough: 0.92, bump: 1.4, moss: 0.72, skins: ["concrete"],
    extra: `col*=skinConcrete(U/1.7); if(A.y>.6){ vec2 t=U/.62; vec2 f=fract(t); float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)); float j=1.-smoothstep(.02,.055,e); float id=wh(floor(t)); col*=.82+.3*id; col=mix(col,vec3(.06,.08,.03),j*.8); hgt-=j; hgt+=id*.7; }`,
  });
  const walks = new THREE.Mesh(merge([-1, 1].flatMap((s) => [box(7.4, 0.62, 180, s * 10.4, 0, -72), box(0.26, 0.68, 180, s * 6.58, 0, -72)])), paving);
  walks.receiveShadow = true;
  walks.renderOrder = -2;
  scene.add(walks);
  const steel = weathered({ color: "#8a7a6a", color2: "#6d5a48", rough: 0.42, metal: 0.75, rust: 0.7, bump: 0.6 });
  const rail = weathered({ color: "#6e6358", color2: "#4b4038", rough: 0.72, metal: 0.45, rust: 0.8, bump: 0.8, moss: 0.4 });
  scene.add(new THREE.Mesh(merge([1.85, 3.35].map((x) => box(0.09, 0.07, 180, x, 0.02, -72))), rail));

  // ---------- panel blocks ----------
  const concrete = weathered({ color: "#b9b0a0", color2: "#8f887b", rough: 0.93, bump: 1.6, moss: 0.4, streak: 1, skins: ["concrete", "brick"], extra: `col*=skinConcrete(U/2.+vId*3.); col*=mix(vec3(.9,.95,1.02),vec3(1.08,1.,.9),vId); float ck=1.-smoothstep(.008,.03,crack(U*.45+vId*9.)); col*=1.-.55*ck*smoothstep(.52,.62,big);
      float peel=smoothstep(.57,.6,wf(U*.5+3.)*.72+fine*.3); if(peel>0.&&A.y<.6){ vec2 bq=U/vec2(.25,.078); bq.x+=.5*mod(floor(bq.y),2.); vec2 bf=abs(fract(bq)-.5); float mo_=max(smoothstep(.44,.48,bf.x),smoothstep(.36,.46,bf.y)); vec3 br=mix(vec3(.36,.17,.11),vec3(.5,.27,.17),wh(floor(bq))); br=mix(br,vec3(.42,.38,.32),mo_); if(uSmBrick.w>.5) br=vec3(.4,.21,.145)*skinBrick(U/1.5); col=mix(col,br*(.75+.5*grit),peel); hgt=mix(hgt,-.9-mo_*.8+wh(floor(bq))*.3,peel); }` });
  const pale = weathered({ color: "#d8ccb4", color2: "#b8a98c", rough: 0.9, bump: 0.9, moss: 0.3, streak: 0.8, skins: ["concrete"], extra: `col*=skinConcrete(U/2.+vId*3.); if(vId>.62) col=mix(col,vec3(.12,.36,.38)*(.7+.6*fine),.72*smoothstep(.36,.6,fine+big*.4));` });
  // Lattices have no backs, so their shadow comes from the front.
  pale.shadowSide = THREE.FrontSide;
  const pane = weathered({
    color: "#1b2226", color2: "#0d1012", rough: 0.12, bump: 0.12, env: 1.3,
    extra: `float br=step(.52,wn(floor(U*.62)+vId*31.)); float sh=crack(U*1.3+vId*13.); float hole=br*smoothstep(.1,.12,sh)*step(.42,wn(U*.9+vId*7.)); col=mix(col,vec3(.012,.012,.01),hole); rg+=hole*.9; float dirt=smoothstep(.3,.8,fine); col+=vec3(.07,.065,.045)*dirt; rg+=dirt*.35;`,
  });
  const joinery = weathered({ color: "#8c8371", color2: "#5f5a4e", rough: 0.8, bump: 0.5, rust: 0.5 });
  const kinds = ["window", "balcony", "screen"] as const;
  const mats: Record<(typeof kinds)[number], THREE.Matrix4[]> = { window: [], balcony: [], screen: [] };
  const rooms: THREE.Matrix4[] = [];
  const roofs: THREE.Matrix4[] = [];
  const flats: Record<1 | -1, THREE.Matrix4[]> = { 1: [], [-1]: [] };
  const DEPTH = 11;
  const placed: { b: Block; q: THREE.Quaternion; has: (c: number, f: number) => boolean }[] = [];
  for (const b of BLOCKS) {
    const rot = new THREE.Quaternion().setFromAxisAngle(Y, (-b.side * Math.PI) / 2);
    const has = (c: number, f: number) => {
      if (f < 0 || f >= b.floors || c < 0 || c >= b.cols) return false;
      if (!b.ruin) return true;
      const [rc, rf, rad] = b.ruin;
      return Math.hypot(c + 0.5 - rc, (f + 0.5 - rf) * 0.95) > rad * (0.78 + noise2(c * 1.7 + b.z, f * 1.3) * 0.5);
    };
    placed.push({ b, q: rot, has });
    for (let c = 0; c < b.cols; c++)
      for (let f = 0; f < b.floors; f++) {
        if (!has(c, f)) continue;
        const z = b.z - (c + 0.5) * CELL_W, y = 0.2 + (f + 0.5) * CELL_H;
        const col = (c + b.style) % 4;
        const kind = f === 0 ? "window" : b.style === 1 ? (c % 2 ? "balcony" : "window") : col === 0 ? "screen" : col === 2 ? "balcony" : b.style === 2 && f % 3 === 2 ? "screen" : "window";
        mats[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(b.side * FACE, y, z), rot, v1));
        (b.torn && !has(c - 1, f) ? flats[b.side] : rooms).push(new THREE.Matrix4().compose(new THREE.Vector3(b.side * (FACE + 1.45 + DEPTH / 2), y, z), rot, v1));
        if (!has(c, f + 1)) roofs.push(new THREE.Matrix4().compose(new THREE.Vector3(b.side * (FACE + 5.4), y + CELL_H / 2, z), rot, new THREE.Vector3(1, b.floors - 1 === f ? 1 : 0.5, 1)));
      }
  }
  // Phones pay more for a draw call than for a few hidden triangles.
  const span = quality.tier === "low" ? 75 : 40;
  /** One instanced mesh per stretch of the avenue, so what is behind the visitor costs nothing. */
  function* inst(g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], cast = true, far?: THREE.BufferGeometry | null, order = -4) {
    const mesh = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((x, i) => mesh.setMatrixAt(i, x));
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    // Small parts stay out of the puddle mirror (layer 0 only).
    if (!cast) mesh.layers.set(1);
    yield;
    scene.add(yield* chunked(mesh, span, far ? { geometry: far, from: 52 } : undefined));
  }
  yield;
  for (const k of kinds) {
    const g = bay(k), far = bay(k, true);
    yield* inst(g.wall, concrete, mats[k]);
    yield* inst(g.glass, pane, mats[k], false, null, -5);
    yield* inst(g.frame, joinery, mats[k], false, null, -5);
    if (g.screen) yield* inst(g.screen, pale, mats[k], true, far.screen, -5);
  }
  yield* inst(new THREE.BoxGeometry(CELL_W, CELL_H, DEPTH), concrete, rooms, true, null, -3);
  yield* inst(box(CELL_W + 0.1, 0.62, DEPTH + 1.8, 0, 0.25, 0), concrete, roofs);
  const paper = weathered({
    color: "#ffffff", color2: "#e4ddcc", rough: 0.95, bump: 0.5, streak: 0.7, side: THREE.DoubleSide,
    extra: `vec3 pa=vId<.2?vec3(.1,.33,.35):vId<.4?vec3(.6,.4,.15):vId<.6?vec3(.47,.2,.17):vId<.8?vec3(.27,.36,.2):vec3(.5,.44,.34); vec2 w_=abs(fract(U*vec2(2.2,1.6)+vec2(.5*mod(floor(U.y*1.6),2.),0.))-.5); float pat=1.-smoothstep(.02,.05,abs(w_.x+w_.y-.3)); col*=mix(pa,pa*1.7+.05,pat*.55);
      float gone=smoothstep(.55,.6,wf(U*.8+vId*9.)*.7+fine*.34); col=mix(col,vec3(.34,.31,.27)*(.7+.6*fine),gone); hgt-=gone;`,
  });
  const things = weathered({ color: "#ffffff", color2: "#cfc6b4", rough: 0.88, bump: 0.6, moss: 0.35, extra: "col*=vId<.3?vec3(.33,.2,.11):vId<.55?vec3(.42,.15,.12):vId<.8?vec3(.13,.29,.31):vec3(.44,.36,.24);" });
  for (const s of [-1, 1] as const) {
    if (!flats[s].length) continue;
    // On either side of the avenue the visitor looks in from +z.
    const g = openRoom(s, DEPTH);
    yield* inst(g.shell, concrete, flats[s]);
    yield* inst(g.paper, paper, flats[s], false);
    yield* inst(g.things, things, flats[s], false);
  }

  /** Sunlight reaching a point, 0..1: walks toward the sun through buildings and tree crowns. */
  const sunlit = (p: THREE.Vector3) => {
    let open = 1;
    for (const [tx, tz, h] of TREES) {
      // Distance of the ray to the middle of the crown.
      const vx = tx - p.x, vy = h * 0.74 - p.y, vz = tz - p.z, along = vx * sunDir.x + vy * sunDir.y + vz * sunDir.z;
      if (along < h * 0.12) continue;
      const off = Math.hypot(vx - sunDir.x * along, vy - sunDir.y * along, vz - sunDir.z * along) / (h * 0.36);
      open *= 1 - 0.8 * smooth(1.05, 0.6, off);
    }
    for (let d = 0.7; d < 52 && open > 0.02; d += 1.3) {
      const x = p.x + sunDir.x * d;
      if (Math.abs(x) < FACE + 0.3) continue;
      if (Math.abs(x) > FACE + 13) break;
      const z = p.z + sunDir.z * d, f = Math.floor((p.y + sunDir.y * d - 0.2) / CELL_H);
      for (const { b, has } of placed) if (b.side * x > 0 && has(Math.floor((b.z - z) / CELL_W), f)) return 0;
    }
    return open;
  };

  // ---------- greenery ----------
  yield;
  let atlas: THREE.Texture | null = null;
  if (tiles) yield tiles.ready();
  if (plants) yield plants().then((t) => { atlas = t; });
  if (atlas) later(() => atlas!.dispose());
  else {
    // Without the photographed plants the painted ones do.
    const drawn = yield* borrowAtlas(quality.tier === "low" ? 0.5 : 1);
    later(drawn.release);
    atlas = drawn.atlas;
  }
  const glows: Glow[] = [];
  const lamps = new Lamps(glows, quality.tier === "high" ? 3 : 2);
  scene.add(...lamps.lights);
  const leafMat = leafMaterial(atlas, time, cityLook(sunDir, 0.035), lamps);
  const grassMat = leafMaterial(atlas, time, cityLook(sunDir, 0.07), lamps);
  // The curtains over the signs come off, so no picture is laid on them.
  const coverMat = leafMaterial(atlas, time, cityLook(sunDir, 0.035), lamps);
  if (shot) coverMat.color.setRGB(0.3, 0.27, 0.26);
  const ivy = new Foliage(), grass = new Foliage(), crowns = new Foliage();
  const grow = (to: Foliage, p: THREE.Vector3, ...card: [THREE.Quaternion, number, number, 0 | 1 | 2 | 3 | 4 | 5, number]) => to.add(p, ...card, sunlit(p));
  const e = new THREE.Euler();
  for (const { b, q: rot, has } of placed) {
    const len = b.cols * CELL_W, high = b.floors * CELL_H;
    const n = Math.round(len * high * 1.15 * lerp(0.55, 1.1, detail));
    for (let i = 0; i < n; i++) {
      if (i % 400 === 399) yield;
      const u = r() * len, h = Math.pow(r(), 1.25) * high;
      const c = Math.floor(u / CELL_W), f = Math.floor(h / CELL_H);
      if (!has(c, f)) continue;
      const edge = !has(c, f + 1) ? 0.2 : 0;
      const drape = fbm(u * 0.17 + b.z, h * 0.035 + b.side * 3, 3) + edge + 0.26 * Math.exp(-h * 0.22);
      if (drape < 0.56) continue;
      const out = 0.1 + r() * 0.45;
      const z = b.z - u;
      q.copy(rot).multiply(new THREE.Quaternion().setFromEuler(e.set(rnd(-0.55, 0.1), rnd(-0.7, 0.7), rnd(-0.5, 0.5))));
      const s = rnd(1.1, 2.1);
      grow(ivy, vp.set(b.side * (FACE - out), 0.3 + h, z).clone(), q.clone(), s, s * 1.12, r() < 0.8 ? 0 : 1, clamp(rnd(0.1, 0.75) + (drape - 0.6)));
    }
  }
  // Creeper on the end wall next to the mural, and grass everywhere the road cracked.
  const grassN = Math.round(46000 * lerp(0.22, 1, detail));
  for (let i = 0; i < grassN; i++) {
    if (i % 1500 === 0) yield;
    // Denser where the visitor walks past, thinner toward the far end.
    const z = 11 - Math.pow(r(), 0.92) * 142;
    const s = r() < 0.5 ? -1 : 1;
    const x = s * (1 + Math.pow(r(), 0.8) * 12.4);
    const d = Math.abs(x - xAt(z));
    const patch = fbm(x * 0.42 + 9, z * 0.3, 3);
    const cover = smooth(1.3, 3.4, d + (patch - 0.5) * 3.4);
    if (r() > cover * (0.35 + patch * 1.05)) continue;
    if (POOLS.some(([px, pz, pa, pb]) => Math.hypot((x - px) / pa, (z - pz) / pb) < 1.02)) continue;
    const kind = r();
    const flower = fbm(x * 0.5 + 40, z * 0.35, 2) > 0.72 && kind < 0.34;
    const k: 2 | 3 | 4 | 5 = flower ? 5 : kind > 0.955 && d > 4 ? 3 : kind > 0.82 ? 4 : 2;
    const h = (k === 5 ? rnd(0.4, 0.62) : k === 4 ? rnd(0.6, 1.1) : k === 3 ? rnd(0.7, 1.1) : rnd(0.28, 0.72)) * (0.55 + cover * 0.55) * (0.75 + patch * 0.55);
    q.setFromAxisAngle(Y, r() * 6.28);
    const tall = Math.abs(x) > 6.5 ? Math.max(groundY(x, z), 0.31) : groundY(x, z);
    grow(grass, new THREE.Vector3(x, tall + h * 0.39, z), q.clone(), h * (k === 3 ? 1.5 : 1.25), h, k, clamp(rnd(0.12, 0.85) + (patch - 0.5) * 0.7));
  }
  // Shrubs swallow the kerbs and the feet of the walls.
  for (let i = 0; i < 74; i++) {
    if (i % 12 === 0) yield;
    const s = i % 2 ? 1 : -1;
    const x = s * (i % 5 ? rnd(8.4, 12.6) : rnd(5.4, 7.4)), z = 8 - (i / 74) * 124 + rnd(-1.5, 1.5);
    const size = rnd(0.55, 1.35) * (Math.abs(x) < 8 ? 0.75 : 1);
    if (Math.abs(z + 9) < 1.5 && x < 0) continue;
    for (let n = 0; n < 34 * lerp(0.5, 1, detail); n++) {
      const v = new THREE.Vector3(r() - 0.5, r() * 0.8, r() - 0.5).normalize().multiplyScalar(size * Math.pow(r(), 0.35));
      q.setFromEuler(e.set(rnd(-0.8, 0.4), r() * 6.28, rnd(-0.5, 0.5)));
      const c = size * rnd(0.42, 0.75);
      grow(crowns, new THREE.Vector3(x + v.x, groundY(x, z) + 0.12 + v.y, z + v.z), q.clone(), c, c, i % 3 ? 1 : 0, clamp(0.12 + (v.y / size) * 0.6 + rnd(-0.12, 0.2)));
    }
  }
  const bark = weathered({ color: "#6b5a45", color2: "#4a3e30", rough: 0.95, bump: 2, moss: 0.8, extra: `float g_=wf(vec2((A.x>A.z?P.z:P.x)*9.,P.y*1.1)); col*=.55+.8*g_; hgt+=g_*1.6;` });
  function* plant(x: number, z: number, h: number, seed: number, y = 0): Building<void> {
    const t = yield* tree(seed, h, 0.95);
    const w = new THREE.Mesh(t.wood, bark);
    w.position.set(x, y, z);
    w.castShadow = w.receiveShadow = true;
    w.renderOrder = -6;
    scene.add(w);
    for (const tip of t.tips) {
      const k = Math.max(1, Math.round(4 * lerp(0.6, 1.15, detail)));
      for (let i = 0; i < k; i++) {
        const o = new THREE.Vector3(rnd(-1, 1), rnd(-0.7, 0.8), rnd(-1, 1)).multiplyScalar(h * 0.065);
        q.setFromEuler(e.set(rnd(-0.9, 0.9), r() * 6.28, rnd(-0.6, 0.6)));
        const s = h * rnd(0.105, 0.17);
        grow(crowns, tip.clone().add(o).add(w.position), q.clone(), s, s, 1, clamp(0.25 + (tip.y / h) * 0.55 + rnd(-0.2, 0.25)));
      }
    }
  }
  for (const [x, z, h, seed] of TREES) {
    yield;
    yield* plant(x, z, h, seed);
  }

  // Cables across the avenue, with vines hanging from them.
  const wires: THREE.BufferGeometry[] = [];
  for (const [z, h, sag, dz] of [[-14, 10, 1.3, 3], [-33, 9, 1.8, -4], [-50, 11, 1.4, 2], [-72, 9.5, 2.1, 5], [-96, 10, 1.6, -3]] as const) {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-FACE, h, z), new THREE.Vector3(0, h - sag * 2, z + dz / 2), new THREE.Vector3(FACE, h + 0.6, z + dz));
    wires.push(new THREE.TubeGeometry(c, 24, 0.022, 5));
    for (let i = 0; i < 26; i++) {
      const p = c.getPoint(clamp((r() + (r() < 0.6 ? r() * 0.3 : 0)) * 0.9 + 0.05));
      const s = rnd(0.5, 1.15);
      q.setFromEuler(e.set(0, r() * 6.28, rnd(-0.2, 0.2)));
      grow(ivy, p.add(new THREE.Vector3(0, -s * 0.55, 0)), q.clone(), s * 0.8, s * 1.5, 0, rnd(0.3, 0.9));
    }
  }
  scene.add(new THREE.Mesh(merge(wires), new THREE.MeshStandardMaterial({ color: "#1c1a17", roughness: 0.8 })));

  // Lamp posts: a tall stem with two drooping petals.
  {
    const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.07, 0.13, 7.6, 10).translate(0, 3.8, 0), new THREE.CylinderGeometry(0.2, 0.24, 0.9, 10).translate(0, 0.45, 0)];
    for (const s of [-1, 1]) {
      const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 7.4, 0), new THREE.Vector3(s * 0.5, 8.5, 0), new THREE.Vector3(s * 1.5, 8.1, 0));
      parts.push(new THREE.TubeGeometry(c, 10, 0.05, 6), new THREE.SphereGeometry(0.3, 12, 8, 0, 6.3, 0, 1.6).scale(1.5, 0.6, 0.8).translate(s * 1.65, 7.95, 0));
    }
    const list = [[-6.95, -4, 0], [6.95, -26, 0.03], [-6.95, -39, -0.05], [6.95, -61, 0.13], [-6.95, -82, 0.02], [6.95, -98, -0.04]].map(([x, z, tilt]) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0.1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, x > 0 ? 0.1 : -0.1, tilt * 0.8)), v1));
    yield* inst(merge(parts), steel, list, true, null, -6);
  }

  // ---------- abandoned cars ----------
  {
    const shapes: Vehicle[] = [], distant: Vehicle[] = [];
    for (const s of [SEDAN, HATCH, VAN]) { yield; shapes.push(yield* vehicle(s, quality.tier === "high" ? 2 : 1)); yield; distant.push(yield* vehicle(s, 0)); }
    yield;
    const paints = ["#8fa3a6", "#a9543c", "#cfc8b6", "#5f7788", "#b39a5e", "#7d8f7a"];
    const glassM = weathered({ color: "#39444a", color2: "#1c2326", rough: 0.1, bump: 0.12, env: 1.5, extra: `float d_=smoothstep(.35,.8,fine*.7+big*.3); col=mix(col,vec3(.33,.31,.25),d_*.55); rg+=d_*.55; float w_=crack(U*2.2+vId*9.); col+=vec3(.25)*(1.-smoothstep(.004,.02,w_))*smoothstep(.6,.7,big);` });
    const rubber = weathered({ color: "#2c2a27", color2: "#1d1c1a", rough: 0.92, bump: 0.6, moss: 0.25 });
    const chrome = weathered({ color: "#9b978e", color2: "#6f695f", rough: 0.4, metal: 0.7, rust: 0.8, bump: 0.4 });
    const lampM = weathered({ color: "#8d8c84", color2: "#5f5c52", rough: 0.12, bump: 0.15, env: 1.3 });
    const tailM = weathered({ color: "#7a1f17", color2: "#54130f", rough: 0.25, bump: 0.15 });
    const cars: [number, number, number, number, number][] = [
      [-3.9, -7.5, 0.22, 0, 0], [4.3, -13.5, 2.86, 1, 1], [-5.6, -15.5, -0.2, 4, 2], [5.7, -24, 0.12, 2, 0], [3.7, -31, 3.5, 3, 1], [-5.3, -37, 0.08, 2, 1],
      [-3.7, -43.5, -0.42, 5, 0], [4.6, -55.5, 0.06, 3, 0], [-6, -60, 3.2, 1, 0], [-5.4, -73, 0.34, 0, 2], [-4.6, -87, 3.3, 4, 0], [4.7, -90, -2.7, 5, 1], [4.4, -103, 0.2, 2, 2], [-4.9, -106, 2.9, 3, 1],
    ];
    cars.forEach(([x, z, a, p, k], i) => {
      const c = shapes[k];
      const g = new THREE.LOD(), close = new THREE.Group(), away = new THREE.Group();
      const body = weathered({
        color: paints[p], color2: paints[p], rough: 0.42, metal: 0.15, bump: 0.4, moss: 0.5, rust: 0.95, streak: 0.9, env: 1.1, side: THREE.DoubleSide,
        extra: `float dust_=smoothstep(.2,.95,N.y)*smoothstep(.2,.55,wf(U*1.9+2.)); col*=.8; col=mix(col,mix(vec3(.2,.155,.095),vec3(.33,.28,.19),grit),dust_*.8); rg+=dust_*.5+.12*fine; float low_=exp(-max(P.y-.25,0.)*4.5); col=mix(col,vec3(.2,.16,.11),low_*.65); rg+=low_*.4;`,
      });
      for (const [geo, mat] of [[c.paint, body], [c.glass, glassM], [c.dark, rubber], [c.metal, chrome], [c.lamps, lampM], [c.tail, tailM]] as const) {
        const m = new THREE.Mesh(geo, mat);
        const big = geo === c.paint || geo === c.dark;
        m.castShadow = big;
        m.receiveShadow = true;
        // Lamps, trim and glass are not missed in a puddle or a shadow.
        if (!big) m.layers.set(1);
        close.add(m);
      }
      for (const [geo, mat] of [[distant[k].paint, body], [distant[k].glass, glassM], [distant[k].dark, rubber]] as const) {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = true;
        away.add(m);
      }
      g.addLevel(close, 0).addLevel(away, 30, 0.08);
      for (const m of [...close.children, ...away.children]) m.renderOrder = -12;
      g.position.set(x, groundY(x, z) - 0.12, z);
      g.rotation.set(0.02 * ((i % 3) - 1), a, 0.035 * ((i % 4) - 1.5));
      scene.add(g);
      for (let n = 0; n < 60 * lerp(0.5, 1, detail); n++) {
        const t = r() * 6.28;
        const h = rnd(0.35, 0.95);
        q.setFromAxisAngle(Y, r() * 6.28);
        const o = new THREE.Vector3(Math.cos(t) * rnd(1, 1.35), 0, Math.sin(t) * rnd(2.2, 2.7)).applyAxisAngle(Y, a).add(g.position);
        o.y = groundY(o.x, o.z) + h * 0.44;
        grow(grass, o, q.clone(), h * 1.25, h, r() < 0.15 ? 4 : 2, rnd(0.2, 0.9));
      }
      if (i % 3 === 0) for (let n = 0; n < 20; n++) {
        const roof = r() < 0.4;
        q.setFromEuler(e.set(-1.45 + rnd(-0.16, 0.16), r() * 6.28, 0));
        grow(ivy, new THREE.Vector3(rnd(-0.6, 0.6), roof ? 1.5 : rnd(0.95, 1), roof ? rnd(-0.6, 0.2) : rnd(-2.1, -1.5)).applyAxisAngle(Y, a).add(g.position), q.clone(), rnd(0.35, 0.7), rnd(0.35, 0.7), 0, rnd(0.2, 0.8));
      }
    });
  }

  yield;
  // ---------- the last tram ----------
  {
    const t = tram();
    const g = new THREE.Group();
    const red = weathered({ color: "#a8402c", color2: "#8a3426", rough: 0.5, metal: 0.2, bump: 0.5, moss: 0.5, rust: 0.75, streak: 0.8 });
    const cream = weathered({ color: "#d9cba8", color2: "#bba983", rough: 0.55, metal: 0.15, bump: 0.5, moss: 0.65, rust: 0.55, streak: 0.9 });
    const gl = weathered({ color: "#39433f", color2: "#1a201e", rough: 0.14, bump: 0.15, extra: `float d_=smoothstep(.35,.8,fine); col+=vec3(.13,.12,.08)*d_; rg+=d_*.5;`, env: 1.3 });
    const dk = weathered({ color: "#2a2723", rough: 0.8, rust: 0.8, metal: 0.3 });
    for (const [geo, mat] of [[t.low, red], [t.high, cream], [t.glass, gl], [t.dark, dk]] as const) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.renderOrder = -6;
      g.add(m);
    }
    g.position.set(2.75, 0, -74);
    g.rotation.set(0, 0.07, -0.028);
    scene.add(g);
    for (let k = 0; k < 150; k++) {
      const z = rnd(-6.4, 6.4), over = r() < 0.5;
      const x = over ? rnd(-1.1, 1.1) : (r() < 0.75 ? -1 : 1) * 1.32;
      const y = over ? 3.05 : 2.95 - Math.pow(r(), 1.6) * 2.1 * smooth(0.36, 0.62, noise2(z * 0.5, 3.3));
      q.setFromEuler(e.set(over ? -1.3 : rnd(-0.2, 0.2), over ? r() * 6 : (x < 0 ? -1 : 1) * 1.57 + rnd(-0.4, 0.4), 0));
      grow(ivy, new THREE.Vector3(x, y, z).applyEuler(g.rotation).add(g.position), q.clone(), rnd(0.6, 1.15), rnd(0.6, 1.2), r() < 0.75 ? 0 : 1, rnd(0.2, 0.85));
    }
  }

  // ---------- rubble ----------
  {
    const list: THREE.Matrix4[] = [];
    for (const [cx, cz, n, spread] of [[-11, -31, 110, 4.2], [11, -25, 130, 4.6], [-11, -101, 70, 3.6]] as const)
      for (let i = 0; i < n * lerp(0.6, 1, detail); i++) {
        const a = r() * 6.28, d = Math.pow(r(), 0.7) * spread, s = rnd(0.12, 0.75) * (1.25 - d / spread / 1.4);
        q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6));
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + Math.cos(a) * d * 0.7, 0.15 + (1 - d / spread) * 1.5 * r(), cz + Math.sin(a) * d), q, new THREE.Vector3(s * rnd(0.7, 2.2), s * 0.6, s)));
      }
    // Whole wall panels among it, thrown flat or leaning.
    for (const [cx, cz, n] of [[-10.6, -27.5, 9], [10.8, -20.5, 10], [-10.8, -62, 6], [-10.4, -98, 7]] as const)
      for (let i = 0; i < n; i++) {
        q.setFromEuler(e.set(rnd(-0.5, 0.5), rnd(0, 6), rnd(-0.6, 0.6)));
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + rnd(-2.6, 2.6), rnd(0.2, 1.5), cz + rnd(-3.4, 2.4)), q, new THREE.Vector3(rnd(1.4, 3.2), rnd(0.14, 0.22), rnd(1.2, 2.8))));
      }
    yield* inst(new THREE.BoxGeometry(1, 1, 1), concrete, list);
  }

  // ---------- bus shelter with a mosaic sun ----------
  {
    const s = shelter(), at = new THREE.Vector3(9.3, 0.3, -27.2);
    const mosaic = weathered({
      color: "#ffffff", color2: "#eee6d6", rough: 0.4, bump: 0.5, streak: 0.5, env: 1.2,
      extra: `vec2 m_=vec2(P.z+27.2,P.y-1.75), t_=m_/.062; vec2 g_=abs(fract(t_)-.5); m_=(floor(t_)+.5)*.062; float r_=length(m_), a_=atan(m_.y,m_.x), one=wh(floor(t_));
        float ray=.62+.2*cos(a_*16.); vec2 k_=abs(m_); float s_=min(max(k_.x,k_.y),(k_.x+k_.y)*.7071);
        vec3 sea=mix(vec3(.02,.2,.32),vec3(.05,.42,.45),.5+.5*sin(m_.x*3.+m_.y*7.)), sun_=vec3(.86,.5,.09); vec3 c_=mix(sea,vec3(.82,.76,.6),step(abs(m_.y+.86+.07*sin(m_.x*9.)),.07));
        c_=mix(c_,sun_,step(r_,ray)*step(.36,r_)); c_=mix(c_,vec3(.62,.13,.08),step(s_,.3)); c_=mix(c_,vec3(.9,.84,.7),step(s_,.17)); c_=mix(c_,vec3(.9,.84,.7),step(abs(r_-.98),.05));
        c_*=.72+.5*one; c_=mix(c_,vec3(.3,.28,.25),smoothstep(.4,.46,max(g_.x,g_.y))); float off_=smoothstep(.6,.64,wf(U*1.3+7.)*.7+fine*.34); col*=mix(c_,vec3(.36,.33,.29)*(.7+.6*fine),off_); hgt=mix(hgt,-1.,off_); rg+=off_*.5;`,
    });
    const g = new THREE.Group();
    const wall = new THREE.Mesh(s.concrete, concrete), tiles = new THREE.Mesh(s.mosaic, mosaic);
    wall.castShadow = wall.receiveShadow = tiles.receiveShadow = true;
    g.add(wall, tiles);
    wall.renderOrder = tiles.renderOrder = -6;
    g.position.copy(at);
    g.rotation.y = -Math.PI / 2;
    scene.add(g);
    for (let n = 0; n < 34; n++) {
      const x = rnd(-3, 3), over = r() < 0.6;
      q.setFromEuler(e.set(over ? -1.3 : rnd(-0.3, 0.2), r() * 6, 0));
      grow(ivy, new THREE.Vector3(x, over ? 3.2 : rnd(1.9, 2.9), over ? rnd(-1, 1.2) : 1.5).applyEuler(g.rotation).add(at), q.clone(), rnd(0.5, 1), rnd(0.5, 1.1), r() < 0.7 ? 0 : 1, rnd(0.2, 0.8));
    }
  }

  // Broken floor slabs and bent reinforcement along the torn edges.
  {
    const slabs: THREE.Matrix4[] = [], rods: THREE.BufferGeometry[] = [];
    for (const { b, has } of placed) {
      if (!b.ruin) continue;
      yield;
      for (let c = 0; c < b.cols; c++)
        for (let f = 0; f <= b.floors; f++) {
          if (has(c, f) || !(has(c, f - 1) || has(c + 1, f) || has(c - 1, f))) continue;
          const z = b.z - (c + 0.5) * CELL_W, y = 0.2 + f * CELL_H;
          for (let n = 0; n < 4; n++) {
            q.setFromEuler(e.set(rnd(-0.7, 0.7), rnd(-0.3, 0.3), rnd(-0.75, 0.75)));
            slabs.push(new THREE.Matrix4().compose(new THREE.Vector3(b.side * (FACE + rnd(0.2, 5)), y + rnd(-0.1, 1.7), z + rnd(-1.4, 1.4)), q, new THREE.Vector3(rnd(0.7, 2.4), rnd(0.12, 0.24), rnd(0.6, 2.2))));
          }
          for (let n = 0; n < 5; n++) {
            const p = new THREE.Vector3(b.side * (FACE + rnd(-0.1, 3)), y + rnd(0, 0.4), z + rnd(-1.5, 1.5));
            const o = new THREE.Vector3(-b.side * rnd(0.1, 0.8), rnd(0.4, 1.3), rnd(-0.6, 0.6));
            rods.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, p.clone().add(o), p.clone().add(new THREE.Vector3(o.x * 2.4, o.y * rnd(0.3, 1.4), o.z * 2.4))), 6, 0.014, 4));
          }
        }
    }
    yield* inst(new THREE.BoxGeometry(1, 1, 1), concrete, slabs);
    yield;
    const m = new THREE.Mesh(merge(rods), rail);
    m.castShadow = true;
    scene.add(m);
  }

  yield;
  // ---------- the city beyond ----------
  const beyond = landmarks();
  beyond.children.forEach((o) => (o.renderOrder = -2));
  scene.add(beyond);

  // ---------- turquoise dome closing the view ----------
  {
    const d = dome();
    const tile = weathered({ color: "#1f8f94", color2: "#2aa7a0", rough: 0.28, bump: 0.3, moss: 0.25, streak: 0.2, env: 1.2, extra: `float an=atan(P.x-26.,P.z+178.); vec2 t=vec2(an*48.,P.y*3.2); vec2 f=abs(fract(t)-.5); float g_=smoothstep(.42,.5,max(f.x,f.y)); col*=.75+.5*wh(floor(t)); col*=1.-.45*g_; float lost=smoothstep(.62,.66,wf(vec2(an*9.,P.y*.4))); col=mix(col,vec3(.42,.34,.24),lost); rg+=lost*.6;` });
    const drumM = weathered({ color: "#c7ab7c", color2: "#a98d62", rough: 0.85, bump: 0.8, moss: 0.3, streak: 0.8, extra: `float an=atan(P.x-26.,P.z+178.); vec2 t=vec2(an*16.,P.y*.55); vec2 f=abs(fract(t)-.5)*2.; float s1=max(f.x,f.y), s2=(f.x+f.y)*.707; float ln=max(1.-smoothstep(.03,.07,abs(s1-.62)),1.-smoothstep(.03,.07,abs(s2-.62))); col=mix(col,vec3(.05,.27,.38),ln*.85);` });
    const g = new THREE.Group();
    const dm = new THREE.Mesh(d.dome, tile);
    dm.material.side = THREE.DoubleSide;
    g.add(dm, new THREE.Mesh(d.drum, drumM));
    g.scale.setScalar(1.9);
    g.position.set(26, 25, -178);
    const base = new THREE.Mesh(merge([box(44, 13, 40, 26, 6.5, -178), box(13, 21, 5, 26, 10.5, -157)]), drumM);
    for (const o of [...g.children, base]) o.renderOrder = -2;
    scene.add(g, base);
  }

  yield;
  // ---------- painted wall with the name ----------
  let mural: THREE.Texture | undefined;
  {
    const { c, g } = canvas(1024, 2048);
    g.fillStyle = "#000";
    g.fillRect(0, 0, 1024, 2048);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    const line = (txt: string, y: number, w: number) => {
      let s = 400;
      g.font = `900 ${s}px "Arial Black", Impact, sans-serif`;
      s *= w / g.measureText(txt).width;
      g.font = `900 ${s}px "Arial Black", Impact, sans-serif`;
      g.fillText(txt, 512, y);
    };
    const [a, b] = name.toUpperCase().split(" ");
    line(a, 700, 900);
    line(b ?? "", 930, 900);
    // An eight-point star above the name.
    g.lineWidth = 34;
    g.strokeStyle = "#fff";
    for (const k of [0, Math.PI / 4]) { g.save(); g.translate(512, 300); g.rotate(k); g.strokeRect(-130, -130, 260, 260); g.restore(); }
    const tex = handOver(new THREE.CanvasTexture(c));
    tex.anisotropy = 8;
    // White on black: one channel says it all, in a quarter of the memory.
    tex.format = THREE.RedFormat;
    mural = tex;
    const wall = weathered({ color: "#c3b59b", color2: "#a3967f", bump: 1, streak: 1, moss: 0.2, uniforms: { uMap: { value: tex } }, extra: `vec2 mu=vec2((P.x-14.4)/11.,(P.y-3.)/22.); float ink=texture2D(uMap,mu).r*step(0.,mu.x)*step(mu.x,1.)*step(0.,mu.y)*step(mu.y,1.); float worn=smoothstep(.3,.5,fine*.7+big*.5); vec3 bg=mix(vec3(.05,.27,.29),vec3(.07,.36,.36),fine); float field=step(.02,mu.x)*step(mu.x,.98)*step(.3,mu.y)*step(mu.y,.98); col=mix(col,bg,field*worn*.9); col=mix(col,vec3(.93,.83,.62),ink*worn*.95);` });
    // Paint on old plaster: it takes the light and the stains of the picture beneath.
    wall.userData.over = `{ vec2 mu=vec2((vPhoto.x-14.4)/11.,(vPhoto.y-3.)/22.); float ink=texture2D(uMap,mu).r*step(0.,mu.x)*step(mu.x,1.)*step(0.,mu.y)*step(mu.y,1.); float lum=dot(ph_.rgb,vec3(.3,.6,.1)); ph_.rgb=mix(ph_.rgb,vec3(1.,.9,.68)*min(lum*2.4,1.1),ink*smoothstep(.3,.46,wf(vPhoto.xy*1.7)*.7+wf(vPhoto.xy*.3)*.45)*.92); }`;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 30.5).translate(FACE + 1.45 + 5.5, 15.4, -85.94), wall);
    m.receiveShadow = true;
    m.renderOrder = -2;
    scene.add(m);
  }

  yield;
  // ---------- project screens under the ivy ----------
  const housing = weathered({ color: "#2f3230", color2: "#1f2120", rough: 0.6, metal: 0.5, rust: 0.55, bump: 0.5, moss: 0.4 });
  let shake = 0;
  class Sign implements ScreenHandle {
    slug: string;
    found = false;
    target = new THREE.Group();
    anchor: THREE.Vector3;
    hovered = false;
    private hover = 0;
    private hits = 0;
    private since = 0;
    private cover: THREE.InstancedMesh;
    private base: { p: THREE.Vector3; q: THREE.Quaternion; s: number; g: number; v: THREE.Vector3; w: number; y: number }[] = [];
    private gone = -1;
    /** Some of it is still in the air. */
    private falling = false;
    private light: Glow;
    screen: LiveScreen;
    constructor(s: ScreenSource, pos: THREE.Vector3, yaw: number, width: number, public window: [number, number], legs: boolean, phase: number) {
      this.slug = s.slug;
      const h = width / s.aspect;
      this.screen = new LiveScreen(s, width, fog, { gain: 1.25, crt: 0.12 });
      this.screen.mesh.position.z = 0.24;
      const g = this.target;
      const b = 0.16 + width * 0.012;
      const shell = new THREE.Mesh(merge([box(width + b * 2, h + b * 2, 0.4), box(width + b * 2, b, 0.62, 0, h / 2 + b / 2, 0.02), box(width + b * 2, b, 0.62, 0, -h / 2 - b / 2, 0.02), box(b, h + b * 2, 0.62, -width / 2 - b / 2, 0, 0.02), box(b, h + b * 2, 0.62, width / 2 + b / 2, 0, 0.02)]), housing);
      shell.castShadow = true;
      shell.renderOrder = -10;
      g.add(shell, this.screen.mesh);
      if (legs) {
        const drop = pos.y - h / 2;
        const l = new THREE.Mesh(merge([-1, 1].flatMap((k) => [box(0.22, drop + 0.4, 0.3, k * width * 0.36, -h / 2 - drop / 2, -0.05), box(0.1, drop * 0.9, 0.1).rotateX(0.35).translate(k * width * 0.36, -h / 2 - drop / 2, -0.8)])), steel);
        l.castShadow = true;
        g.add(l);
      } else {
        const l = new THREE.Mesh(merge([-1, 1].flatMap((k) => [box(0.16, 0.16, 5, k * width * 0.32, h * 0.3, -2.6), box(0.16, 0.16, 5, k * width * 0.32, -h * 0.3, -2.6)])), steel);
        g.add(l);
      }
      g.position.copy(pos);
      g.rotation.y = yaw;
      this.anchor = pos.clone().add(new THREE.Vector3(0, h / 2 + 0.4, 0));
      this.light = { position: new THREE.Vector3(0, 0, 2.4).applyQuaternion(g.quaternion).add(pos), color: new THREE.Color("#bfe4ff"), intensity: 0, reach: 16 };
      glows.push(this.light);
      // Power is still on: static flickers through the leaves.
      this.screen.target = 1;
      this.screen.noise = 1;
      // The curtain: leaf cards in three groups, each tap tears one off.
      const n = Math.round(104 * lerp(0.75, 1, detail));
      const f = new Foliage();
      for (let i = 0; i < n; i++) {
        const px = rnd(-0.54, 0.54);
        const hem = -0.36 - 0.3 * noise2(px * 5 + phase * 3, 7) ;
        const p = new THREE.Vector3(px * width, lerp(hem, 0.6, Math.pow(r(), 0.85)) * h, 0.42 + r() * 0.35);
        const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.4, 0.1), rnd(-0.5, 0.5), rnd(-0.6, 0.6)));
        const s0 = rnd(0.17, 0.3) * width * 0.8;
        f.add(p, qq, s0, s0, r() < 0.85 ? 0 : 1, rnd(0.15, 0.9), sunlit(p.clone().applyQuaternion(g.quaternion).add(pos)));
        this.base.push({ p, q: qq, s: s0, g: Math.floor(r() * 3), v: new THREE.Vector3(), w: rnd(-3, 3), y: p.y });
      }
      this.cover = f.build(coverMat);
      this.cover.frustumCulled = false;
      this.cover.renderOrder = -11;
      g.add(this.cover);
      // A few strands stay for good, around the frame.
      const keep = new Foliage();
      for (let i = 0; i < 34; i++) {
        const top = r() < 0.65;
        const p = new THREE.Vector3(top ? rnd(-0.55, 0.55) * width : (r() < 0.5 ? -1 : 1) * width * 0.535, top ? h * 0.5 + rnd(0, 0.35) : rnd(-0.5, 0.5) * h, 0.35);
        q.setFromEuler(e.set(rnd(-0.4, 0.1), rnd(-0.5, 0.5), rnd(-0.6, 0.6)));
        const s0 = rnd(0.1, 0.17) * width;
        keep.add(p, q.clone(), s0, s0, 0, rnd(0.2, 0.9), sunlit(p.clone().applyQuaternion(g.quaternion).add(pos)));
      }
      const strands = keep.build(leafMat);
      strands.renderOrder = -8;
      g.add(strands);
      g.traverse((o) => (o.userData.slug = this.slug));
      scene.add(g);
    }
    private tear(k: number) {
      for (const b of this.base) if (b.g === k) b.v.set(rnd(-1.6, 1.6), rnd(0.4, 2.6), rnd(1, 3.4));
      this.gone = Math.max(this.gone, k);
      this.falling = true;
    }
    hit() {
      if (this.found) return false;
      this.tear(this.hits++);
      shake = 0.35;
      this.screen.load();
      this.screen.target = 1;
      this.screen.noise = 1 - this.hits * 0.3;
      if (this.hits >= 3) { this.open(); return true; }
      return false;
    }
    reveal() { if (!this.found) { for (let k = this.hits; k < 3; k++) this.tear(k); this.open(); } }
    private open() { this.found = true; this.since = 0; this.screen.load(); this.screen.target = 1; }
    focus(out: Pose, aspect: number) { this.screen.focus(out, aspect); }
    browse(by: number) { this.screen.browse(by); }
    dispose() { this.screen.dispose(); }
    update(f: Frame, near: boolean) {
      if (near) this.screen.load();
      this.screen.update(f.time, f.dt, near);
      this.hover = damp(this.hover, this.hovered ? 1 : 0, 8, f.dt);
      if (this.found) { this.since += f.dt; this.screen.noise = damp(this.screen.noise, 0, 2.6, f.dt); }
      this.light.intensity = (this.found ? 26 : 12) * this.screen.on * (1 + 0.1 * Math.sin(f.time * 23));
      if (this.falling || this.hover > 0.01) {
        const floor = -this.target.position.y + 0.25;
        this.falling = false;
        this.base.forEach((b, i) => {
          if (b.g <= this.gone && b.p.y > floor) { this.falling = true; b.v.y -= 6.5 * f.dt; b.v.multiplyScalar(1 - 0.9 * f.dt); b.p.addScaledVector(b.v, f.dt); b.q.multiply(q.setFromAxisAngle(vp.set(0.4, 0.2, 1).normalize(), b.w * f.dt)); }
          const s = b.s * (1 + 0.07 * this.hover * Math.sin(f.time * 9 + i)) * (b.g <= this.gone ? clamp((b.p.y - floor) / 0.6 + 0.35) : 1);
          this.cover.setMatrixAt(i, m4.compose(b.p, b.q, vp.setScalar(s)));
        });
        this.cover.instanceMatrix.needsUpdate = true;
      }
    }
  }
  const signs: Sign[] = [];
  signs.push(new Sign(src[0], new THREE.Vector3(-7.4, 4.5, -29.5), 0.62, 6.4, [0.07, 0.31], true, 0.2));
  yield;
  signs.push(new Sign(src[1], new THREE.Vector3(7.9, 3.4, -50), -0.66, 5.4, [0.26, 0.5], true, 1.1));
  yield;
  signs.push(new Sign(src[2], new THREE.Vector3(-8.3, 6.2, -80), 0.6, 7.6, [0.5, 0.74], false, 2));
  yield;

  yield;
  // ---------- the wall of televisions ----------
  const origin = new THREE.Vector3(0, 0, END);
  const TV_W = 2.5, TV_H = 1.9;
  const surface = makePortalSurface(TV_W, TV_H, 1);
  surface.position.set(0, EYE, END - 0.08);
  const statics = makePortalSurface(1, 1, 1).material;
  {
    const veneer = weathered({ color: "#6a4327", color2: "#4d2f1b", rough: 0.5, bump: 0.7, moss: 0.35, extra: `float w_=wf(vec2(P.x*1.1+vId*5.,P.y*22.)); col*=.7+.6*w_;` });
    const plastic = weathered({ color: "#34322e", color2: "#26241f", rough: 0.45, bump: 0.35, moss: 0.3 });
    // The sets never move, so all of one kind become a single thing to draw.
    const kinds = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const set = (w: number, h: number, x: number, y: number, z: number, yaw: number, wood: boolean, lit: boolean, gate = false) => {
      const at = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), add = (m: THREE.Material, g: THREE.BufferGeometry) => { kinds.set(m, [...(kinds.get(m) ?? []), g.applyMatrix4(at)]); };
      const b = 0.13 * Math.min(1.4, w), side = w * 0.2;
      add(wood ? veneer : plastic, merge([box(w + b * 2 + side, b, 0.5, side / 2, h / 2 + b / 2, -0.2), box(w + b * 2 + side, b, 0.5, side / 2, -h / 2 - b / 2, -0.2), box(b, h, 0.5, -w / 2 - b / 2, 0, -0.2), box(side + b, h, 0.5, w / 2 + (side + b) / 2, 0, -0.2)]));
      add(steel, merge([0.3, 0.08].map((k): THREE.BufferGeometry => new THREE.CylinderGeometry(side * 0.26, side * 0.3, 0.09, 18).rotateX(Math.PI / 2).translate(w / 2 + side * 0.62, h * k, 0.08)).concat(Array.from({ length: 6 }, (_, i) => box(side * 0.62, 0.018, 0.03, w / 2 + side * 0.62, -h * 0.12 - i * h * 0.055, 0.06)))));
      // One walks through the middle one: it has neither a back nor a glass.
      if (gate) return;
      add(plastic, box(w * 0.9, h * 0.86, 0.7, 0, 0, -0.8));
      add(lit ? statics : pane, new THREE.PlaneGeometry(w, h).translate(0, 0, -0.06));
    };
    set(TV_W, TV_H, 0, EYE, END, 0, true, false, true);
    const stand = new THREE.Mesh(merge([box(3.6, 0.55, 1.1, 0.2, 0.28, END - 0.4)]), concrete);
    stand.castShadow = stand.receiveShadow = true;
    scene.add(stand);
    const pile: [number, number, number, number, number, number, boolean, boolean][] = [
      [1.3, 1, -2.35, 0.65, 0.25, 0.32, false, true], [1.15, 0.85, -2.45, 1.75, 0.1, 0.4, true, false], [1.35, 1.02, -2.2, 2.85, -0.1, 0.22, true, true],
      [1.2, 0.9, 2.75, 0.6, 0.3, -0.36, true, false], [1.4, 1.05, 2.7, 1.72, 0.05, -0.28, false, true], [1.05, 0.8, 2.6, 2.8, 0.1, -0.42, true, true],
      [1.5, 1.1, -0.7, 3.4, -0.15, 0.08, false, true], [1.25, 0.95, 1.05, 3.32, 0, -0.12, true, false], [1.05, 0.8, 0.1, 4.5, -0.1, 0.05, true, true],
      [1.2, 0.9, -4.1, 0.6, 1, 0.62, true, true], [1, 0.76, -4.15, 1.58, 0.95, 0.5, false, false], [1.25, 0.95, 4.5, 0.62, 1.1, -0.7, false, true],
      [1.1, 0.82, -1.7, 4.45, -0.2, 0.2, true, false], [1.15, 0.86, 2, 4.35, -0.15, -0.2, false, true],
    ];
    for (const [w, h, x, y, z, a, wd, on] of pile) set(w, h, x, y + 0.1, END + z, a, wd, on);
    for (const [m, list] of kinds) {
      const all = new THREE.Mesh(merge(list), m);
      all.castShadow = all.receiveShadow = m === veneer || m === plastic;
      all.renderOrder = -7;
      scene.add(all);
    }
    const an: THREE.BufferGeometry[] = [];
    for (const [x, y, a] of [[0, 5, 0.5], [0.15, 5, -0.6], [1, 3.95, 0.7], [-2.2, 3.5, -0.5]] as const) an.push(new THREE.CylinderGeometry(0.012, 0.016, 1.3, 6).translate(0, 0.65, 0).rotateZ(a).translate(x, y, END - 0.4));
    scene.add(new THREE.Mesh(merge(an), steel));
    for (let i = 0; i < 90; i++) {
      const x = rnd(-5, 5), out = Math.abs(x) > 1.75;
      const y = out ? rnd(0.4, 3.6) : rnd(2.95, 5.2);
      q.setFromEuler(e.set(rnd(-0.5, 0.1), rnd(-0.6, 0.6), rnd(-0.6, 0.6)));
      if (fbm(x * 0.6, y * 0.5, 2) > 0.46) grow(ivy, new THREE.Vector3(x, y, END + 0.35 + Math.abs(x) * 0.16), q.clone(), rnd(0.5, 1.05), rnd(0.5, 1.1), 0, rnd(0.2, 0.9));
    }
    scene.add(surface);
  }
  const tvLight: Glow = { position: new THREE.Vector3(0, 2.2, END + 2.6), color: new THREE.Color("#a8dcff"), intensity: 60, reach: 20 };
  glows.push(tvLight);

  yield;
  const meadow = grass.build(grassMat);
  meadow.layers.set(1);
  meadow.castShadow = false;
  meadow.renderOrder = -9;
  const vines = ivy.build(leafMat), tops = crowns.build(leafMat);
  vines.renderOrder = tops.renderOrder = -8;
  yield;
  scene.add(yield* chunked(meadow, 12, shot ? { from: quality.tier === "high" ? 32 : 18, thin: 3 } : { from: quality.tier === "high" ? 40 : 26, thin: 2 }), yield* chunked(vines, 40, { from: 60, thin: 2 }), yield* mark(yield* chunked(tops, 40, { from: 60, thin: 2 })));
  function* mark(g: THREE.Object3D): Building<THREE.Object3D> { g.traverse((o) => (o.userData.crown = true)); yield; return g; }

  // ---------- birds ----------
  const birds = new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.18, 0.95, 0, -0.12, 0, 0, -0.16, 0, 0, 0.18, 0, 0, -0.16, -0.95, 0, -0.12], 3)), new THREE.MeshBasicMaterial({ color: "#2a2820", side: THREE.DoubleSide }), 22);
  birds.frustumCulled = false;
  const flock = Array.from({ length: 22 }, () => ({ a: r() * 6.28, d: rnd(0, 9), h: rnd(-3, 3), s: rnd(0.5, 0.9), f: rnd(7, 11) }));
  birds.name = "birds";
  scene.add(birds);

  const dust = makeMotes({ count: Math.round(260 * detail), box: new THREE.Vector3(18, 9, 18), size: 0.02, color: "#fffbe8", fall: new THREE.Vector3(0.12, -0.03, 0.05), sway: 0.7, soft: true, additive: true, opacity: 0.75 });
  const seeds = makeMotes({ count: Math.round(110 * detail), box: new THREE.Vector3(30, 14, 30), size: 0.07, color: "#f3f0e2", color2: "#a9b46a", fall: new THREE.Vector3(0.45, -0.5, 0.3), sway: 0.9 });
  scene.add(dust, seeds);

  yield views();
  yield;
  photos.cover(scene, (m) => m === leafMat || m === grassMat, (o, m) => m === coverMat || o === birds);

  const zAt = (t: number) => {
    // Slower where there is something to uncover.
    const k: [number, number][] = [[0, 0], [0.1, -11], [0.3, -21], [0.36, -30], [0.5, -42], [0.6, -58], [0.75, -70.5], [0.86, -96], [1, END]];
    let i = 1;
    while (i < k.length - 1 && t > k[i][0]) i++;
    const [t0, z0] = k[i - 1], [t1, z1] = k[i];
    const m = (a: number) => { const [p0, q0] = k[Math.max(0, a - 1)], [p1, q1] = k[Math.min(k.length - 1, a + 1)]; return (q1 - q0) / (p1 - p0); };
    const d = t1 - t0, u = clamp((t - t0) / d), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * z0 + (u3 - 2 * u2 + u) * d * m(i - 1) + (-2 * u3 + 3 * u2) * z1 + (u3 - u2) * d * m(i);
  };
  const pose = (t: number, out: Pose) => {
    const z = zAt(t);
    out.pos.set(xAt(z), EYE, z);
    const calm = smooth(0, -7, z) * (1 - smooth(END + 16, END + 5, z));
    const lz = z - 10;
    let lx = xAt(lz), ly = EYE + 0.95;
    // Glance toward each sign as it comes up, then up at the painted wall.
    const glance = (a: number, b: number, c: number, d: number, p: THREE.Vector3, k: number) => {
      const w = smooth(a, b, z) * (1 - smooth(c, d, z)) * k;
      const dir = p.clone().sub(out.pos).normalize().multiplyScalar(10);
      lx = lerp(lx, out.pos.x + dir.x, w);
      ly = lerp(ly, EYE + dir.y, w);
    };
    glance(-7, -15, -22, -29, signs[0].target.position, 0.55);
    glance(-29, -36, -42, -49, signs[1].target.position, 0.55);
    glance(-58, -65, -71, -79, signs[2].target.position, 0.6);
    out.look.set(lerp(out.pos.x, lx, calm), lerp(EYE, ly, calm), lz);
  };

  const world: City = {
    scene, pose, screens: signs, sun: sunDir,
    sounds: { tap: "tear", done: "tear", step: (x, z) => (POOLS.some((p) => Math.abs(p[1] - z) < 2 && Math.abs(p[0] - x) < 1.6) ? ["grass", 1.3, 0.8] : ["stone", 1]) },
    envFrom: cloudSky(DAY, sunDir, 8).dome, envIntensity: 0.8,
    bake: [skin.bake, sky.bake, ...range.bake, ...photos.measure(scene, (o) => (o === sky.dome || o === birds || o.material === grassMat || o.material === leafMat && !o.userData.crown || o.material === coverMat || o === surface ? "none" : o.userData.crown ? "leaf" : "solid"), atlas)],
    portal: withPortal ? { origin, surface, from: 0.83 } : undefined,
    grade,
    prepass(rd, eye) {
      if (light) return;
      // In a photograph the puddles already hold their reflections. Only from six metres before one's feet to where they
      // leave the picture none is fine enough, and the puddle itself is seen: the scene is drawn a second time just there.
      let seen = 0;
      for (const [, at] of POOLS) {
        const ahead = eye.position.z - at;
        seen = Math.max(seen, photos.ready ? (ahead > 2 ? clamp((7.5 - ahead) / 1.5, 0, 1) : 0) : Number(ahead > -4 && ahead < 34));
      }
      if (!seen) return;
      road.visible = false;
      mirror.render(rd, scene, eye);
      road.visible = true;
      fresh.value = seen;
    },
    shake: () => shake,
    setHover: (s) => signs.forEach((x) => (x.hovered = x.slug === s)),
    update(f) {
      // Until the mirror has been drawn again, the puddles look the sky and the mountains up, as on phones.
      fresh.value = 0;
      time.value = f.time;
      const c = f.camera.position;
      sky.dome.position.copy(c);
      sky.drift.value = (f.time * 0.0004) % 1;
      photos.update(c.z, f.dt, true);
      lamps.update(c);
      for (const p of [dust, seeds]) { const u = (p.material as THREE.ShaderMaterial).uniforms; u.uTime.value = f.time; u.uCam.value.copy(c); }
      // Seen through the gate the camera stands before the beginning; the map for the beginning is there already.
      const sz = Math.round((Math.min(c.z, 0) - 22) / 10) * 10;
      if (sun.target.position.z !== sz) {
        sun.target.position.set(0, 4, sz);
        sun.position.copy(sun.target.position).addScaledVector(sunDir, 110);
        sun.target.updateMatrixWorld();
        sun.shadow.needsUpdate = true;
      }
      signs.forEach((s) => s.update(f, f.active && Math.abs(s.target.position.z - c.z) < 42));
      shake = damp(shake, 0, 6, f.dt);
      flock.forEach((b, i) => {
        const a = f.time * 0.11 + 0.4;
        const x = Math.cos(a) * 22 + Math.cos(b.a) * b.d, z = c.z - 58 + Math.sin(a) * 20 + Math.sin(b.a) * b.d;
        birds.setMatrixAt(i, m4.compose(vp.set(x, 25 + b.h + Math.sin(f.time + b.a), z), q.setFromEuler(e.set(0, -a, Math.sin(f.time * b.f + b.a) * 0.55)), v1.clone().multiplyScalar(b.s)));
      });
      birds.instanceMatrix.needsUpdate = true;
      const u = surface.material.uniforms;
      u.uTime.value = statics.uniforms.uTime.value = f.time;
      u.uOpen.value = withPortal ? smooth(0.84, 0.95, f.t) : 0;
      tvLight.intensity = 46 + 16 * Math.sin(f.time * 17) * Math.sin(f.time * 7.3);
    },
    dispose() { signs.forEach((s) => s.dispose()); end(); mural?.dispose(); },
  };
  return world;
}

function xAt(z: number) {
  return -0.9 * smooth(-14, -26, z) * (1 - smooth(-34, -44, z)) - 1.7 * smooth(-50, -62, z) * (1 - smooth(-84, -100, z)) + 0.5 * smooth(-32, -42, z) * (1 - smooth(-46, -56, z));
}
