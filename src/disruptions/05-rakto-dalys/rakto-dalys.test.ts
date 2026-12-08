import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { solveGoal, useAt, waitForShake } from '../../debug/autoplay';
import { reachable, passableMask } from '../../nav/reach';
import { Simulation } from '../../sim/simulation';
import { bridgesReach } from '../../world/bridges';
import { layOutGate } from './logic';
import rule from '.';

const ID = rule.id;
const KEY = `${ID}/key:`;

function run(globeIndex = 3, seed = 12345): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

const keyCount = (sim: Simulation): number =>
  [...sim.interactions.all()].filter((it) => it.id.startsWith(KEY) && it.enabled()).length;

describe('trukdis-05', () => {
  it('only opens the gate after three distinct parts; parts survive falls, respawns and shakes', () => {
    const s = run();
    const { obstacles } = s.world;
    const gate = obstacles.at(-1);
    expect(gate).toBeDefined();
    expect(keyCount(s)).toBe(3);
    expect(useAt(s, `${KEY}0`)).toBe(true);
    expect(useAt(s, `${KEY}0`)).toBe(false);
    s.respawn('fell');
    s.respawn('manual');
    s.shake.force('span-collapse');
    waitForShake(s);
    expect(keyCount(s)).toBe(2);
    expect(obstacles.at(-1)).toBe(gate);
    expect(useAt(s, `${KEY}2`)).toBe(true);
    expect(keyCount(s)).toBe(1);
    expect(obstacles.at(-1)).toBe(gate);
    expect(useAt(s, `${KEY}1`)).toBe(true);
    expect(keyCount(s)).toBe(0);
    expect(obstacles.at(-1)).not.toBe(gate);
  });

  it('switching off removes the closed gate and all three actions; reactivation starts fresh', () => {
    const s = run(1, 987);
    expect(keyCount(s)).toBe(3);
    const withGate = s.world.obstacles.length;
    expect(useAt(s, `${KEY}0`)).toBe(true);
    s.rules.deactivate(ID);
    expect(s.world.obstacles).toHaveLength(withGate - 1);
    expect([...s.interactions.all()].filter((it) => it.id.startsWith(KEY))).toEqual([]);
    s.rules.activate(ID);
    expect(s.world.obstacles).toHaveLength(withGate);
    expect(keyCount(s)).toBe(3);
  });

  it('hides the parts on reachable tiles without crossing the gate in all three worlds', () => {
    for (const globeIndex of [1, 2, 3]) {
      for (let seed = 0; seed < 100; seed++) {
        const s = run(globeIndex, seed);
        const w = s.world;
        let reach = w.heights
          ? bridgesReach(w, true)
          : reachable(w.grid, passableMask(w.grid, w.obstacles), w.spawn);
        const shard = w.bridges?.bridgeShard;
        if (shard && !reach[w.grid.worldToIndex(shard.x, shard.z)]) reach = bridgesReach(w, false);
        expect(keyCount(s), `globe ${globeIndex}, seed ${seed}`).toBe(3);
        for (let i = 0; i < 3; i++) {
          const part = s.interactions.get(`${KEY}${i}`);
          if (!part) throw new Error('No key');
          expect(reach[w.grid.worldToIndex(part.x, part.z)]).toBe(1);
        }
      }
    }
  });

  it('stands across a bridge entrance and stops movement until unlocked', () => {
    const s = new Simulation({ seed: 12345, globeIndex: 3 });
    const w = s.world;
    const layout = layOutGate(w, s.rng.fork(`rule:${ID}`));
    if (!layout) throw new Error('No gate');
    expect(layout.gate.kind).toBe('bridge');
    const bridge = w.bridges?.bridges.find((b) => b.tiles[0] === layout.gate.tile);
    if (!bridge) throw new Error('No guarded bridge');
    const { x, z, dirX, dirZ } = layout.gate;
    const live = run();
    solveGoal(live, 'bridge');
    waitForShake(live);
    live.advance(400);
    const walk = (): number => {
      live.teleport(x - dirX * 0.97, z - dirZ * 0.97);
      live.advance(28, { moveX: dirX, moveZ: dirZ });
      return (live.player.x - x) * dirX + (live.player.z - z) * dirZ;
    };
    expect(walk()).toBeLessThan(0);
    for (let i = 0; i < 3; i++) expect(useAt(live, `${KEY}${i}`)).toBe(true);
    expect(walk()).toBeGreaterThan(0.5);
  });

  it('hides some keys beyond the camp when the repair goal can be done without the gate', () => {
    const s = run();
    const w = s.world;
    const before = bridgesReach(w, false);
    const keys = [...s.interactions.all()].filter((it) => it.id.startsWith(KEY));
    expect(keys.some((k) => !before[w.grid.worldToIndex(k.x, k.z)])).toBe(true);
  });

  it('the forest can use a house doorway fallback without chokepoint metadata', () => {
    const w = new Simulation({ seed: 2 }).world;
    const layout = layOutGate({ ...w, chokepoints: [] }, createRng(1));
    expect(layout?.gate.kind).toBe('door');
    expect(layout?.parts).toHaveLength(3);
  });
});
