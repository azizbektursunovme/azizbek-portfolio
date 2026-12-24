/*
 * Enlarging and sharpening. Both follow the method of AMD FidelityFX Super
 * Resolution 1 (EASU and RCAS), Copyright (c) 2021 Advanced Micro Devices,
 * Inc., released under the MIT License.
 */

/** Finds the direction of the edge at every pixel and filters along it, so lines stay lines when the picture grows. */
export const UPSCALE = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uT; uniform vec2 uIn;
  vec3 at(ivec2 p){ return texelFetch(uT,clamp(p,ivec2(0),ivec2(uIn)-1),0).rgb; }
  float lum(vec3 c){ return c.g+.5*(c.r+c.b); }
  // One of the four middle texels: a above, b left, c itself, d right, e below; w its share.
  void edge(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e){
    vec2 g=vec2(d-b,e-a); vec2 m=vec2(max(abs(d-c),abs(c-b)),max(abs(e-c),abs(c-a))); vec2 l=clamp(abs(g)/max(m,1e-4),0.,1.); dir+=g*w; len+=dot(l*l,vec2(w)); }
  void tap(inout vec3 sum, inout float all, vec2 o, vec2 dir, vec2 len, float lob, float clp, vec3 c){
    vec2 v=vec2(dot(o,dir),dot(o,vec2(-dir.y,dir.x)))*len; float d=min(dot(v,v),clp); float b=.4*d-1., a=lob*d-1.; b*=b; a*=a; b=1.5625*b-.5625; float w=a*b; sum+=c*w; all+=w; }
  void main(){
    vec2 p=vUv*uIn-.5, f=fract(p); ivec2 i=ivec2(floor(p));
    vec3 B=at(i+ivec2(0,-1)),C=at(i+ivec2(1,-1)),E=at(i+ivec2(-1,0)),F=at(i),G=at(i+ivec2(1,0)),H=at(i+ivec2(2,0)),I=at(i+ivec2(-1,1)),J=at(i+ivec2(0,1)),K=at(i+ivec2(1,1)),L=at(i+ivec2(2,1)),N=at(i+ivec2(0,2)),O=at(i+ivec2(1,2));
    float b=lum(B),c=lum(C),e=lum(E),ff=lum(F),g=lum(G),hh=lum(H),ii=lum(I),j=lum(J),k=lum(K),l=lum(L),n=lum(N),o=lum(O);
    vec2 dir=vec2(0.); float len=0.;
    edge(dir,len,(1.-f.x)*(1.-f.y),b,e,ff,g,j); edge(dir,len,f.x*(1.-f.y),c,ff,g,hh,k); edge(dir,len,(1.-f.x)*f.y,ff,ii,j,k,n); edge(dir,len,f.x*f.y,g,j,k,l,o);
    float r=dot(dir,dir); dir=r<3e-5?vec2(1.,0.):dir/sqrt(r);
    len=len*.5; len*=len; float stretch=1./max(abs(dir.x),abs(dir.y)); vec2 s=vec2(1.+(stretch-1.)*len,1.-.5*len); float lob=.5-.29*len, clp=1./lob;
    vec3 sum=vec3(0.); float all=0.;
    tap(sum,all,vec2(0.,-1.)-f,dir,s,lob,clp,B); tap(sum,all,vec2(1.,-1.)-f,dir,s,lob,clp,C); tap(sum,all,vec2(-1.,1.)-f,dir,s,lob,clp,I); tap(sum,all,vec2(0.,1.)-f,dir,s,lob,clp,J);
    tap(sum,all,-f,dir,s,lob,clp,F); tap(sum,all,vec2(-1.,0.)-f,dir,s,lob,clp,E); tap(sum,all,vec2(1.,1.)-f,dir,s,lob,clp,K); tap(sum,all,vec2(2.,1.)-f,dir,s,lob,clp,L);
    tap(sum,all,vec2(2.,0.)-f,dir,s,lob,clp,H); tap(sum,all,vec2(1.,0.)-f,dir,s,lob,clp,G); tap(sum,all,vec2(1.,2.)-f,dir,s,lob,clp,O); tap(sum,all,vec2(0.,2.)-f,dir,s,lob,clp,N);
    // No ringing: never brighter or darker than the four texels around.
    gl_FragColor=vec4(clamp(sum/all,min(min(F,G),min(J,K)),max(max(F,G),max(J,K))),1.);
  }`;

/** Raises local contrast as far as it goes without clipping, then adds the grain. */
export const SHARPEN = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uT; uniform float uSharp,uGrain,uTime;
  void main(){
    vec2 px=1./vec2(textureSize(uT,0)); vec3 e=texture2D(uT,vUv).rgb;
    vec3 b=texture2D(uT,vUv-vec2(0.,px.y)).rgb,d=texture2D(uT,vUv-vec2(px.x,0.)).rgb,f=texture2D(uT,vUv+vec2(px.x,0.)).rgb,g=texture2D(uT,vUv+vec2(0.,px.y)).rgb;
    vec3 lo=min(min(b,d),min(f,g)), hi=max(max(b,d),max(f,g));
    vec3 a=min(lo,e)/max(4.*hi,1e-4), z=(1.-max(hi,e))/min(4.*lo-4.,-1e-4); vec3 q=max(-a,z);
    float k=max(-.1875,min(max(q.r,max(q.g,q.b)),0.))*uSharp;
    vec3 c=(k*(b+d+f+g)+e)/(4.*k+1.);
    c+=(h(gl_FragCoord.xy+fract(uTime)*97.)-.5)*(uGrain+.004);
    gl_FragColor=vec4(c,1.);
  }`;
