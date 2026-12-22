import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Quality } from "./quality";
import type { Grade } from "./util";

/* HDR scene target -> bloom -> one final pass: contact shadow, light shafts, tone curve, grade, grain, CRT. */
const final = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uC,uD,uB; uniform vec2 uPx; uniform float uNear,uFar,uTime,uExp,uSat,uCon,uVig,uGrain,uRays,uCrt,uAo,uFlash; uniform int uAoN,uRayN; uniform vec3 uLift,uGain,uFlashC; uniform vec2 uSun; uniform float uSunOn; uniform vec3 uSunC;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float lin(vec2 u){ float d=texture2D(uD,u).r; return uNear*uFar/(uFar-d*(uFar-uNear)); }
  vec3 aces(vec3 x){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }
  void main(){
    vec2 uv=vUv;
    if(uCrt>0.){ vec2 q=uv*2.-1.; q*=1.+uCrt*.035*dot(q,q); uv=q*.5+.5; }
    vec2 ca=(uv-.5)*(.0012+.004*uCrt);
    vec3 c=vec3(texture2D(uC,uv+ca).r,texture2D(uC,uv).g,texture2D(uC,uv-ca).b)+texture2D(uB,uv).rgb;
    float z=lin(uv);
    if(uAo>0.&&z<70.){
      float o=0.,w=0.,rad=clamp(.55/z,.002,.06); float a0=h(gl_FragCoord.xy)*6.283;
      for(int i=0;i<uAoN;i++){ float fi=float(i); float a=a0+fi*2.4, r=rad*sqrt((fi+.7)/float(uAoN)); vec2 s=uv+vec2(cos(a),sin(a)*uPx.y/uPx.x)*r;
        float d=z-lin(s); float k=smoothstep(.02,.35,d)*(1.-smoothstep(.7,2.4,d)); o+=k; w+=1.; }
      c*=1.-uAo*o/w*(1.-smoothstep(35.,70.,z));
    }
    if(uRays>0.&&uSunOn>0.){
      float rn=float(uRayN); vec2 dl=(uSun-uv)/rn; vec2 s=uv+dl*h(gl_FragCoord.xy+fract(uTime)*61.); float acc=0.,dec=1.;
      float fall=pow(.955,28./rn); for(int i=0;i<uRayN;i++){ if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.) acc+=step(.99985,texture2D(uD,s).r)*dec; s+=dl; dec*=fall; }
      c+=uSunC*acc/rn*uRays*uSunOn*(1.-smoothstep(0.,1.15,distance(uv,uSun)));
    }
    c=min(max(c,0.),vec3(40.)); c*=uExp; c=aces(c); c=c*uGain+uLift*(1.-c);
    float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,uSat),0.);
    vec2 v=vUv-.5; c*=1.-uVig*smoothstep(.25,.95,length(v*vec2(1.,.92))*1.35);
    if(uCrt>0.) c*=1.-uCrt*.1*(.5+.5*sin(vUv.y*uPx.y*.9));
    c=pow(max(c,0.),vec3(1./2.2)); c=max((c-.5)*uCon+.5,0.); c+=(h(gl_FragCoord.xy+fract(uTime)*97.)-.5)*(uGrain+.004);
    c=mix(c,uFlashC,uFlash);
    gl_FragColor=vec4(c,1.);
  }`;

export class Post {
  main: THREE.WebGLRenderTarget;
  next: THREE.WebGLRenderTarget;
  private bloom: UnrealBloomPass;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  flash = 0;
  private none = Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true });

  /** The governor's switch: contact shadow, light shafts and bloom can go when frames are slow. */
  effects = { ao: true, rays: true, bloom: true };
  /** Tiny target that takes the warm-up draws. */
  private tiny = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });

  constructor(private r: THREE.WebGLRenderer, private q: Quality) {
    const samples = q.samples;
    const o = { type: THREE.HalfFloatType, samples } as const;
    this.main = new THREE.WebGLRenderTarget(2, 2, o);
    this.main.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
    this.next = new THREE.WebGLRenderTarget(2, 2, { ...o, samples: Math.min(2, samples) });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.4, 0.62, 1.15);
    // The final pass adds the bloom itself. Blending it into the main target
    // would resolve every multisampled pixel a second time.
    this.bloom.renderToScreen = true;
    this.bloom.blendMaterial.visible = false;
    (this.bloom as unknown as { _basic: THREE.Material })._basic.visible = false;
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
        fragmentShader: final,
        uniforms: Object.fromEntries(
          Object.entries({
            uC: this.main.texture, uD: this.main.depthTexture, uB: this.bloom.renderTargetsHorizontal[0].texture, uAoN: q.ao || 1, uRayN: q.rays || 1, uPx: new THREE.Vector2(), uNear: 0.05, uFar: 400, uTime: 0, uExp: 1, uSat: 1, uCon: 1, uVig: 0, uGrain: 0,
            uRays: 0, uCrt: 0, uAo: 0, uFlash: 0, uLift: new THREE.Color(), uGain: new THREE.Color(1, 1, 1), uFlashC: new THREE.Color(1, 1, 1), uSun: new THREE.Vector2(), uSunOn: 0,
            uSunC: new THREE.Color("#ffd9a0"),
          }).map(([k, value]) => [k, { value }]),
        ),
      }),
    );
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** Draws into a 16 px target: uploads buffers and settles programs without anyone seeing it. */
  warm(scene: THREE.Scene, cam: THREE.Camera) {
    this.r.setRenderTarget(this.tiny);
    this.r.render(scene, cam);
    this.r.setRenderTarget(null);
  }

  size(w: number, h: number) {
    this.main.setSize(w, h);
    this.next.setSize(Math.ceil(w * 0.7), Math.ceil(h * 0.7));
    this.bloom.setSize(w >> this.q.bloomShift, h >> this.q.bloomShift);
    this.quad.material.uniforms.uPx.value.set(w, h);
  }

  render(cam: THREE.PerspectiveCamera, g: Grade, sun: THREE.Vector3 | undefined, time: number, dt: number) {
    const u = this.quad.material.uniforms;
    if (this.effects.bloom) {
      this.bloom.strength = g.bloom;
      this.bloom.render(this.r, this.main, this.main, dt, false);
      u.uB.value = this.bloom.renderTargetsHorizontal[0].texture;
    } else u.uB.value = this.none;
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    u.uTime.value = time % 100;
    u.uExp.value = g.exposure;
    u.uSat.value = g.saturation;
    u.uCon.value = g.contrast;
    u.uVig.value = g.vignette;
    u.uGrain.value = g.grain;
    u.uCrt.value = g.crt;
    u.uAo.value = this.effects.ao && this.q.ao ? g.ao : 0;
    u.uLift.value.copy(g.lift);
    u.uGain.value.copy(g.gain);
    u.uFlash.value = this.flash;
    u.uSunOn.value = 0;
    if (sun && g.rays && this.effects.rays && this.q.rays) {
      const p = sun.clone().multiplyScalar(200).add(cam.position).project(cam);
      const front = sun.dot(cam.getWorldDirection(new THREE.Vector3()));
      u.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      u.uSunOn.value = Math.max(0, Math.min(1, (front - 0.1) * 2.5));
      u.uRays.value = g.rays;
    }
    this.r.setRenderTarget(null);
    this.r.render(this.scene, this.cam);
  }

  dispose() {
    this.main.dispose();
    this.next.dispose();
    this.tiny.dispose();
    this.none.dispose();
    this.bloom.dispose();
    this.quad.material.dispose();
    this.quad.geometry.dispose();
  }
}
