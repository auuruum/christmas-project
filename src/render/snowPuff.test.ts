import { describe, expect, it } from 'vitest';
import { PUFF_TIME, SnowPuff } from './snowPuff';

describe('SnowPuff', () => {
  it('shows on landing, throws snow outwards and hides itself when done', () => {
    const puff = new SnowPuff();
    expect(puff.mesh.visible).toBe(false);
    puff.start(2, 0, -1);
    expect(puff.active).toBe(true);
    expect(puff.mesh.visible).toBe(true);
    puff.update(PUFF_TIME / 2);
    const m = puff.mesh.instanceMatrix.array;
    // Lumps have left the landing spot.
    expect(Math.hypot((m[12] ?? 0) - 2, (m[14] ?? 0) + 1)).toBeGreaterThan(0.5);
    puff.update(PUFF_TIME);
    expect(puff.active).toBe(false);
    expect(puff.mesh.visible).toBe(false);
  });
});
