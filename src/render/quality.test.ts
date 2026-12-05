import { describe, expect, it } from 'vitest';
import {
  FpsProbe,
  initialQuality,
  isSoftwareRenderer,
  pixelRatioFor,
  QUALITY,
  qualityAfterProbe,
} from './quality';

describe('render quality', () => {
  it('recognises CPU rasterisers (regression: CI menu ran at ~4 fps)', () => {
    expect(
      isSoftwareRenderer(
        'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
      ),
    ).toBe(true);
    expect(isSoftwareRenderer('llvmpipe (LLVM 17.0.6, 256 bits)')).toBe(true);
    expect(isSoftwareRenderer('AMD Radeon Vega 8 Graphics (radeonsi, raven, LLVM 17.0.6)')).toBe(
      false,
    );
    expect(isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')).toBe(false);
  });

  it('halves the resolution on software GL and caps it at 1.5 otherwise', () => {
    expect(pixelRatioFor(2, true)).toBe(0.5);
    expect(pixelRatioFor(2, false)).toBe(1.5);
    expect(pixelRatioFor(1, false)).toBe(1);
  });
});

describe('graphics profiles', () => {
  it('starts on Medium, Low for CPU rendering', () => {
    expect(initialQuality(false)).toBe('medium');
    expect(initialQuality(true)).toBe('low');
  });

  it('the probe only steps down', () => {
    expect(qualityAfterProbe('high', 58)).toBe('high');
    expect(qualityAfterProbe('high', 40)).toBe('medium');
    expect(qualityAfterProbe('medium', 40)).toBe('medium');
    expect(qualityAfterProbe('medium', 20)).toBe('low');
    expect(qualityAfterProbe('low', 70)).toBe('low');
  });

  it('profiles follow PLAN §9: Low has no post-processing, more snow the higher', () => {
    expect(QUALITY.low.postFx).toBe(false);
    expect(QUALITY.medium.smaa && QUALITY.medium.bloom && QUALITY.medium.vignette).toBe(true);
    expect(QUALITY.low.snow).toBe(1500);
    expect(QUALITY.medium.snow).toBe(4000);
    expect(QUALITY.high.snow).toBe(8000);
    expect(pixelRatioFor(3, false, QUALITY.low.maxPixelRatio)).toBe(1);
  });

  it('the FPS probe skips warm-up frames and reports once', () => {
    const results: number[] = [];
    const probe = new FpsProbe(1, (fps) => results.push(fps), 2);
    for (let i = 0; i < 2; i++) probe.frame(1);
    for (let i = 0; i < 40; i++) probe.frame(1 / 30);
    expect(results).toHaveLength(1);
    expect(results[0]).toBeCloseTo(30, 0);
  });
});
