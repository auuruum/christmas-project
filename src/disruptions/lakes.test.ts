import { describe, expect, it } from 'vitest';
import { solveAll } from '../debug/autoplay';
import { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { DISRUPTIONS } from '.';

/** The curses of globe 1 also run in the lakes (docs/ISTORIJA.md, Užšalę ežerai). */
describe('curses in the frozen lakes', () => {
  it('#1, #3 and #4 are active in globe 2; the icicles (#2) wait for the cave', () => {
    const sim = new Simulation({ seed: 5, globeIndex: 2, rules: DISRUPTIONS });
    expect(sim.world.theme).toBe('lakes');
    expect(sim.rules.activeIds()).toEqual(['trukdis-01', 'trukdis-03', 'trukdis-04']);
  });

  it('drifts (#1) and signs (#4) are laid out on the lakes for many seeds', () => {
    for (let seed = 0; seed < 60; seed++) {
      const sim = new Simulation({ seed, globeIndex: 2, rules: DISRUPTIONS });
      expect(sim.zones.all('drift').length, `seed ${seed}`).toBeGreaterThanOrEqual(4);
      const signs = sim.zones.all('reversed-sign');
      expect(signs.length, `seed ${seed}`).toBe(3);
      // Signs and drifts never cover the spawn by the campfire.
      const spawn = sim.world.grid.worldToIndex(sim.world.spawn.x, sim.world.spawn.z);
      for (const z of [...signs, ...sim.zones.all('drift')]) {
        if (z.shape.kind === 'tiles') expect(z.shape.tiles).not.toContain(spawn);
      }
      // Some drifts lie on the paths along the shore.
      const tiles = sim.zones
        .all('drift')
        .flatMap((z) => (z.shape.kind === 'tiles' ? z.shape.tiles : []));
      const onRoad = tiles.filter((i) => sim.world.grid.has(i, TileFlag.Road)).length;
      expect(onRoad, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('the lakes can be finished with every curse of the globe active', () => {
    for (let seed = 0; seed < 20; seed++) {
      const sim = new Simulation({ seed, globeIndex: 2, rules: DISRUPTIONS });
      solveAll(sim);
      expect(sim.goals?.complete, `seed ${seed}`).toBe(true);
    }
  }, 60_000);
});
