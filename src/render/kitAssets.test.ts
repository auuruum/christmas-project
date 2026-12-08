import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** Top-level node names in public/models/kit.glb (its JSON chunk). */
function kitNodes(): string[] {
  const glb = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const length = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + length).toString('utf8')) as {
    nodes: { name?: string }[];
  };
  return json.nodes.map((n) => n.name ?? '');
}

it('the kit has the bridges globe models (art/blender/kit.py)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Bridge_Plank',
    'Bridge_Ice',
    'Bridge_Ice_Crack',
    'Bridge_Post',
    'Bridge_Broken',
    'Plank',
    'Beacon',
    'Beacon_Fire',
    'Cliff_Rock',
    'Ice_Spire',
    'Gate',
    'Gate_Door_L',
    'Gate_Door_R',
    'Gate_Lock',
    'Gate_Shackle',
    'Key_Part_1',
    'Key_Part_2',
    'Key_Part_3',
    'Road_Sign',
    'Road_Sign_Head',
    'Campfire',
    'Letter',
  ]) {
    expect(nodes, name).toContain(name);
  }
});
