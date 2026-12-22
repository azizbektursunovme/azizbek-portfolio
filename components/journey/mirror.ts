import * as THREE from "three";

/** Renders the scene mirrored in the ground, for puddles. Cheap: small target, no grass (layer 1). */
export class Mirror {
  readonly target: THREE.WebGLRenderTarget;
  readonly matrix = new THREE.Matrix4();
  private cam = new THREE.PerspectiveCamera();
  constructor(size: number, private y = 0) {
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
  }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera) {
    const c = this.cam;
    const dir = eye.getWorldDirection(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(eye.quaternion);
    c.position.copy(eye.position).setY(2 * this.y - eye.position.y);
    c.up.set(up.x, -up.y, up.z);
    c.lookAt(c.position.clone().add(new THREE.Vector3(dir.x, -dir.y, dir.z)));
    c.projectionMatrix.copy(eye.projectionMatrix);
    c.updateMatrixWorld();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // Clip everything below the water with an oblique near plane.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.y - 0.02).applyMatrix4(c.matrixWorldInverse);
    const v = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(v.x) + p[8]) / p[0], (Math.sign(v.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    v.multiplyScalar(2 / v.dot(q));
    p[2] = v.x; p[6] = v.y; p[10] = v.z + 1; p[14] = v.w;
    r.setRenderTarget(this.target);
    r.render(scene, c);
    r.setRenderTarget(null);
  }
  dispose() { this.target.dispose(); }
}
