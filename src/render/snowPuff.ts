import * as THREE from 'three';
import { PALETTE } from './palette';

const COUNT = 24;
/** Seconds a puff lasts. */
export const PUFF_TIME = 0.9;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * The snow puff where the elf lands (docs/ISTORIJA.md K16): a ring of snow lumps thrown out and
 * settling. One InstancedMesh, so a single draw call; directions are fixed, no randomness needed.
 */
export class SnowPuff {
  readonly mesh: THREE.InstancedMesh;
  private readonly material = new THREE.MeshStandardMaterial({
    color: PALETTE.snow,
    flatShading: true,
    roughness: 1,
    transparent: true,
    depthWrite: false,
  });
  private t = -1;
  /** 1: the landing from the fly-in; smaller for a little hop down a ledge. */
  private size = 1;
  private readonly origin = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.24, 0),
      this.material,
      COUNT,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  get active(): boolean {
    return this.t >= 0;
  }

  start(x: number, y: number, z: number, size = 1): void {
    this.origin.set(x, y, z);
    this.size = size;
    this.t = 0;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const k = Math.min(1, this.t / PUFF_TIME);
    if (k >= 1) {
      this.t = -1;
      this.mesh.visible = false;
      return;
    }
    const out = 1 - (1 - k) ** 3;
    for (let i = 0; i < COUNT; i++) {
      const a = i * GOLDEN;
      const reach = (0.9 + (i % 3) * 0.5) * this.size;
      const lift = (0.7 + ((i * 7) % 5) * 0.18) * this.size;
      this.p.set(
        this.origin.x + Math.cos(a) * reach * out,
        this.origin.y + 0.1 + lift * 4 * k * (1 - k),
        this.origin.z + Math.sin(a) * reach * out,
      );
      this.s.setScalar((1 - k * 0.7) * (0.7 + (i % 4) * 0.2) * Math.sqrt(this.size));
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.material.opacity = 1 - k * k;
  }
}
