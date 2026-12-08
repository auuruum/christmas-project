import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { globeShape } from '../globe/gameGlobe';
import { solveGoal } from '../debug/autoplay';
import { IDLE, Simulation } from '../sim/simulation';
import { generateBridges } from '../world/bridges';
import { BridgesView } from './bridgesView';
import { disposeTree } from './dispose';
import { Kit } from './kit';

let kit: Kit;

beforeAll(async () => {
  const glb = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const buffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(buffer, ''));
});

/** Every drawn vertex of the view, instances included, in the level's own space. */
function vertices(root: THREE.Object3D, visit: (v: THREE.Vector3, name: string) => void): void {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const instance = new THREE.Matrix4();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) && !(o instanceof THREE.Points)) return;
    const geometry = o.geometry as THREE.BufferGeometry;
    const pos = geometry.getAttribute('position');
    const count = o instanceof THREE.InstancedMesh ? o.count : 1;
    for (let k = 0; k < count; k++) {
      if (o instanceof THREE.InstancedMesh) o.getMatrixAt(k, instance);
      else instance.identity();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(instance).applyMatrix4(o.matrixWorld);
        visit(v, o.name || o.parent?.name || o.type);
      }
    }
  });
}

describe('the bridges level inside its snow globe', () => {
  it('keeps every cliff, the abyss, its mist and snow inside the glass and above the pedestal', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const sim = new Simulation({ seed, world: generateBridges({ seed }) });
      const shape = globeShape(sim.world.grid.radius);
      const view = new BridgesView(sim, kit);
      let worst = { out: 0, below: 0, name: '' };
      vertices(view.root, (v, name) => {
        const out = Math.hypot(v.x, v.y - shape.domeY, v.z) - shape.domeRadius;
        const below = shape.collarY - v.y;
        if (out > worst.out || below > worst.below) {
          worst = { out: Math.max(out, worst.out), below: Math.max(below, worst.below), name };
        }
      });
      disposeTree(view.root);
      expect(worst, `seed ${seed}`).toEqual({ out: 0, below: 0, name: '' });
    }
  });

  it('the taken letter hops up into the elf, then is gone', () => {
    const sim = new Simulation({ seed: 13, globeIndex: 3, rules: [] });
    const sites = sim.world.bridges;
    if (!sites) throw new Error('no bridges');
    const view = new BridgesView(sim, kit);
    const letter = view.root.getObjectByName('Letter');
    if (!letter) throw new Error('no letter');
    solveGoal(sim, 'bridge');
    view.update(0.1, false);
    expect(letter.visible).toBe(true);
    const elf = new THREE.Object3D();
    sim.teleport(sites.letter.x, sites.letter.z);
    sim.tick(IDLE);
    sim.tick(IDLE);
    elf.position.set(sim.player.x, sim.player.y, sim.player.z);
    const from = letter.position.clone();
    view.update(0.3, false, undefined, elf);
    // Half way: still there, higher than where it lay, on its way up to the elf.
    expect(letter.visible).toBe(true);
    expect(letter.position.y).toBeGreaterThan(from.y);
    view.update(0.4, false, undefined, elf);
    expect(letter.visible).toBe(false);
    disposeTree(view.root);
  });
});
