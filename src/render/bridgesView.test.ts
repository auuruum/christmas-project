import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { globeShape } from '../globe/gameGlobe';
import { solveGoal, useAt } from '../debug/autoplay';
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
      const check = (): void => {
        vertices(view.root, (v, name) => {
          const out = Math.hypot(v.x, v.y - shape.domeY, v.z) - shape.domeRadius;
          const below = shape.collarY - v.y;
          if (out > worst.out || below > worst.below) {
            worst = { out: Math.max(out, worst.out), below: Math.max(below, worst.below), name };
          }
        });
      };
      check();
      // The abyss snow sinks up to 1.7 m (0.3 m/s) before it wraps: check it at its deepest too.
      view.update(1.69 / 0.3, false);
      check();
      disposeTree(view.root);
      expect(worst, `seed ${seed}`).toEqual({ out: 0, below: 0, name: '' });
    }
  });

  it('flickers the campfire and only animates beacons that have been lit', () => {
    const sim = new Simulation({ seed: 13, globeIndex: 3, rules: [] });
    const view = new BridgesView(sim, kit);
    const camp = view.root.getObjectByName('Campfire_Flame_hinge');
    const beacons = view.root.children.flatMap((o) => o.getObjectByName('Beacon_Fire_hinge') ?? []);
    expect(beacons).toHaveLength(3);
    expect(beacons.every((b) => !b.visible)).toBe(true);
    view.update(0.1, false);
    expect(camp?.scale.y).not.toBe(1);
    solveGoal(sim, 'bridge');
    expect(useAt(sim, 'beacons/beacon:0')).toBe(true);
    view.update(0.1, true);
    expect(beacons.map((b) => b.visible)).toEqual([true, false, false]);
    const rotation = beacons[0]?.rotation.y;
    view.update(0.1, true);
    expect(beacons[0]?.rotation.y).not.toBe(rotation);
    disposeTree(view.root);
  });

  it('blends an occluding cliff without stippling and restores opaque snow when clear', () => {
    const sim = new Simulation({ seed: 13, globeIndex: 3 });
    const view = new BridgesView(sim, kit);
    const cliff = view.root.getObjectByName('Ice_Cliff');
    if (!(cliff instanceof THREE.Mesh)) throw new Error('No cliff');
    const bounds = (cliff.geometry as THREE.BufferGeometry).boundingBox;
    if (!bounds) throw new Error('No cliff bounds');
    const material = cliff.material as THREE.MeshStandardMaterial;
    const z = (bounds.min.z + bounds.max.z) / 2;
    const elf = new THREE.Object3D();
    elf.position.set(bounds.min.x - 0.6, -1.65, z);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(bounds.max.x + 3, -1, z);
    view.update(0.1, true, camera, elf);
    expect(material.opacity).toBeLessThan(1);
    expect(material.transparent).toBe(true);
    expect(material.alphaHash).toBe(false);
    camera.position.set(elf.position.x, 10, z);
    view.update(0.1, true, camera, elf);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(false);
    expect(material.depthWrite).toBe(true);
    disposeTree(view.root);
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
