import * as THREE from 'three';
import { isMesh } from './kit';
import type { FaceSet, Vec3 } from './zFighting';

/**
 * Adds every drawn, depth-tested triangle under `root` to `set`, in world space, for the
 * z-fighting check of a whole scene. Skinned meshes (the elf) move, points and lines have no
 * area, and polygon-offset decals have already been pushed off their surface.
 */
export function addSceneFaces(root: THREE.Object3D, set: FaceSet): void {
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if (isMesh(o) && !(o instanceof THREE.SkinnedMesh)) addMesh(o, set);
  });
}

function addMesh(mesh: THREE.Mesh, set: FaceSet): void {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos) return;
  const index = geo.getIndex();
  const total = index ? index.count : pos.count;
  const colors = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  // three.js draws groups only with a material array; one material covers the whole geometry.
  const groups =
    Array.isArray(mesh.material) && geo.groups.length > 0
      ? geo.groups
      : [{ start: 0, count: total, materialIndex: 0 }];
  const instanced = mesh instanceof THREE.InstancedMesh ? mesh : null;
  const source = pathOf(mesh);
  const world = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const tint = new THREE.Color();
  const vertex = (k: number): number => (index ? index.getX(k) : k);
  const corner = (k: number): Vec3 =>
    v.fromBufferAttribute(pos, vertex(k)).applyMatrix4(world).toArray();

  for (let n = 0; n < (instanced ? instanced.count : 1); n++) {
    world.copy(mesh.matrixWorld);
    let instanceTint = '';
    if (instanced) {
      instanced.getMatrixAt(n, instance);
      world.multiply(instance);
      if (instanced.instanceColor) instanceTint = instanced.getColorAt(n, tint).getHexString();
    }
    for (const group of groups) {
      const mat = materials[group.materialIndex ?? 0];
      if (!mat?.visible || !mat.depthTest || !mat.colorWrite || mat.polygonOffset) continue;
      const look = `${lookOf(mat)}|${mesh.receiveShadow ? 'r' : ''}${instanceTint}`;
      const opts = {
        doubleSided: mat.side === THREE.DoubleSide,
        solid: !mat.transparent && mat.depthWrite,
      };
      const end = Math.min(total, group.start + group.count);
      for (let k = group.start; k + 2 < end; k += 3) {
        const faceLook =
          colors && mat.vertexColors
            ? `${look}|${tint.fromBufferAttribute(colors, vertex(k)).getHexString()}`
            : look;
        // A back-sided material shows the other face: flip the winding.
        if (mat.side === THREE.BackSide) {
          set.add(corner(k), corner(k + 2), corner(k + 1), faceLook, source, opts);
        } else set.add(corner(k), corner(k + 1), corner(k + 2), faceLook, source, opts);
      }
    }
  }
}

/** What a material looks like: equal strings draw the same colour at the same spot. */
function lookOf(mat: THREE.Material): string {
  if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial)) {
    return mat.uuid;
  }
  const lit = mat instanceof THREE.MeshStandardMaterial ? mat : null;
  return [
    mat.type,
    mat.color.getHexString(),
    lit?.emissive.getHexString() ?? '',
    lit?.emissiveIntensity ?? '',
    lit?.roughness ?? '',
    lit?.metalness ?? '',
    mat.opacity,
    mat.map?.uuid ?? '',
  ].join(':');
}

function pathOf(o: THREE.Object3D): string {
  const names: string[] = [];
  for (let p: THREE.Object3D | null = o; p && names.length < 3; p = p.parent) {
    if (p.name) names.unshift(p.name);
  }
  return names.join('/') || o.type;
}
