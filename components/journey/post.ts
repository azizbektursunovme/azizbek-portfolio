import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SHARPEN, UPSCALE } from "./sharp";
import type { Quality } from "./quality";
import type { Grade } from "./util";

/*
 * From the HDR scene to the screen:
 *   air      contact shadow and light shafts, at half size, then smoothed
 *   grade    bloom, tone curve and colour, at the size the scene was drawn
 *   upscale  to the screen's own pixels, along edges instead of across them
 *   sharpen  crisp detail back in, grain on top
 * The canvas always has the screen's full resolution, whatever the scene was
 * drawn at, so the browser never stretches it.
 */
const NOISE = /* glsl */ `float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }`;

/** r: contact shadow, g: depth in metres, b: light shafts. The noise repeats every 4 px, which is what the smoothing takes out again. */
const air = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uD; uniform vec2 uPx; uniform float uNear,uFar,uAo,uRays; uniform int uAoN,uRayN; uniform vec2 uSun;
  float lin(vec2 u){ float d=texture2D(uD,u).r; return uNear*uFar/(uFar-d*(uFar-uNear)); }
  float dither(vec2 p){ ivec2 i=ivec2(p)&3; int x=i.x^i.y; int v=((x&1)<<3)|((i.y&1)<<2)|((x&2))|((i.y&2)>>1); return (float(v)+.5)/16.; }
  void main(){
    float z=lin(vUv), o=0., s0=dither(gl_FragCoord.xy);
    if(uAo>0.&&z<70.){
      float rad=clamp(.55/z,.002,.06), a0=s0*6.2832;
      for(int i=0;i<uAoN;i++){ float fi=float(i); float a=a0+fi*2.4, r=rad*sqrt((fi+.35+s0*.6)/float(uAoN)); vec2 s=vUv+vec2(cos(a),sin(a)*uPx.x/uPx.y)*r;
        float d=z-lin(s); o+=smoothstep(.02,.35,d)*(1.-smoothstep(.7,2.4,d)); }
      o*=(1.-smoothstep(35.,70.,z))/float(uAoN);
    }
    float acc=0.;
    if(uRays>0.){
      float rn=float(uRayN), dec=1., fall=pow(.955,28./rn); vec2 dl=(uSun-vUv)/rn, s=vUv+dl*s0;
      for(int i=0;i<uRayN;i++){ if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.) acc+=step(.99985,texture2D(uD,s).r)*dec; s+=dl; dec*=fall; }
      acc=acc/rn*(1.-smoothstep(0.,1.15,distance(vUv,uSun)));
    }
    gl_FragColor=vec4(o,min(z,400.),acc,1.);
  }`;

const grade = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uC,uD,uB,uAir; uniform vec2 uPx,uAirPx; uniform float uNear,uFar,uExp,uSat,uCon,uVig,uRays,uCrt,uAo,uFlash; uniform vec3 uLift,uGain,uFlashC,uSunC;
  float lin(vec2 u){ float d=texture2D(uD,u).r; return uNear*uFar/(uFar-d*(uFar-uNear)); }
  vec3 aces(vec3 x){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }
  void main(){
    vec2 uv=vUv;
    if(uCrt>0.){ vec2 q=uv*2.-1.; q*=1.+uCrt*.035*dot(q,q); uv=q*.5+.5; }
    vec3 c=texture2D(uC,uv).rgb;
    // Only the world behind the glass splits its colours, and only at the rim.
    if(uCrt>0.){ vec2 k=(uv-.5)*uCrt*.006*smoothstep(.2,.7,length(uv-.5)); c.r=texture2D(uC,uv+k).r; c.b=texture2D(uC,uv-k).b; }
    c+=texture2D(uB,uv).rgb;
    if(uAo+uRays>0.){
      // Four soft taps cover the 4x4 pattern of the pass before; neighbours at another depth do not count.
      // Taken from the corner between texels, each tap is the plain mean of four, so nothing of the pattern is left.
      float z=lin(uv), o=0., r=0., w=0.; vec2 m=floor(uv/uAirPx+.5);
      for(int i=0;i<4;i++){ vec4 a=texture2D(uAir,(m+vec2(i&1,i>>1)*2.-1.)*uAirPx); float k=max(1.-abs(a.g-z)/(.06*z+.05),0.)+.001; o+=a.r*k; w+=k; r+=a.b; }
      c*=1.-uAo*o/w; c+=uSunC*r*.25*uRays;
    }
    c=min(max(c,0.),vec3(40.))*uExp; c=aces(c); c=c*uGain+uLift*(1.-c);
    float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,uSat),0.);
    vec2 v=vUv-.5; c*=1.-uVig*smoothstep(.3,1.,length(v*vec2(1.,.92))*1.35);
    if(uCrt>0.) c*=1.-uCrt*.06*(.5+.5*sin(vUv.y*uPx.y*.9));
    c=pow(max(c,0.),vec3(1./2.2)); c=max((c-.5)*uCon+.5,0.);
    c=mix(c,uFlashC,uFlash);
    gl_FragColor=vec4(c,1.);
  }`;

const quadVert = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }";
type Uniforms = Record<string, unknown>;
const pass = (fragmentShader: string, uniforms: Uniforms) =>
  new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: quadVert, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });

/** Everything whose size follows the size the scene is drawn at. */
class Targets {
  main: THREE.WebGLRenderTarget;
  air: THREE.WebGLRenderTarget;
  flat: THREE.WebGLRenderTarget;
  bloom: UnrealBloomPass;
  used = 0;
  constructor(public w: number, public h: number, q: Quality) {
    // Only the contact shadow and the light shafts read the depth; phones have neither, so it need not be copied out for them.
    const deep = !!(q.ao || q.rays);
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.samples, resolveDepthBuffer: deep });
    if (deep) this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.air = new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { type: THREE.HalfFloatType, depthBuffer: false });
    this.flat = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w >> q.bloomShift, h >> q.bloomShift), 0.4, 0.62, 1.15);
    this.bloom.setSize(w >> q.bloomShift, h >> q.bloomShift);
    // One broken or blinding pixel would be spread over the whole picture: those are left out of the glow.
    const pass = this.bloom.materialHighPassFilter;
    pass.fragmentShader = pass.fragmentShader.replace("float v = luminance( texel.xyz );", "if(!(texel.r+texel.g+texel.b<600.)) texel=vec4(0.,0.,0.,1.); texel.rgb=min(texel.rgb,vec3(60.));\n\t\t\tfloat v = luminance( texel.xyz );");
    // The grade adds the bloom itself. Blending it into the main target would
    // resolve every multisampled pixel a second time.
    this.bloom.renderToScreen = true;
    this.bloom.blendMaterial.visible = false;
    (this.bloom as unknown as { _basic: THREE.Material })._basic.visible = false;
  }
  dispose() { this.main.dispose(); this.air.dispose(); this.flat.dispose(); this.bloom.dispose(); }
}

export class Post {
  next: THREE.WebGLRenderTarget;
  /** The part of `next` in use; the target itself is only ever made larger. */
  part = { w: 2, h: 2 };
  /** Sizes in use lately: one for moving, one for standing still. Switching between them costs nothing. */
  private kept: Targets[] = [];
  private t!: Targets;
  private turn = 0;
  /** Never shown: it keeps the glow's programs alive while the real sizes come and go with the window. */
  private keep: Targets;
  private wide: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mats: { air: THREE.ShaderMaterial; grade: THREE.ShaderMaterial; up: THREE.ShaderMaterial; sharp: THREE.ShaderMaterial };
  private out = { w: 2, h: 2 };
  flash = 0;
  private none = Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true });

  /** The governor's switch: contact shadow, light shafts and bloom can go when frames are slow. */
  effects = { ao: true, rays: true, bloom: true };
  /** Tiny target that takes the warm-up draws. */
  private tiny = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });

  constructor(private r: THREE.WebGLRenderer, private q: Quality) {
    this.next = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: Math.min(2, q.samples), resolveDepthBuffer: false });
    this.wide = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
    this.mats = {
      air: pass(air, { uD: null, uPx: new THREE.Vector2(), uNear: 0.05, uFar: 400, uAo: 0, uRays: 0, uAoN: q.ao || 1, uRayN: q.rays || 1, uSun: new THREE.Vector2() }),
      grade: pass(grade, {
        uC: null, uD: null, uB: this.none, uAir: this.none, uPx: new THREE.Vector2(), uAirPx: new THREE.Vector2(), uNear: 0.05, uFar: 400, uExp: 1, uSat: 1, uCon: 1, uVig: 0, uRays: 0, uCrt: 0, uAo: 0, uFlash: 0,
        uLift: new THREE.Color(), uGain: new THREE.Color(1, 1, 1), uFlashC: new THREE.Color(1, 1, 1), uSunC: new THREE.Color("#ffd9a0"),
      }),
      up: pass(UPSCALE, { uT: null, uIn: new THREE.Vector2() }),
      sharp: pass(`${NOISE} ${SHARPEN}`, { uT: null, uSharp: 0.6, uGrain: 0, uTime: 0 }),
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.grade);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.size(2, 2, 2, 2);
    this.keep = new Targets(4, 4, q);
    if (!q.lite) this.keep.bloom.render(r, this.keep.main, this.keep.main, 0, false);
    // First needed when the picture has become too slow, which is the worst moment to compile it.
    this.quad.material = this.mats.up;
    r.setRenderTarget(this.wide);
    r.compile(this.scene, this.cam);
    r.setRenderTarget(null);
  }
  get main() { return this.t.main; }

  /** Draws into a 16 px target: uploads buffers and settles programs without anyone seeing it. */
  warm(scene: THREE.Scene, cam: THREE.Camera) {
    this.r.setRenderTarget(this.tiny);
    this.r.render(scene, cam);
    this.r.setRenderTarget(null);
  }

  /** w, h: the size the scene is drawn at. ow, oh: the pixels of the canvas. */
  size(w: number, h: number, ow: number, oh: number) {
    if (this.out.w !== ow || this.out.h !== oh) {
      this.out = { w: ow, h: oh };
      this.wide.setSize(ow, oh);
      // Another window: the old sizes will not come back.
      this.kept.forEach((t) => t.dispose());
      this.kept = [];
    }
    let t = this.kept.find((x) => x.w === w && x.h === h);
    if (!t) {
      if (this.kept.length > 1) {
        this.kept.sort((a, b) => b.used - a.used);
        this.kept.pop()!.dispose();
      }
      this.kept.push((t = new Targets(w, h, this.q)));
    }
    t.used = ++this.turn;
    this.t = t;
    // Seen through the gate, growing and moving, with two worlds to draw at once. Alone on the screen it has all its pixels.
    const k = this.q.tier === "low" ? 0.7 : this.q.tier === "mid" ? 0.85 : 1;
    const nw = Math.ceil(w * k), nh = Math.ceil(h * k);
    this.part = { w: nw, h: nh };
    if (this.next.width < nw || this.next.height < nh || this.next.width > nw * 2.2) this.next.setSize(nw, nh);
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.scene, this.cam);
  }

  render(cam: THREE.PerspectiveCamera, g: Grade, sun: THREE.Vector3 | undefined, time: number, dt: number) {
    const { main, bloom, flat } = this.t, { w, h } = this.t;
    const a = this.mats.air.uniforms, u = this.mats.grade.uniforms;
    if (this.effects.bloom) {
      bloom.strength = g.bloom;
      bloom.render(this.r, main, main, dt, false);
      u.uB.value = bloom.renderTargetsHorizontal[0].texture;
    } else u.uB.value = this.none;
    a.uD.value = u.uD.value = main.depthTexture;
    u.uC.value = main.texture;
    a.uNear.value = u.uNear.value = cam.near;
    a.uFar.value = u.uFar.value = cam.far;
    a.uAo.value = u.uAo.value = this.effects.ao && this.q.ao ? g.ao : 0;
    a.uRays.value = u.uRays.value = 0;
    if (sun && g.rays && this.effects.rays && this.q.rays) {
      const p = sun.clone().multiplyScalar(200).add(cam.position).project(cam);
      const front = Math.max(0, Math.min(1, (sun.dot(cam.getWorldDirection(new THREE.Vector3())) - 0.1) * 2.5));
      a.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      a.uRays.value = u.uRays.value = g.rays * front;
    }
    if (a.uAo.value + a.uRays.value > 0) {
      const { air } = this.t;
      a.uPx.value.set(air.width, air.height);
      this.draw(this.mats.air, air);
      u.uAir.value = air.texture;
      u.uAirPx.value.set(1 / air.width, 1 / air.height);
    }
    u.uPx.value.set(w, h);
    u.uExp.value = g.exposure;
    u.uSat.value = g.saturation;
    u.uCon.value = g.contrast;
    u.uVig.value = g.vignette;
    u.uCrt.value = g.crt;
    u.uLift.value.copy(g.lift);
    u.uGain.value.copy(g.gain);
    u.uFlash.value = this.flash;
    this.draw(this.mats.grade, flat);

    const { up, sharp } = this.mats, less = w < this.out.w - 1;
    if (less) {
      up.uniforms.uT.value = flat.texture;
      up.uniforms.uIn.value.set(w, h);
      this.draw(up, this.wide);
    }
    sharp.uniforms.uT.value = less ? this.wide.texture : flat.texture;
    // The further it was enlarged, the more there is to bring back.
    sharp.uniforms.uSharp.value = less ? 0.85 : 0.4;
    sharp.uniforms.uGrain.value = g.grain;
    sharp.uniforms.uTime.value = time % 100;
    this.draw(sharp, null);
  }

  dispose() {
    this.kept.forEach((t) => t.dispose());
    this.keep.dispose();
    this.next.dispose();
    this.wide.dispose();
    this.tiny.dispose();
    this.none.dispose();
    Object.values(this.mats).forEach((m) => m.dispose());
    this.quad.geometry.dispose();
  }
}
