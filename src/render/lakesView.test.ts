import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/simulation';
import { createFlatWorld } from '../world/flatWorld';
import { Kit } from './kit';
import { LakesView } from './lakesView';

describe('the lakes campfire', () => {
  it('flickers around the scale imported from the model', async () => {
    const gltf = await new GLTFLoader().parseAsync(
      JSON.stringify({
        asset: { version: '2.0' },
        scenes: [{ nodes: [0] }],
        nodes: [
          { name: 'Campfire', children: [1] },
          { name: 'Campfire_Flame', scale: [0.26, 0.3, 0.24] },
        ],
      }),
      '',
    );
    const kit = new Kit(gltf);
    const flame = kit.clone('Campfire').getObjectByName('Campfire_Flame');
    if (!flame) throw new Error('missing flame');
    const sim = new Simulation({ seed: 0, world: createFlatWorld(5) });
    const view = new LakesView(sim, kit, flame, new Group());
    try {
      for (let i = 0; i < 10; i++) {
        view.update(0.1);
        expect(flame.scale.x).toBe(0.26);
        expect(flame.scale.z).toBe(0.24);
        expect(flame.scale.y).toBeGreaterThanOrEqual(0.3 * 0.86);
        expect(flame.scale.y).toBeLessThanOrEqual(0.3 * 1.14);
      }
      expect(flame.scale.y).not.toBe(0.3);
    } finally {
      view.dispose();
    }
  });
});
