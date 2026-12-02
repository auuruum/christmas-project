import { describe, expect, it } from 'vitest';
import { isoAzimuth, screenToWorld } from './iso';

describe('screenToWorld', () => {
  it('maps "up" to the direction the camera looks', () => {
    const a = isoAzimuth(0);
    const camDir = { x: -Math.sin(a), z: -Math.cos(a) };
    const up = screenToWorld(0, 1, a);
    expect(up.x).toBeCloseTo(camDir.x, 9);
    expect(up.z).toBeCloseTo(camDir.z, 9);
  });

  it('keeps diagonal input at unit length', () => {
    const d = screenToWorld(1, 1, isoAzimuth(1));
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1, 9);
  });

  it('"right" is perpendicular to "up"', () => {
    const a = isoAzimuth(2);
    const up = screenToWorld(0, 1, a);
    const right = screenToWorld(1, 0, a);
    expect(up.x * right.x + up.z * right.z).toBeCloseTo(0, 9);
  });
});
