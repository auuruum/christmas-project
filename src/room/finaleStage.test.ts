import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, expect, it } from 'vitest';
import { F } from '../cutscene/finale';
import { isMesh, Kit } from '../render/kit';
import { TABLE_TOP } from './finaleMountain';
import { FinaleStage } from './finaleStage';
import { OldGlobe } from './oldGlobe';

let kit: Kit;

beforeAll(async () => {
  const file = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  kit = new Kit(await loader.parseAsync(new Uint8Array(file).buffer, ''));
});

function staged() {
  const scene = new THREE.Scene();
  const oldGlobe = new OldGlobe(kit);
  scene.add(oldGlobe.root);
  const night = { starPlace: new THREE.Vector3(0, 3, -13), show: () => undefined };
  const stage = new FinaleStage({ scene, kit, oldGlobe, night });
  return { stage, oldGlobe };
}

it("the star's light leaves the sill before the scene ends", () => {
  const { stage, oldGlobe } = staged();
  const light = oldGlobe.root.children.find((o) => o instanceof THREE.PointLight);
  stage.update(F.home);
  expect(light?.intensity).toBeCloseTo(2.2);
  stage.update(F.end);
  expect(light?.intensity).toBeCloseTo(0);
});

function vertices(root: THREE.Object3D, visit: (p: THREE.Vector3) => void): void {
  const p = new THREE.Vector3();
  root.traverseVisible((o) => {
    if (!isMesh(o)) return;
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++)
      visit(p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
}

it('keeps his feet planted and his fingers at the rim throughout the push', () => {
  const { stage } = staged();
  const scene = stage.places[1]?.scene;
  const seat = scene?.getObjectsByProperty('name', 'Grinch_Stool')[1];
  const arms = scene?.getObjectsByProperty('name', 'Grinch_Forearm');
  const arm = arms?.find((o) => o.scale.x > 0);
  const farArm = arms?.find((o) => o.scale.x < 0);
  const body = scene?.getObjectByName('Grinch_Stand');
  if (!scene || !seat || !arm || !farArm || !body) throw new Error('incomplete meeting');
  const feet = new THREE.Box3();
  const initial = new THREE.Box3();
  for (let i = 0; i < (F.table - F.stool) * 60; i++) {
    const t = F.stool + i / 60;
    stage.update(t);
    scene.updateMatrixWorld(true);
    feet.makeEmpty();
    vertices(body, (p) => {
      if (p.y < 0.15) feet.expandByPoint(p);
    });
    if (i === 0) initial.copy(feet);
    expect(feet.min.y).toBeGreaterThan(-0.015);
    expect(feet.equals(initial)).toBe(true);
    let closest = -Infinity;
    vertices(farArm, (p) => {
      closest = Math.max(closest, p.z);
    });
    expect(closest).toBeLessThan(-0.39);
    let gap = Infinity;
    vertices(arm, (p) => {
      // kit.py ST_seat is an octagonal frustum, 20 cm below, 19 cm above.
      const x = Math.abs(p.x - seat.position.x);
      const z = Math.abs(p.z - seat.position.z);
      const rim = Math.max(x, z) + (Math.SQRT2 - 1) * Math.min(x, z);
      const radius = 0.19 + (0.46 - p.y) / 6;
      gap = Math.min(gap, Math.max(rim - radius, p.y - 0.46, 0.4 - p.y));
    });
    expect(gap, `at ${t}s`).toBeGreaterThanOrEqual(0);
    if (t >= F.push && t <= F.pushed) expect(gap, `at ${t}s`).toBeLessThan(0.012);
  }
});

it('keeps the lantern above the table and levels the team before touchdown', () => {
  const { stage } = staged();
  const past = stage.places[0]?.scene;
  const present = stage.places[1]?.scene;
  const lantern = past?.getObjectByName('Table_Lantern');
  const deer = present?.getObjectsByProperty('name', 'Sleigh_Deer');
  if (!past || !present || !lantern || !deer) throw new Error('incomplete mountain');
  expect(deer).toHaveLength(4);
  const bounds = new THREE.Box3();
  for (let t: number = F.take; t < F.present; t += 1 / 60) {
    stage.update(t);
    past.updateMatrixWorld(true);
    let base = Infinity;
    vertices(lantern, (p) => {
      base = Math.min(base, p.y);
    });
    expect(base).toBeGreaterThanOrEqual(TABLE_TOP);
  }
  for (let t: number = F.land; t < F.meet; t += 1 / 60) {
    stage.update(t);
    present.updateMatrixWorld(true);
    for (const body of deer) expect(bounds.setFromObject(body, true).min.y).toBeGreaterThan(-0.015);
  }
});

it('keeps flying through the old entrance and exit marks and across the star', () => {
  const { stage } = staged();
  const past = stage.places[0]?.scene;
  const team = past?.getObjectByName('Santa_Sleigh')?.parent;
  if (!past || !team) throw new Error('no sleigh');
  for (const t of [F.sleighIn - 0.1, F.sleighIn, F.sleighOut, F.sleighOut + 0.1]) {
    stage.update(t);
    expect(team.visible).toBe(true);
  }
  stage.update(11.8);
  const box = new THREE.Box3().setFromObject(team, true);
  expect(box.min.x).toBeLessThan(14);
  expect(box.max.x).toBeGreaterThan(14);
});

it('hides both glints under the lids while he squints into the light', () => {
  const { stage } = staged();
  stage.update(32.4);
  const scene = stage.place?.scene;
  const gaze = scene?.getObjectByName('Grinch_Gaze');
  if (!scene || !gaze) throw new Error('no gaze');
  scene.updateMatrixWorld(true);
  // From each eye centre, the lid must be farther away than the pupil and its glint.
  for (const tag of ['L', 'R']) {
    const lid = scene.getObjectByName(`Grinch_Lid_${tag}`);
    if (!lid?.parent) throw new Error('no lid');
    const centre = lid.parent.getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    let covered = 0;
    vertices(gaze, (p) => {
      const distance = p.distanceTo(centre);
      if (distance > 0.08) return; // The other eye.
      ray.set(
        p.clone().sub(centre).multiplyScalar(2).add(centre),
        centre.clone().sub(p).normalize(),
      );
      const hit = ray.intersectObject(lid)[0];
      if (!hit) throw new Error('uncovered pupil');
      expect(hit.distance).toBeLessThan(distance);
      covered++;
    });
    expect(covered).toBeGreaterThan(0);
  }
});
