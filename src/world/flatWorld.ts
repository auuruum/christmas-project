import { createRng } from '../core/rng';
import { TileFlag, TileGrid } from './grid';

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

export interface WorldData {
  seed: number;
  grid: TileGrid;
  spawn: { x: number; z: number };
  tree: { x: number; z: number };
  houses: { x: number; z: number; rotY: number }[];
  obstacles: Obstacle[];
  /** Tiles that rules must never cover or block (spawn, doorsteps). */
  protectedTiles: ReadonlySet<number>;
}

const PLAZA_RADIUS = 2.5;

/**
 * Temporary layout until the real generator (docs/PLAN.md §3.7): a flat round globe with a
 * plaza and tree in the middle and roads leading out to houses.
 */
export function createFlatWorld(seed: number, radius = 11): WorldData {
  const rng = createRng(seed).fork('worldgen');
  const grid = new TileGrid(radius);
  for (const i of grid.indices()) {
    grid.setFlag(i, TileFlag.Walkable, true);
    const { x, z } = grid.pos(i);
    const c = grid.tileCenter(x, z);
    if (Math.hypot(c.x, c.z) <= PLAZA_RADIUS) grid.setFlag(i, TileFlag.Plaza, true);
  }

  const houseCount = rng.int(3, 5);
  const offset = rng.range(0, Math.PI * 2);
  const houses: WorldData['houses'] = [];
  const protectedTiles = new Set<number>();
  for (let h = 0; h < houseCount; h++) {
    const angle = offset + (h / houseCount) * Math.PI * 2 + rng.range(-0.25, 0.25);
    const dist = radius - 3;
    const hx = Math.cos(angle) * dist;
    const hz = Math.sin(angle) * dist;
    houses.push({ x: hx, z: hz, rotY: -angle + Math.PI / 2 });
    for (let d = PLAZA_RADIUS; d <= dist - 1.5; d += 0.25) {
      const i = grid.worldToIndex(Math.cos(angle) * d, Math.sin(angle) * d);
      if (i >= 0) grid.setFlag(i, TileFlag.Road, true);
    }
    const door = grid.worldToIndex(Math.cos(angle) * (dist - 1.5), Math.sin(angle) * (dist - 1.5));
    if (door >= 0) protectedTiles.add(door);
  }

  const spawn = { x: 0, z: 2 };
  const spawnIdx = grid.worldToIndex(spawn.x, spawn.z);
  if (spawnIdx >= 0) protectedTiles.add(spawnIdx);

  const obstacles: Obstacle[] = [
    { x: 0, z: 0, r: 0.9 },
    ...houses.map((h) => ({ x: h.x, z: h.z, r: 1.2 })),
  ];

  return { seed, grid, spawn, tree: { x: 0, z: 0 }, houses, obstacles, protectedTiles };
}
