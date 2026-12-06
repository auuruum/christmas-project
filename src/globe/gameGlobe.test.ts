import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { Kit } from '../render/kit';
import { GameGlobe } from './gameGlobe';

it('draws the inner glass only in the wide shot of an active shake', () => {
  const scene = new THREE.Group();
  for (const name of ['Pedestal', 'Grinch_Hand']) {
    const asset = new THREE.Group();
    asset.name = name;
    scene.add(asset);
  }
  const globe = new GameGlobe(
    new Kit({ scene } as GLTF),
    12,
    'globe.forest',
    0,
    new THREE.Texture(),
  );
  const inner = globe.tilt.getObjectByProperty('renderOrder', 8) as THREE.Mesh<
    THREE.SphereGeometry,
    THREE.ShaderMaterial
  >;

  globe.setGlare(1, false);
  expect(inner.visible).toBe(false);
  globe.setGlare(0.3, true);
  expect(inner.visible).toBe(false);
  globe.setGlare(0.85, true);
  expect(inner.visible).toBe(true);
  expect(inner.material.uniforms.uFade?.value).toBeCloseTo(0.5);
  globe.setGlare(0.9, true);
  expect(inner.material.uniforms.uFade?.value).toBe(1);
  globe.setGlare(0.9, false);
  expect(inner.visible).toBe(false);
});
