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
  part(brass, true);
  const noShadow = part(brass);
  const plate = part({ ...brass, map: new THREE.Texture() }, true);
  const ice = part({ roughness: 0.2 });
  const bridge = part({ roughness: 0.25 });

  kit.bake(root);

  expect(root.children).toHaveLength(5);
  for (const mesh of [noShadow, plate, ice, bridge]) expect(mesh.parent).toBe(root);
  const baked = root.children.find((mesh) => mesh.name.endsWith('_baked')) as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshStandardMaterial
  >;
  expect(baked.material).toMatchObject({ ...brass, vertexColors: true });
  expect(baked.castShadow).toBe(true);
});
