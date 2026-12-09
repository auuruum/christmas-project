import { describe, expect, it } from 'vitest';
import { FaceSet, findZFighting, type Vec3 } from './zFighting';

/** An axis-aligned box from `min` to `max`, faces outwards, as 12 triangles. */
function box(set: FaceSet, min: Vec3, max: Vec3, look: string): void {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const c = (i: number): Vec3 => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  // Corner indices of each face, counter-clockwise seen from outside.
  const quads: [number, number, number, number][] = [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6],
  ];
  for (const [a, b, d, e] of quads) {
    set.add(c(a), c(b), c(d), look, look, { doubleSided: false, solid: true });
    set.add(c(a), c(d), c(e), look, look, { doubleSided: false, solid: true });
  }
}

const OPTS = { gap: 0.001, minArea: 1e-6 };

describe('findZFighting', () => {
  it('finds a beam whose side lies in the plane of a wall (House_B)', () => {
    const set = new FaceSet();
    box(set, [0, 0, 0], [2, 1, 2], 'plaster');
    box(set, [1.9, 0.05, -0.01], [2, 0.95, 2.01], 'wood');
    const fights = findZFighting(set, OPTS);
    expect(fights.map((f) => f.looks)).toContainEqual(['plaster', 'wood']);
    const side = fights.find((f) => f.normal[0] > 0.99);
    expect(side?.at[0]).toBeCloseTo(2);
    expect(side?.gap).toBe(0);
  });

  it('accepts the same beam 1 cm proud of the wall', () => {
    const set = new FaceSet();
    box(set, [0, 0, 0], [2, 1, 2], 'plaster');
    box(set, [1.91, 0.05, -0.01], [2.01, 0.95, 2.01], 'wood');
    expect(findZFighting(set, OPTS)).toEqual([]);
  });

  it('finds faces closer than the gap, not only exactly coplanar ones', () => {
    const set = new FaceSet();
    box(set, [0, 0, 0], [1, 1, 1], 'wall');
    box(set, [0.2, 0.2, 1 - 0.95], [0.8, 0.8, 1.0005], 'sign');
    expect(findZFighting(set, OPTS)).toHaveLength(1);
    expect(findZFighting(set, { ...OPTS, gap: 0.0004 })).toEqual([]);
  });

  it('ignores faces that look alike', () => {
    const set = new FaceSet();
    box(set, [0, 0, 0], [1, 1, 1], 'snow');
    box(set, [0.5, 0, 0], [1, 2, 1], 'snow');
    expect(findZFighting(set, OPTS)).toEqual([]);
  });

  it('ignores a shared plane hidden inside the model', () => {
    // A core flush with the top of a post, both under a cap: nothing sees their shared top.
    const set = new FaceSet();
    box(set, [0, 0, 0], [1, 1, 1], 'post');
    box(set, [0.2, 0.5, 0.2], [0.8, 1, 0.8], 'core');
    expect(findZFighting(set, OPTS)).toHaveLength(1);
    box(set, [-0.1, 1, -0.1], [1.1, 1.2, 1.1], 'cap');
    expect(findZFighting(set, OPTS)).toEqual([]);
  });

  it('ignores the bottoms of a model standing on the ground', () => {
    const set = new FaceSet();
    box(set, [0, 0, 0], [1, 1, 1], 'wall');
    box(set, [-0.1, 0, -0.1], [1.1, 0.2, 1.1], 'foundation');
    expect(findZFighting(set, { ...OPTS, onGround: true })).toEqual([]);
    expect(findZFighting(set, OPTS)).toHaveLength(1);
  });

  it('back-to-back faces fight only when drawn from both sides', () => {
    const one = new FaceSet();
    box(one, [0, 0, 0], [1, 1, 1], 'a');
    box(one, [1, 0, 0], [2, 1, 1], 'b');
    expect(findZFighting(one, OPTS)).toEqual([]);
    // A thin double-sided panel along a wall: seen from the wall's side through a gap.
    const two = new FaceSet();
    two.add([0, 0, 0], [1, 0, 0], [1, 1, 0], 'panel', 'panel', { doubleSided: true, solid: true });
    two.add([0, 0, 0], [1, 1, 0], [1, 0, 0], 'wall', 'wall', { doubleSided: false, solid: true });
    expect(findZFighting(two, OPTS)).toHaveLength(1);
  });

  it('counts a shared area only if a camera point sees it', () => {
    const set = new FaceSet();
    box(set, [0, 0, 0], [2, 1, 2], 'plaster');
    box(set, [1.9, 0.05, -0.01], [2, 0.95, 2.01], 'wood');
    // A screen between the right side and the camera on that side.
    box(set, [2.5, -1, -1], [2.6, 3, 3], 'screen');
    expect(findZFighting(set, { ...OPTS, viewpoints: [[5, 0.5, 1]] })).toEqual([]);
    expect(findZFighting(set, { ...OPTS, viewpoints: [[2.3, 0.5, 1]] })).toHaveLength(1);
  });

  it('a transparent face fights only with a solid one', () => {
    const set = new FaceSet();
    set.add([0, 0, 0], [1, 0, 0], [1, 1, 0], 'glass', 'glass', {
      doubleSided: false,
      solid: false,
    });
    set.add([0, 0, 0], [1, 0, 0], [1, 1, 0], 'mist', 'mist', { doubleSided: false, solid: false });
    expect(findZFighting(set, OPTS)).toEqual([]);
    set.add([0, 0, 0], [1, 0, 0], [1, 1, 0], 'ice', 'ice', { doubleSided: false, solid: true });
    expect(findZFighting(set, OPTS)).toHaveLength(2);
  });

  it('finds faces crossing at a tiny angle far from the origin, only in the band where they meet', () => {
    const set = new FaceSet();
    // A flat quad 100 units away and another tilted 0.5° about the line x = 100.
    const tilt = Math.tan((0.5 * Math.PI) / 180);
    const at = (x: number, z: number, tilted: boolean): Vec3 => [100 + x, tilted ? x * tilt : 0, z];
    for (const tilted of [false, true]) {
      const look = tilted ? 'tilted' : 'flat';
      const opts = { doubleSided: false, solid: true };
      set.add(at(-1, 0, tilted), at(1, 1, tilted), at(1, 0, tilted), look, look, opts);
      set.add(at(-1, 0, tilted), at(-1, 1, tilted), at(1, 1, tilted), look, look, opts);
    }
    const fights = findZFighting(set, OPTS);
    expect(fights).toHaveLength(1);
    // Within 1 mm only over |x| < 0.001 / tan(0.5°) ≈ 0.115: a band 0.23 wide, 1 deep.
    expect(fights[0]?.area).toBeCloseTo(0.229, 2);
    expect(fights[0]?.gap).toBeLessThanOrEqual(0.001 + 1e-12);
  });
});
