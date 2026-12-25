/* eslint-disable */
// The sea of clouds in public/journey/sky, marched once for a picture. Bundle it into an empty page opened with
// ?w=4096&h=1456&s=460 and save tile(column, row, 8, 8, mode) for all 8 x 8 tiles as "<mode>_<row>_<column>.png"
// (mode 0: colours, 1: how solid); assemble.py puts them together.
// @ts-nocheck
import * as THREE from "three";
const q=new URLSearchParams(location.search),W=+q.get("w")!,H=+q.get("h")!,ST=+q.get("s")!;
const r=new THREE.WebGLRenderer({preserveDrawingBuffer:true}); r.outputColorSpace=THREE.LinearSRGBColorSpace; const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const m=new THREE.ShaderMaterial({uniforms:{uR:{value:new THREE.Vector4()},uMode:{value:0},uSun:{value:V(.34,.115,-.93).normalize()},uGlow:{value:V(2.35,1.12,.50)},uSh:{value:V(.25,.20,.40)},uLo:{value:V(.86,.36,.2)}},vertexShader:"varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }",
fragmentShader:`varying vec2 u; uniform vec4 uR; uniform float uMode; uniform vec3 uSun,uGlow,uSh,uLo; const float TOP=-75., BOT=-315.;
 float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
 vec3 h3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
 float n(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
 float wo(vec3 x){ vec3 i=floor(x),f=fract(x); float d=1.; for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ vec3 g=vec3(a,b,c); vec3 k=g+h3(i+g)-f; d=min(d,dot(k,k)); } return 1.-sqrt(d); }
 float fb(vec3 p,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
 // how high the billows reach at a place: rolling sea with a few towers far off
 float hill(vec2 p){ float a=fb(vec3(p*.0024,2.),4); float far=smoothstep(500.,2200.,length(p)); float t=smoothstep(.50,.74,fb(vec3(p*.00072+3.7,9.),3)); return mix(.34,.74,smoothstep(.30,.68,a))+t*far*1.25; }
 float den(vec3 p,bool fine){ float hi=hill(p.xz), top=BOT+(TOP-BOT)*hi*1.05; if(p.y>top+30.) return 0.; float d=(top-p.y)/34.; vec3 k=p*.0135; float w=wo(k)*.62+wo(k*2.3+4.)*.30; d+=(w-.52)*3.1; if(fine){ d+=(wo(k*5.6)-.5)*.72+(fb(k*9.,3)-.45)*.75; } return clamp(d*.9,0.,1.); }
 vec3 sky(vec3 d){ return uLo; }
 void main(){ vec2 g=uR.xy+u*uR.zw; float az=(g.x-.5)*3.14159265, el=mix(-50.,14.,g.y)*.01745329; vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)), o=vec3(0.);
  float T=1.; vec3 C=vec3(0.); float s=max(dot(d,uSun),0.), ph=.5+1.15*pow(s,5.)+1.6*pow(s,40.); float ju=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
  float t=max(8.,d.y<-.001?(-75.)/d.y*.62:8.); if(d.y>-.02) t=300.; 
  for(int i=0;i<${ST};i++){ float dt=max(2.2,t*.0062); vec3 p=o+d*(t+dt*ju); if(t>9000.||T<.012||(d.y>0.&&p.y>330.)) break; float e=den(p,t<2600.); if(e>.004){ float l=0.; float st=7.; vec3 q=p; for(int k=0;k<6;k++){ q+=uSun*st; l+=den(q,false)*st; st*=1.7; }
    float amb=clamp((p.y-BOT)/(TOP-BOT)*.9+.1,0.,1.3); float li=exp(-l*.034)*.92+exp(-l*.0075)*.26; float pw=1.-exp(-e*3.2); vec3 c=uGlow*li*ph*mix(.7,1.,pw)*1.3+uSh*(.35+.95*amb); float air=1.-exp(-t*.00021); c=mix(c,uLo*(1.+1.4*pow(s,10.)),air); float al=1.-exp(-e*dt*.085); C+=T*al*c; T*=1.-al; } t+=dt; }
  vec3 col=C/max(1.-T,1e-3); gl_FragColor=uMode<.5?vec4(pow(clamp(col/2.4,0.,1.),vec3(1./2.2)),1.):vec4(vec3(1.-T),1.); }`});
const s=new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),m)); const cam=new THREE.OrthographicCamera(); (s.children[0] as any).frustumCulled=false;
const X0=+(q.get("x0")??0),Y0=+(q.get("y0")??0),X1=+(q.get("x1")??1),Y1=+(q.get("y1")??1);
(window as any).tile=(i:number,j:number,nx:number,ny:number,mode:number)=>{ const w=W/nx,h=H/ny; r.setSize(w,h,false); m.uniforms.uMode.value=mode; m.uniforms.uR.value.set(X0+(X1-X0)*i/nx,Y0+(Y1-Y0)*(1-(j+1)/ny),(X1-X0)/nx,(Y1-Y0)/ny); r.render(s,cam); return r.domElement.toDataURL("image/png").split(",")[1]; };
(window as any).DONE=1;
