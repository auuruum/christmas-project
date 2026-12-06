import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { Kit } from './kit';

it('bakes matching brass parts without changing glossy surfaces, shadows or the textured plate', () => {
  const kit = new Kit({ scene: new THREE.Group() } as GLTF);
  const root = new THREE.Group();
  const part = (material: THREE.MeshStandardMaterialParameters, castShadow = false) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ flatShading: true, ...material }),
    );
    mesh.castShadow = castShadow;
    root.add(mesh);
    return mesh;
  };

  const brass = { roughness: 0.35, metalness: 0.8 };
  part(brass, true);
  part({ roughness: Math.fround(brass.roughness), metalness: Math.fround(brass.metalness) }, true);
  const noShadow = part(brass);
  const plate = part({ ...brass, map: new THREE.Texture() }, true);
  const mapped = part({ ...brass, roughnessMap: new THREE.Texture() }, true);
  const decal = part({ ...brass, polygonOffset: true }, true);
  const hidden = part(brass, true);
  hidden.visible = false;
  const ice = part({ roughness: 0.2 });
  const bridge = part({ roughness: 0.25 });

  kit.bake(root);

  const unmerged = [noShadow, plate, mapped, decal, hidden, ice, bridge];
  expect(root.children).toHaveLength(unmerged.length + 1);
  for (const mesh of unmerged) expect(mesh.parent).toBe(root);
  const baked = root.children.find((mesh) => mesh.name.endsWith('_baked')) as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshStandardMaterial
  >;
  expect(baked.material.roughness).toBeCloseTo(brass.roughness);
  expect(baked.material.metalness).toBeCloseTo(brass.metalness);
  expect(baked.material.vertexColors).toBe(true);
  expect(baked.castShadow).toBe(true);
});
