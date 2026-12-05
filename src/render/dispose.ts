import * as THREE from 'three';

/**
 * Frees the GPU side of everything under `root`: geometries, materials and their textures.
 * Safe for resources shared with live objects (kit geometry, shared materials): three uploads
 * them again the next time they are drawn; the CPU data stays.
 */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    // Frees the instance matrix (and colour) buffers too.
    if (o instanceof THREE.InstancedMesh) o.dispose();
    const r = o as Partial<THREE.Mesh>;
    if (!r.geometry) return;
    r.geometry.dispose();
    const mats = Array.isArray(r.material) ? r.material : r.material ? [r.material] : [];
    for (const m of mats) {
      for (const value of Object.values(m)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      m.dispose();
    }
  });
}
