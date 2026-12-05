import { describe, expect, it } from 'vitest';
import { PINCH_ZOOM, pinchZoomDelta, wheelZoomDelta } from './pinch';

describe('pinchZoomDelta', () => {
  it('closing the fingers zooms out, spreading zooms in, by the ratio only', () => {
    expect(pinchZoomDelta(200, 100)).toBeCloseTo(PINCH_ZOOM, 9);
    expect(pinchZoomDelta(100, 200)).toBeCloseTo(-PINCH_ZOOM, 9);
    expect(pinchZoomDelta(400, 200)).toBeCloseTo(pinchZoomDelta(80, 40), 9);
    expect(pinchZoomDelta(150, 150)).toBe(0);
  });

  it('ignores degenerate spreads', () => {
    expect(pinchZoomDelta(0, 100)).toBe(0);
    expect(pinchZoomDelta(100, 0)).toBe(0);
    expect(pinchZoomDelta(Number.NaN, 100)).toBe(0);
  });
});

describe('wheelZoomDelta', () => {
  it('wheel down zooms out, up zooms in, one notch is a clamped step', () => {
    expect(wheelZoomDelta(100)).toBeCloseTo(0.15, 9);
    expect(wheelZoomDelta(-100)).toBeCloseTo(-0.15, 9);
    expect(wheelZoomDelta(3, 1)).toBeCloseTo(3 * 16 * 0.0015, 9);
    expect(wheelZoomDelta(1, 2)).toBe(0.25);
    expect(wheelZoomDelta(Number.NaN)).toBe(0);
  });
});
