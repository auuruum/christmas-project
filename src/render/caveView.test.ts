import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { Simulation } from '../sim/simulation';
import { CaveView } from './caveView';
import { Kit } from './kit';

let kit: Kit;

beforeAll(async () => {
  const glb = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const buffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(buffer, ''));
});

function cave(seed = 4): { sim: Simulation; view: CaveView } {
  const sim = new Simulation({ seed, globeIndex: 4, rules: [] });
  return { sim, view: new CaveView(sim, kit) };
}

function named(root: THREE.Object3D, name: string): THREE.Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`no ${name}`);
  return found;
}

function instanced(root: THREE.Object3D, name: string): THREE.InstancedMesh {
  const found = named(root, name);
  if (!(found instanceof THREE.InstancedMesh)) throw new Error(`${name} is not instanced`);
  return found as THREE.InstancedMesh;
}

describe('the cave view', () => {
  it("draws the Grinch's prints facing up, left and right in turn", () => {
    for (const seed of [4, 9, 12]) {
      const { sim, view } = cave(seed);
      const prints = instanced(view.root, 'Grinch_Prints');
      expect(prints.count).toBeGreaterThan(3);
      const pos = prints.geometry.getAttribute('position');
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        const up = b.sub(a).cross(c.sub(a)).y;
        if (Math.abs(up) > 1e-9) expect(up, `seed ${seed}, triangle ${i / 3}`).toBeGreaterThan(0);
      }
      const { grid } = sim.world;
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const sides: number[] = [];
      for (let k = 0; k < prints.count; k++) {
        prints.getMatrixAt(k, m);
        m.decompose(p, q, new THREE.Vector3());
        const yaw = e.setFromQuaternion(q, 'YXZ').y;
        const t = grid.pos(grid.worldToIndex(p.x, p.z));
        const centre = grid.tileCenter(t.x, t.z);
        sides.push(Math.sign((p.x - centre.x) * Math.cos(yaw) - (p.z - centre.z) * Math.sin(yaw)));
      }
      for (let k = 1; k < sides.length; k++) {
        expect(sides[k], `seed ${seed}, print ${k}`).toBe(-(sides[k - 1] ?? 0));
      }
    }
  });
});
