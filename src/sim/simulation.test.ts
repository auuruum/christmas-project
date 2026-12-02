import { describe, expect, it } from 'vitest';
import { DT } from '../core/loop';
import type { RuleDef } from '../rules/rule';
import { Simulation, type InputFrame } from './simulation';

function scripted(tick: number): InputFrame {
  return { moveX: Math.sin(tick * 0.05), moveZ: Math.cos(tick * 0.031) };
}

describe('Simulation', () => {
  it('moves the player at base speed', () => {
    const sim = new Simulation({ seed: 5 });
    sim.teleport(-2, 6);
    sim.advance(30, { moveX: 1, moveZ: 0 });
    expect(sim.player.x).toBeCloseTo(-2 + 4 * 30 * DT, 9);
    expect(sim.player.speed).toBeCloseTo(4, 9);
  });

  it('keeps the player inside the globe and out of obstacles', () => {
    const sim = new Simulation({ seed: 9 });
    sim.advance(600, { moveX: 1, moveZ: 0.3 });
    expect(Math.hypot(sim.player.x, sim.player.z)).toBeLessThanOrEqual(sim.world.grid.radius);
    sim.teleport(0, 3);
    sim.advance(120, { moveX: 0, moveZ: -1 });
    expect(Math.hypot(sim.player.x, sim.player.z)).toBeGreaterThanOrEqual(0.9);
  });

  it('is deterministic for the same seed and input', () => {
    const run = (): number => {
      const sim = new Simulation({ seed: 77 });
      for (let i = 0; i < 2000; i++) sim.tick(scripted(i));
      return sim.stateHash();
    };
    expect(run()).toBe(run());
  });

  it('activates rules unlocked for the globe and tears them down cleanly', () => {
    const rule: RuleDef = {
      id: 'test-rule',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      activation: { fromGlobe: 2 },
      setup(ctx) {
        ctx.stats.addModifier({
          id: 'test:slow',
          stat: 'player.moveSpeed',
          phase: 'mul',
          op: 'mul',
          value: 0.25,
        });
        ctx.zones.add({ tags: ['x'], shape: { kind: 'circle', x: 0, z: 0, r: 1 } });
        ctx.onTick(() => undefined);
      },
    };
    const early = new Simulation({ seed: 1, globeIndex: 1, rules: [rule] });
    expect(early.rules.activeIds()).toEqual([]);

    const sim = new Simulation({ seed: 1, globeIndex: 2, rules: [rule] });
    expect(sim.rules.activeIds()).toEqual(['test-rule']);
    expect(sim.stats.get('player.moveSpeed')).toBe(1);
    sim.rules.deactivate('test-rule');
    expect(sim.stats.get('player.moveSpeed')).toBe(4);
    expect(sim.zones.all().length).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
  });
});
