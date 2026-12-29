import * as THREE from 'three';
import { isMesh } from '../render/kit';

/** Both child models point along +y from the shoulder. The palm is 32 cm along. */
const PALM = 0.32;
const SEGMENT = 0.215;
const UP = new THREE.Vector3(0, 1, 0);

/** Bend at the elbow to reach the pen or lantern, keeping both bones and the hand rigid. */
export class ChildArm {
  private readonly shoulder: THREE.Vector3;
  private readonly upper: THREE.Mesh;
  private readonly elbow = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();

  constructor(private readonly fore: THREE.Group) {
    this.shoulder = fore.position.clone();
    const color = new THREE.Color();
    // Shorten the shaft at its base once. Child_Arm is quantized and shared with
    // the forest, so work in shoulder coordinates on an independent geometry.
    fore.traverse((part) => {
      if (!isMesh(part)) return;
      const geometry = part.geometry.clone();
      const colors = geometry.getAttribute('color');
      if (geometry.hasAttribute('color')) color.fromBufferAttribute(colors, 0);
      else color.copy((part.material as THREE.MeshStandardMaterial).color);

      part.updateMatrix();
      const inverse = part.matrix.clone().invert();
      const p = new THREE.Vector3();
      const positions = geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        p.fromBufferAttribute(positions, i).applyMatrix4(part.matrix);
        if (p.y > 0.05) continue;
        p.y += PALM - SEGMENT;
        p.applyMatrix4(inverse);
        positions.setXYZ(i, p.x, p.y, p.z);
      }
      part.geometry = geometry;
    });
    this.upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.034, SEGMENT, 2, 6).translate(0, SEGMENT / 2, 0),
      new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 }),
    );
    this.upper.position.copy(this.shoulder);
    fore.parent?.add(this.upper);
  }

  /** The target is in the child's coordinates, on his right (negative x). */
  reach(hand: THREE.Vector3): void {
    const dir = this.direction.subVectors(hand, this.shoulder);
    const half = Math.min(SEGMENT, dir.length() / 2);
    dir.normalize();
    // Equal bones put the elbow on the perpendicular bisector, out from his body.
    const elbow = this.elbow.set(-1, -0.35, -0.3);
    elbow.addScaledVector(dir, -elbow.dot(dir)).normalize();
    elbow.multiplyScalar(Math.sqrt(SEGMENT ** 2 - half ** 2)).addScaledVector(dir, half);
    this.upper.quaternion.setFromUnitVectors(UP, elbow.normalize());
    elbow.multiplyScalar(SEGMENT).add(this.shoulder);
    dir.subVectors(hand, elbow).normalize();
    this.fore.position.copy(elbow).addScaledVector(dir, SEGMENT - PALM);
    this.fore.quaternion.setFromUnitVectors(UP, dir);
  }
}
