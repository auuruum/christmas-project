import { TileFlag, type TileGrid } from '../world/grid';
import type { Obstacle, Point } from '../world/types';

/** Elf radius used for clearance (matches PLAYER_RADIUS in src/sim/simulation.ts). */
const CLEARANCE = 0.35;

/** Tiles the elf can stand on: walkable floor whose centre is clear of every obstacle. */
export function passableMask(grid: TileGrid, obstacles: readonly Obstacle[]): Uint8Array {
  const mask = new Uint8Array(grid.flags.length);
  for (const i of grid.indices((idx) => grid.has(idx, TileFlag.Walkable))) {
    const p = grid.pos(i);
    const c = grid.tileCenter(p.x, p.z);
    if (obstacles.every((o) => Math.hypot(c.x - o.x, c.z - o.z) >= o.r + CLEARANCE)) mask[i] = 1;
  }
  return mask;
}

/**
 * Flood fill (4 neighbours) over passable tiles from a world point; 1 = reachable. `step` may
 * forbid crossing a tile edge (walkable height: cliffs, ramp sides, rope rails).
 */
export function reachable(
  grid: TileGrid,
  passable: Uint8Array,
  from: Point,
  step?: (from: number, dx: number, dz: number) => boolean,
): Uint8Array {
  const out = new Uint8Array(passable.length);
  const start = grid.worldToIndex(from.x, from.z);
  if (start < 0 || !passable[start]) return out;
  const stack = [start];
  out[start] = 1;
  while (stack.length > 0) {
    const i = stack.pop() as number;
    const p = grid.pos(i);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = p.x + dx;
      const z = p.z + dz;
      if (!grid.inGlobe(x, z)) continue;
      const j = grid.idx(x, z);
      if (passable[j] && !out[j] && (!step || step(i, dx, dz))) {
        out[j] = 1;
        stack.push(j);
      }
    }
  }
  return out;
}

/** True when a reachable tile centre lies within `radius` of the point. */
export function canReach(grid: TileGrid, reach: Uint8Array, p: Point, radius: number): boolean {
  const r = Math.ceil(radius) + 1;
  const t = grid.worldToTile(p.x, p.z);
  const cx = t ? t.x : Math.round(p.x + grid.radius);
  const cz = t ? t.z : Math.round(p.z + grid.radius);
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx;
      const z = cz + dz;
      if (!grid.inGlobe(x, z) || !reach[grid.idx(x, z)]) continue;
      const c = grid.tileCenter(x, z);
      if (Math.hypot(c.x - p.x, c.z - p.z) <= radius) return true;
    }
  }
  return false;
}
