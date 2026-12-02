import { describe, expect, it } from 'vitest';
import { createFlatWorld } from './flatWorld';
import { TileFlag } from './grid';

describe('createFlatWorld', () => {
  it('is deterministic per seed', () => {
    const a = createFlatWorld(123);
    const b = createFlatWorld(123);
    expect(Array.from(a.grid.flags)).toEqual(Array.from(b.grid.flags));
    expect(a.houses).toEqual(b.houses);
  });

  it('has roads, a walkable spawn and protected tiles for every seed', () => {
    for (let seed = 0; seed < 200; seed++) {
      const w = createFlatWorld(seed);
      const roads = w.grid.indices((i) => w.grid.has(i, TileFlag.Road));
      expect(roads.length).toBeGreaterThan(10);
      const spawn = w.grid.worldToIndex(w.spawn.x, w.spawn.z);
      expect(w.grid.has(spawn, TileFlag.Walkable)).toBe(true);
      expect(w.protectedTiles.has(spawn)).toBe(true);
      expect(w.protectedTiles.size).toBe(w.houses.length + 1);
    }
  });

  it('maps world positions to tiles and back', () => {
    const w = createFlatWorld(1);
    const t = w.grid.worldToTile(3.2, -4.6);
    expect(t).not.toBeNull();
    if (!t) return;
    expect(w.grid.tileCenter(t.x, t.z)).toEqual({ x: 3, z: -5 });
    expect(w.grid.worldToTile(100, 0)).toBeNull();
  });
});
