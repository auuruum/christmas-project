import * as THREE from 'three';
import { addSceneFaces } from '../render/sceneFaces';
import { FaceSet, findZFighting, type Vec3, type ZFight } from '../render/zFighting';
import { ROOM_NEAR_MIN } from '../room/frame';

/**
 * Z-fighting in the assembled scenes (`window.__game.zFighting()`, tests/e2e/z-fighting.spec.ts):
 * models placed on each other, code-built geometry and decals, at the scale the camera sees them.
 * The models alone are checked in src/render/models.test.ts.
 */

/** Depth-buffer steps two parallel surfaces need between them never to flicker. */
const STEPS = 4;
/** The canvas and the composer both use a 24-bit depth buffer. */
const DEPTH_LEVELS = 2 ** 24;

export interface CameraView {
  position: THREE.Vector3;
  near: number;
}

/** Smallest depth difference a perspective camera resolves `distance` away. */
function depthStep(distance: number, near: number, far: number): number {
  return (distance * distance * (far - near)) / (far * near * DEPTH_LEVELS);
}

/** The menu room with its sill globes, seen from every camera view (RoomView.cameraViews). */
export function roomZFighting(scene: THREE.Scene, far: number, views: CameraView[]): string[] {
  const set = new FaceSet();
  addSceneFaces(scene, set);
  // The coarsest depth step any view has at a point: a far point seen with a near near plane.
  const gapAt = (p: Vec3): number => {
    let step = 0;
    for (const { position: c, near } of views) {
      const d = Math.hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z);
      step = Math.max(step, depthStep(d, near, far));
    }
    return STEPS * step;
  };
  const box = new THREE.Box3().setFromObject(scene);
  const reach = Math.max(
    ...views.map(
      (v) => box.distanceToPoint(v.position) + box.getSize(new THREE.Vector3()).length(),
    ),
  );
  const nearest = Math.min(...views.map((v) => v.near));
  return describe(
    findZFighting(set, {
      gap: { at: gapAt, max: STEPS * depthStep(reach, nearest, far) },
      minArea: 1e-8,
      viewpoints: views.map((v) => v.position.toArray()),
    }),
  );
}

/**
 * Solid faces closer to a room camera than its near plane reaches (with its corners, up to twice
 * `near`): the near plane would cut them open. Views at the smallest near plane are inside a globe
 * under the snow curtain and are left out.
 */
export function roomNearCuts(scene: THREE.Scene, views: CameraView[]): string[] {
  const set = new FaceSet();
  addSceneFaces(scene, set);
  const tri = new THREE.Triangle();
  const box = new THREE.Box3();
  const q = new THREE.Vector3();
  const cuts: string[] = [];
  for (const v of views) {
    if (v.near <= ROOM_NEAR_MIN) continue;
    const reach = v.near * 2;
    for (const f of set.faces) {
      if (!f.solid) continue;
      tri.a.fromArray(f.a);
      tri.b.fromArray(f.b);
      tri.c.fromArray(f.c);
      box.setFromPoints([tri.a, tri.b, tri.c]);
      if (box.distanceToPoint(v.position) >= reach) continue;
      const d = tri.closestPointToPoint(v.position, q).distanceTo(v.position);
      if (d < reach) {
        cuts.push(
          `${f.source} at ${d.toFixed(3)} from (${fmt(v.position.toArray())}), near ${v.near}`,
        );
        break;
      }
    }
  }
  return cuts;
}

/** A globe's scene under the game's orthographic camera, always looking down at it. */
export function gameZFighting(scene: THREE.Scene, camera: THREE.OrthographicCamera): string[] {
  const set = new FaceSet();
  addSceneFaces(scene, set);
  return describe(
    findZFighting(set, {
      gap: (STEPS * (camera.far - camera.near)) / DEPTH_LEVELS,
      minArea: 1e-6,
      onGround: true,
    }),
  );
}

function fmt(v: Vec3): string {
  return v.map((c) => c.toFixed(3)).join(', ');
}

function describe(fights: ZFight[]): string[] {
  return fights.map(
    (f) =>
      `${f.sources.join(' / ')}: ${f.looks.join(' vs ')} at (${fmt(f.at)}),` +
      ` normal (${f.normal.map((c) => c.toFixed(2)).join(', ')}), gap ${f.gap.toExponential(1)}`,
  );
}
