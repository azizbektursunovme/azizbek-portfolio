import * as THREE from "three";
import { box, merge } from "./cityParts";
import { noise2 } from "./util";
import { weathered } from "./weather";

/*
 * What stands behind the avenue: panel towers with sun-lattices, a long bowed
 * hotel and a three-legged television mast. Their windows, lattices and ivy
 * are drawn by the surface, so a whole tower is a handful of boxes.
 */
const facade = () =>
  weathered({
    color: "#c4b8a2", color2: "#93897a", rough: 0.9, bump: 1.2, streak: 1, moss: 0.2,
    extra: /* glsl */ `
      { vec2 c_=vec2((A.x>A.z?P.z:P.x)/3.3,P.y/3.05), i_=floor(c_), f_=fract(c_)-.5; float up_=step(A.y,.5), row=wh(vec2(i_.x,vId*9.+3.)), one=wh(i_);
        float open=(1.-smoothstep(.29,.31,abs(f_.x)))*(1.-smoothstep(.27,.29,abs(f_.y-.04))), panel=(1.-smoothstep(.44,.46,abs(f_.x)))*(1.-smoothstep(.43,.45,abs(f_.y)));
        vec2 q_=abs(fract(c_*2.)-.5); float star=1.-smoothstep(.035,.06,abs(min(max(q_.x,q_.y),(q_.x+q_.y)*.7071)-.36)); float screen=step(.58,row), rail=step(row,.24)*step(f_.y,-.12);
        vec3 room=mix(vec3(.028,.034,.04),vec3(.24,.33,.4),step(.84,one)*.8), bars=mix(vec3(.62,.55,.44),vec3(.09,.36,.37),step(.8,row))*(.7+.6*fine);
        vec3 w_=mix(room,bars,screen*star); w_=mix(w_,vec3(.1,.38,.39)*(.6+.7*fine),rail*(1.-screen)*(.35+.65*star));
        col=mix(col,w_,up_*mix(open,panel,max(screen,rail))); col*=1.-.5*up_*(1.-smoothstep(.0,.06,.5-abs(f_.y)));
        // Creeper: thick at the foot, in long tongues higher up, over the roof edge.
        float vine=smoothstep(.6,.68,wf(vec2((A.x>A.z?P.z:P.x)*.19+vId*5.,P.y*.045))+.3*exp(-P.y*.07)+.1*(fine-.5)+(1.-up_)*.12);
        col=mix(col,mix(vec3(.022,.05,.014),vec3(.15,.215,.055),fine*fine*1.6),vine); hgt+=vine*fine*3.; }`,
  });

/** A tower as strips; with `torn` the top breaks off in steps. */
function tower(x: number, z: number, w: number, d: number, h: number, torn: number) {
  const g: THREE.BufferGeometry[] = [];
  const nx = Math.max(2, Math.round(w / 6.6)), nz = Math.max(2, Math.round(d / 6.6));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const loss = torn * Math.max(0, noise2(i * 0.9 + x, j * 0.8 + z) * 1.5 - 0.35);
      const hh = Math.max(9, Math.round((h * (1 - loss)) / 3.05) * 3.05);
      g.push(box(w / nx + 0.02, hh, d / nz + 0.02, x - w / 2 + (i + 0.5) * (w / nx), hh / 2, z - d / 2 + (j + 0.5) * (d / nz)));
    }
  if (!torn) g.push(box(w * 0.5, 3.2, d * 0.3, x, h + 1.6, z));
  return g;
}

export function landmarks() {
  const out = new THREE.Group();
  const wall = facade();
  const g: THREE.BufferGeometry[] = [
    ...tower(-41, -44, 14, 40, 49, 0), ...tower(-45, -112, 16, 34, 61, 0.5), ...tower(42, -70, 14, 40, 55, 0.42), ...tower(47, -138, 16, 34, 46, 0),
    ...tower(-33, -172, 26, 14, 37, 0.7), ...tower(70, -205, 34, 16, 52, 0.3),
  ];
  // The hotel: a shallow bow of slabs turned to the square.
  for (let i = 0; i < 13; i++) {
    const a = (i / 12 - 0.5) * 0.72;
    const hh = i > 8 ? 45.75 - (i - 8) * 6.1 : 45.75;
    g.push(new THREE.BoxGeometry(6.9, hh, 11).translate(0, hh / 2, -96).rotateY(-a).translate(-34, 0, -152));
  }
  const houses = new THREE.Mesh(merge(g), wall);
  out.add(houses);

  // The mast: three raking legs that meet a third of the way up.
  const H = 150, at = new THREE.Vector3(-7, 0, -300);
  const m: THREE.BufferGeometry[] = [];
  const leg = (a: number) => {
    const foot = new THREE.Vector3(Math.cos(a) * 21, 0, Math.sin(a) * 21), head = new THREE.Vector3(Math.cos(a) * 2, H * 0.36, Math.sin(a) * 2);
    const l = foot.distanceTo(head);
    m.push(new THREE.CylinderGeometry(1.5, 2.6, l, 8).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.clone().sub(foot).normalize())).translate(foot.x, foot.y, foot.z));
  };
  for (const a of [0.4, 0.4 + 2.094, 0.4 + 4.189]) leg(a);
  m.push(new THREE.CylinderGeometry(2.6, 4.2, H * 0.6, 14).translate(0, H * 0.3, 0), new THREE.CylinderGeometry(1.1, 2, H * 0.24, 10).translate(0, H * 0.7, 0), new THREE.CylinderGeometry(0.25, 0.8, H * 0.2, 8).translate(0, H * 0.92, 0));
  for (const [y, r, t] of [[0.36, 7.5, 3], [0.4, 9, 2.4], [0.44, 7, 2], [0.6, 4.4, 2.4], [0.82, 2.4, 1.2]] as const) m.push(new THREE.CylinderGeometry(r, r * 0.86, t, 24).translate(0, H * y, 0));
  // Fog would bleach it until the mountains showed through, so its haze is in the paint.
  const steel = weathered({ color: "#8f989c", color2: "#6f7a80", rough: 0.85, bump: 0.2, streak: 0.8 });
  steel.fog = false;
  const mast = new THREE.Mesh(merge(m).translate(at.x, at.y, at.z), steel);
  out.add(mast);
  for (const o of [houses, mast]) o.receiveShadow = false;
  return out;
}
