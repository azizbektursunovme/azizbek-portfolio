import * as THREE from "three";
import { asset } from "@/lib/asset";
import { Browse } from "./browse";
import { underway } from "./traffic";
import { handOver, smooth, type Pose } from "./util";

/*
 * A project screen: a plane that plays the project's site. Tall page captures
 * are read from their first page on (browse.ts); ad clips play as video
 * textures. The texture loads the first time the world asks for it.
 */

export interface ScreenSource {
  slug: string;
  image: string;
  /** The same capture, 900 px wide, for ordinary devices. */
  small?: string;
  video?: string;
  /** width / height of the visible window */
  aspect: number;
}

/** Set once, from the quality tier. */
export const screenOptions = {
  small: true,
  /** Half the pixels of even those, where memory is short. */
  tiny: false,
  /** Wide enough a window to show the full capture when a screen is looked at closely. */
  close: false,
};

/*
 * A tall capture takes 100 ms and more to decode and upload in one go. So it is
 * decoded on the browser's image threads, then waits here until the engine has
 * a frame to spare for it.
 */
const arrived: { owner: object; show(): THREE.Texture | undefined; drop(): void }[] = [];
export function nextTexture() { return arrived.shift()?.show(); }

/**
 * Fetches a picture for `owner`; `show` gets it on a frame that has room for the upload. Its first row is on top.
 * A phone that changes from one network to the other drops a request now and then: it is asked again.
 */
export function grab(owner: object, url: string, signal: AbortSignal, show: (t: THREE.Texture, w: number, h: number) => void, tries = 4) {
  underway(fetched(owner, url, signal, show, tries));
}
async function fetched(owner: object, url: string, signal: AbortSignal, show: (t: THREE.Texture, w: number, h: number) => void, tries: number) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(asset(url), { signal });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      let bmp = await createImageBitmap(await r.blob());
      if (screenOptions.tiny && bmp.width * bmp.height >= 7e5) {
        const big = bmp;
        bmp = await createImageBitmap(big, { resizeWidth: Math.round(big.width * 0.7), resizeHeight: Math.round(big.height * 0.7), resizeQuality: "medium" });
        big.close();
      }
      if (signal.aborted) return bmp.close();
      const { width: w, height: h } = bmp;
      arrived.push({
        owner,
        show: () => {
          const t = handOver(new THREE.Texture(bmp));
          t.flipY = false;
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          t.needsUpdate = true;
          show(t, w, h);
          // Nobody had a use for it any more: what was let go of must not go to the graphics chip.
          return bmp.width ? t : undefined;
        },
        drop: () => bmp.close(),
      });
      return;
    } catch (err) {
      if (signal.aborted) return;
      if (n >= tries) return console.warn("Journey: a project picture did not load", err);
      await new Promise((r) => setTimeout(r, 2000 * n));
      if (signal.aborted) return;
    }
  }
}
/** Drops whatever is still waiting for `owner`. */
export function forget(owner: object) {
  for (let i = arrived.length - 1; i >= 0; i--) if (arrived[i].owner === owner) arrived.splice(i, 1)[0].drop();
}

/** Field of view while walking, degrees: upright phones see a little more of the way (engine.ts). */
export const lens = (aspect: number) => (aspect < 0.9 ? 67.2 : 60);
/**
 * The same in the workshop. On an upright phone only the desk was to be seen there, so the room is taken as a phone's
 * camera takes it at 0.6 times; the broader the window, the less of that.
 */
export const roomLens = (aspect: number) => {
  const zoom = aspect < 0.9 ? 0.6 + 0.4 * smooth(0.6, 0.9, aspect) : 1;
  return (Math.atan(Math.tan((lens(aspect) * Math.PI) / 360) / zoom) * 360) / Math.PI;
};

/** Something flat to look at: its middle, the way it faces (+z of `q`), and its size. */
export interface View { p: THREE.Vector3; q: THREE.Quaternion; w: number; h: number }
/** Camera pose that frames it, leaving room for the info card. */
export function frameTo(out: Pose, { p, q, w, h }: View, aspect: number, fov = 60) {
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const r = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const tan = Math.tan((fov * Math.PI) / 360);
  const wide = aspect > 1;
  const d = Math.max(h / (wide ? 0.78 : 0.5) / (2 * tan), w / (wide ? 0.58 : 0.92) / (2 * tan * aspect));
  const shiftX = wide ? 0.17 * 2 * tan * aspect * d : 0;
  const shiftY = wide ? 0 : -0.2 * 2 * tan * d;
  out.look.copy(p).addScaledVector(r, shiftX).addScaledVector(up, shiftY);
  out.pos.copy(out.look).addScaledVector(n, d);
}

const vert = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vFog;
void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vFog=-mv.z; gl_Position=projectionMatrix*mv; }`;

const frag = /* glsl */ `
uniform sampler2D uMap; uniform float uTime,uScroll,uWindow,uOn,uGain,uStatic,uCrt,uFlip,uClear; uniform vec3 uFogC; uniform float uFogD;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vFog;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 uv=vUv;
  float tm=mod(uTime,25.), n=h(floor(uv*vec2(320.,200.))+floor(tm*24.));
  // Power-on: a bright line opens into a picture.
  float open=smoothstep(0.,.55,uOn); float y=abs(uv.y-.5)*2.;
  float jump=uStatic*(h(vec2(floor(uv.y*38.),floor(tm*18.)))-.5)*.09;
  vec2 s=vec2(uv.x+jump, 1.-uScroll-(1.-uv.y)*uWindow);
  // A little sharper than the card would choose by itself: this is text.
  vec3 c=texture2D(uMap,vec2(s.x,mix(s.y,1.-s.y,uFlip)),-.6).rgb;
  c=mix(c,vec3(n)*vec3(.75,.85,1.),clamp(uStatic,0.,1.)*.85);
  float line=1.-smoothstep(open,open+.03,y);
  c=c*line+vec3(1.,.97,.9)*(1.-smoothstep(.0,.05,abs(y-open)))*(1.-uOn)*step(.01,uOn)*2.;
  float crt=uCrt*(1.-uClear);
  if(crt>.004){ c*=1.+crt*.16*sin(uv.y*620.); vec3 m=.92+.16*vec3(step(.5,fract(gl_FragCoord.x/3.)),step(.5,fract(gl_FragCoord.x/3.+.33)),step(.5,fract(gl_FragCoord.x/3.+.66))); c*=mix(vec3(1.),m,crt*.6); }
  float fr=pow(max(1.-abs(dot(normalize(vN),normalize(vV))),0.),4.);
  // Looked at closely it is a page to read: no glare, no haze, no tint.
  c=c*mix(uGain,.94,uClear)+fr*.12*(1.-uClear);
  float f=1.-exp(-uFogD*uFogD*vFog*vFog);
  gl_FragColor=vec4(mix(c,uFogC,f*(1.-uClear)),1.);
}`;

export class LiveScreen {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private video?: HTMLVideoElement;
  private requested = false;
  private looks = 0;
  /** The full capture is on the screen already. */
  private full = false;
  private asked = false;
  private away = 0;
  private page = new Browse();
  private gone = new AbortController();
  private pageAspect = 1;
  on = 0;
  target = 0;
  noise = 0;

  constructor(
    private src: ScreenSource,
    public width: number,
    fog: { color: THREE.Color; density: number },
    opts: { gain?: number; crt?: number } = {},
  ) {
    const height = width / src.aspect;
    const blank = new THREE.DataTexture(new Uint8Array([18, 18, 20, 255]), 1, 1);
    blank.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      // With few pixels to draw on, sharpening turns small letters into crumbs.
      fragmentShader: screenOptions.tiny ? frag.replace(",-.6)", ")") : frag,
      uniforms: {
        uMap: { value: blank },
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uWindow: { value: 1 },
        uOn: { value: 0 },
        uGain: { value: opts.gain ?? 1 },
        uStatic: { value: 0 },
        uCrt: { value: opts.crt ?? 0 },
        uFlip: { value: 0 },
        uClear: { value: 0 },
        uFogC: { value: fog.color },
        uFogD: { value: fog.density },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  }

  /** Start fetching the picture (called when the world comes near). */
  load() {
    if (this.requested) return;
    this.requested = true;
    if (!this.src.image) return;
    if (this.src.video) {
      const v = document.createElement("video");
      Object.assign(v, { src: asset(this.src.video), muted: true, loop: true, playsInline: true, preload: "auto", crossOrigin: "anonymous" });
      this.video = v;
      v.addEventListener("loadeddata", () => this.fit(new THREE.VideoTexture(v), v.videoWidth, v.videoHeight), { once: true });
    }
    const url = (screenOptions.small && this.src.small) || this.src.image;
    grab(this, url, this.gone.signal, (t, w, h) => {
      if (this.video && this.video.readyState >= 2) return;
      this.fit(t, w, h, 1);
    });
  }
  /** flip: its first row is on top, so the shader has to turn it over. */
  private fit(tex: THREE.Texture, w: number, h: number, flip = 0) {
    const u = this.mesh.material.uniforms;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.pageAspect = w / h;
    u.uFlip.value = flip;
    u.uWindow.value = Math.min(1, this.pageAspect / this.src.aspect);
    (u.uMap.value as THREE.Texture).dispose();
    u.uMap.value = tex;
  }
  /** Screenfuls below the first one. */
  private get length() { const w = this.mesh.material.uniforms.uWindow.value as number; return (1 - w) / w; }
  /** The visitor scrolls the site by so many screenfuls. */
  browse(by: number) { this.page.nudge(by, this.length); }
  /** Whether there is more of it than the screen shows. */
  get tall() { return this.length > 0.05; }

  update(time: number, dt: number, visible: boolean) {
    const u = this.mesh.material.uniforms;
    this.on += (this.target - this.on) * (1 - Math.exp(-3.2 * dt));
    u.uOn.value = this.on > 0.985 ? 1 : this.on;
    u.uTime.value = time % 1000;
    u.uStatic.value = this.noise;
    // Opened: from its first page, whatever it showed from afar.
    const open = this.asked;
    this.asked = false;
    if (open && !this.looks++) this.page.reset();
    if (!open) this.looks = 0;
    u.uClear.value += ((open ? 1 : 0) - u.uClear.value) * (1 - Math.exp(-4 * dt));
    // Leaves, ivy or a passer-by between the visitor and an opened site would hide what they came to see.
    // It covers them in the depth as well, or their contact shadows would lie on the page.
    const front = u.uClear.value > 0.5, m = this.mesh, depth = front ? THREE.AlwaysDepth : THREE.LessEqualDepth;
    if (m.material.depthFunc !== depth) { m.material.depthFunc = depth; m.renderOrder = front ? 60 : 0; }
    // It is read only while it can be: on, tuned in and near. Whoever comes back finds the first page again.
    const seen = open || (visible && this.on > 0.9 && this.noise < 0.3);
    this.away = seen ? 0 : this.away + dt;
    if (seen) this.page.step(dt, this.length);
    else if (this.away > 1.5) this.page.reset();
    u.uScroll.value = this.page.at * (u.uWindow.value as number);
    if (this.video) {
      const play = visible && this.target > 0;
      if (play && this.video.paused) this.video.play().catch(() => {});
      else if (!play && !this.video.paused) this.video.pause();
    }
  }

  /** Camera pose that frames the screen. */
  focus(out: Pose, aspect: number) {
    // Asked every frame. Once the visitor has settled in front of it, the full capture replaces the small one.
    this.asked = true;
    if (this.looks === 45 && !this.full && screenOptions.small && screenOptions.close && this.src.small && !this.video) grab(this, this.src.image, this.gone.signal, (t, w, h) => { this.full = true; this.fit(t, w, h, 1); });
    const m = this.mesh;
    m.updateWorldMatrix(true, false);
    const s = new THREE.Vector3().setFromMatrixScale(m.matrixWorld).x;
    frameTo(out, {
      p: new THREE.Vector3().setFromMatrixPosition(m.matrixWorld),
      q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m.matrixWorld)),
      w: this.width * s, h: (this.width * s) / this.src.aspect,
    }, aspect, lens(aspect));
  }

  dispose() {
    this.gone.abort();
    forget(this);
    this.video?.pause();
    this.video?.removeAttribute("src");
    this.video?.load();
    (this.mesh.material.uniforms.uMap.value as THREE.Texture).dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}
