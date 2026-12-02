import { describe, expect, it } from 'vitest';
import { clampFrameDt, consumeFrame, DT, MAX_STEPS_PER_FRAME } from './loop';

describe('consumeFrame', () => {
  it('runs one step per 1/60 s and keeps the remainder', () => {
    const r = consumeFrame(0, DT * 2.5);
    expect(r.steps).toBe(2);
    expect(r.acc).toBeCloseTo(DT * 0.5, 10);
  });

  it('caps steps per frame and drops the backlog', () => {
    const r = consumeFrame(0, 1);
    expect(r.steps).toBe(MAX_STEPS_PER_FRAME);
    expect(r.acc).toBeLessThan(DT);
  });

  it('ignores negative frame times', () => {
    expect(consumeFrame(0, -1)).toEqual({ steps: 0, acc: 0 });
  });

  it('clamps the frame time passed to rendering', () => {
    expect(clampFrameDt(-0.004)).toBe(0);
    expect(clampFrameDt(60)).toBe(0.25);
    expect(clampFrameDt(0.016)).toBe(0.016);
  });
});
