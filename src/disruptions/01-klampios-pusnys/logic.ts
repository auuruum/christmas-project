import type { Rng } from '../../core/rng';
import { PLAYER_RADIUS } from '../../sim/simulation';
import type { WorldData } from '../../world/flatWorld';
import { TileFlag } from '../../world/grid';

export const DRIFT_FACTOR = 0.5;
export const EASE_TICKS = 9;
export const ROAD_BIAS = 0.7;
const STEP = (1 - DRIFT_FACTOR) / EASE_TICKS;

/** Moves the speed factor one tick towards its target and lands exactly on it. */
export function stepFactor(current: number, target: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= STEP + 1e-9) return target;
  return current + Math.sign(diff) * STEP;
}

/** Tiles where a drift may never lie: protected tiles, their neighbours, and tiles the elf can't stand on. */
export function forbiddenTiles(world: WorldData): Set<number> {
  const { grid } = world;
  const out = new Set<number>();
  for (const idx of world.protectedTiles) {
    const p = grid.pos(idx);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (grid.inGlobe(p.x + dx, p.z + dz)) out.add(grid.idx(p.x + dx, p.z + dz));
      }
    }
  }
  for (const idx of grid.indices()) {
    const p = grid.pos(idx);
    const c = grid.tileCenter(p.x, p.z);
    if (world.obstacles.some((o) => Math.hypot(c.x - o.x, c.z - o.z) < o.r + PLAYER_RADIUS))
      out.add(idx);
  }
  return out;
}

/** Each drift is a blob of tiles around a seed tile, seeded on roads with probability ROAD_BIAS. */
export function generateDrifts(world: WorldData, rng: Rng, count: number): number[][] {
  const { grid } = world;
  const forbidden = forbiddenTiles(world);
  const allowed = (i: number): boolean => grid.has(i, TileFlag.Walkable) && !forbidden.has(i);
  const roads = grid.indices((i) => allowed(i) && grid.has(i, TileFlag.Road));
  const anywhere = grid.indices(allowed);
  if (anywhere.length === 0) return [];

  const drifts: number[][] = [];
  for (let k = 0; k < count; k++) {
    const seedIdx =
      roads.length > 0 && rng.chance(ROAD_BIAS) ? rng.pick(roads) : rng.pick(anywhere);
    const s = grid.pos(seedIdx);
    const r = rng.range(1, 2.2);
    const reach = Math.ceil(r);
    const tiles: number[] = [];
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        const x = s.x + dx;
        const z = s.z + dz;
        if (!grid.inGlobe(x, z)) continue;
        const i = grid.idx(x, z);
        if (allowed(i)) tiles.push(i);
      }
    }
    drifts.push(tiles);
  }
  return drifts;
}
