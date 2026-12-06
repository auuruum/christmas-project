import { describe, expect, it } from 'vitest';
import { DT } from '../core/loop';
import type { RuleDef } from '../rules/rule';
import { createFlatWorld } from '../world/flatWorld';
import { TileFlag } from '../world/grid';
import { BASE_STATS } from '../stats/base';
import { Simulation } from './simulation';

const RIGHT = { moveX: 1, moveZ: 0 };
const IDLE = { moveX: 0, moveZ: 0 };

/** A flat world whose tiles with x < -1 are plain snow and the rest slippery ice. */
function icyWorld(): ReturnType<typeof createFlatWorld> {
  const world = createFlatWorld(5);
  world.obstacles.length = 0;
  for (const i of world.grid.indices()) {
    const p = world.grid.pos(i);
    if (world.grid.tileCenter(p.x, p.z).x >= -1) world.grid.setFlag(i, TileFlag.Slippery, true);
  }
  return world;
}

describe('slippery ice', () => {
  it('builds speed up gradually instead of at once', () => {
    const sim = new Simulation({ seed: 1, world: icyWorld() });
    sim.teleport(0, 0);
    sim.advance(1, RIGHT);
    expect(sim.player.speed).toBeCloseTo(BASE_STATS['ice.accel'] * DT, 9);
    sim.advance(59, RIGHT);
    expect(sim.player.speed).toBeCloseTo(4, 9);
  });

  it('keeps sliding about 2.5 m after the controls are let go', () => {
    const sim = new Simulation({ seed: 1, world: icyWorld() });
    sim.teleport(0, -6);
    sim.advance(60, RIGHT);
    const from = sim.player.x;
    sim.advance(120, IDLE);
    const glide = sim.player.x - from;
    expect(glide).toBeGreaterThan(2.3);
    expect(glide).toBeLessThan(2.7);
    expect(sim.player.speed).toBe(0);
  });

  it('turns in a wide arc: the old direction fades out slowly', () => {
    const sim = new Simulation({ seed: 1, world: icyWorld() });
    sim.teleport(0, 0);
    sim.advance(60, RIGHT);
    const x = sim.player.x;
    sim.advance(20, { moveX: 0, moveZ: 1 });
    // A third of a second after turning he still drifts on along x.
    expect(sim.player.x - x).toBeGreaterThan(0.6);
  });

  it('stops at an obstacle instead of bouncing off it', () => {
    const world = icyWorld();
    world.obstacles.push({ x: 3, z: 0, r: 0.5 });
    const sim = new Simulation({ seed: 1, world });
    sim.teleport(-0.5, 0);
    sim.advance(90, RIGHT);
    sim.advance(30, IDLE);
    expect(sim.player.x).toBeCloseTo(3 - 0.5 - 0.35, 3);
    expect(sim.player.vx).toBeCloseTo(0, 6);
  });

  it('carries the walking speed from the snow onto the ice', () => {
    const sim = new Simulation({ seed: 1, world: icyWorld() });
    sim.teleport(-3, 0);
    sim.advance(30, RIGHT);
    expect(sim.player.x).toBeGreaterThan(-1);
    sim.advance(1, IDLE);
    expect(sim.player.speed).toBeGreaterThan(3.9);
  });

  it('on snow nothing changes: full speed at once, no slide', () => {
    const sim = new Simulation({ seed: 1, world: icyWorld() });
    sim.teleport(-9, 0);
    sim.advance(1, RIGHT);
    expect(sim.player.speed).toBeCloseTo(4, 9);
    sim.advance(1, IDLE);
    expect(sim.player.speed).toBe(0);
  });

  it('a zone tagged ice is just as slippery', () => {
    const sim = new Simulation({ seed: 1, world: createFlatWorld(5) });
    sim.zones.add({ tags: ['ice'], shape: { kind: 'circle', x: 0, z: -6, r: 3 }, source: 'test' });
    sim.teleport(0, -6);
    sim.advance(1, RIGHT);
    expect(sim.player.speed).toBeLessThan(1);
  });

  it('a slower walking speed (a drift) holds the slide to it at once', () => {
    const slow: RuleDef = {
      id: 'test:slow',
      kind: 'core',
      name: 'game.title',
      description: 'game.title',
      setup: (ctx) => {
        ctx.stats.addModifier({
          id: 'slow',
          stat: 'player.moveSpeed',
          phase: 'mul',
          op: 'mul',
          value: 0.5,
        });
      },
    };
    const sim = new Simulation({ seed: 1, world: icyWorld(), rules: [slow], activeRules: [] });
    sim.teleport(0, -6);
    sim.advance(60, RIGHT);
    sim.rules.activate('test:slow');
    sim.advance(1, RIGHT);
    expect(sim.player.speed).toBeCloseTo(2, 9);
  });

  it('a tumble on ice carries the elf further than on snow', () => {
    const slide = (x: number): number => {
      const sim = new Simulation({ seed: 1, world: icyWorld() });
      sim.teleport(x, -6);
      sim.knockback(0, 11);
      sim.advance(120, IDLE);
      return sim.player.z + 6;
    };
    expect(slide(4)).toBeGreaterThan(slide(-8) * 1.8);
  });

  it.each([1.59, 1.6])('reports the impact at contact after a %s m start', (distance) => {
    const world = icyWorld();
    world.obstacles.push({ x: 3, z: 0, r: 0.45 });
    const sim = new Simulation({ seed: 1, world });
    const bumps: { tick: number; speed: number }[] = [];
    sim.events.on('player:bump', ({ speed }) => bumps.push({ tick: sim.clock.tick, speed }));
    sim.teleport(3 - distance, 0);
    sim.advance(33, RIGHT);
    expect(bumps).toHaveLength(0);
    sim.advance(30, RIGHT);
    expect(bumps).toHaveLength(1);
    expect(bumps[0]?.tick).toBe(34);
    expect(bumps[0]?.speed).toBeCloseTo(2.833333, 6);
  });

  it('reports a bump once, with the speed towards the obstacle', () => {
    const world = icyWorld();
    world.obstacles.push({ x: 3, z: 0, r: 0.5 });
    const sim = new Simulation({ seed: 1, world });
    const bumps: number[] = [];
    sim.events.on('player:bump', (e) => bumps.push(e.speed));
    sim.teleport(-0.5, 0);
    sim.advance(120, RIGHT);
    expect(bumps).toHaveLength(1);
    expect(bumps[0]).toBeGreaterThan(3);
  });
});
