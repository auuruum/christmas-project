import type { RuleDef } from '../../rules/rule';
import { KEY_PARTS, KEY_REACH, layOutGate } from './logic';
import { showGate } from './view';

const raktoDalys: RuleDef = {
  id: 'trukdis-05',
  kind: 'disruption',
  day: 5,
  released: '2026-12-06',
  name: 'rules.trukdis05.name',
  description: 'rules.trukdis05.description',
  task: 'rules.trukdis05.task',
  activation: { fromGlobe: 3 },
  setup(ctx) {
    const layout = layOutGate(ctx.world, ctx.rng, ctx.player);
    if (!layout) return;
    const { x, z, r } = layout.gate;
    const open = ctx.addObstacle({ x, z, r });
    const held = new Set<number>();
    layout.parts.forEach((p, i) => {
      ctx.interact({
        ...p,
        id: `key:${i}`,
        verb: 'act.pickup',
        radius: KEY_REACH,
        marker: false,
        enabled: () => !held.has(i),
        act: () => {
          held.add(i);
          if (held.size === KEY_PARTS) open();
        },
      });
    });
    showGate(
      ctx,
      layout,
      (i) => held.has(i),
      () => held.size,
    );
  },
};

export default raktoDalys;
