import * as THREE from 'three';
import { t } from '../../i18n';
import type { RuleViewContext } from '../../rules/rule';
import type { WorldData } from '../../world/flatWorld';

export function setupDriftView(
  view: RuleViewContext,
  world: WorldData,
  drifts: readonly (readonly number[])[],
  factor: () => number,
): void {
  const tiles = [...new Set(drifts.flat())];
  if (tiles.length > 0) {
    const mounds = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.72, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xcfe0ff,
        emissiveIntensity: 0.25,
        roughness: 0.6,
        flatShading: true,
      }),
      tiles.length,
    );
    mounds.receiveShadow = true;
    mounds.castShadow = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    tiles.forEach((idx, n) => {
      const tp = world.grid.pos(idx);
      const c = world.grid.tileCenter(tp.x, tp.z);
      // Cheap per-tile variation so the drift surface looks lumpy; purely cosmetic.
      const v = ((idx * 2654435761) >>> 0) / 4294967296;
      p.set(c.x, -0.02, c.z);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, v * Math.PI * 2);
      s.set(1, 0.3 + v * 0.15, 1);
      mounds.setMatrixAt(n, m.compose(p, q, s));
    });
    view.addToWorld(mounds);
  }

  view.addIndicator({
    id: 'trukdis-01:drift',
    text: () => t('hud.drift'),
    visible: () => factor() < 1,
  });
}
