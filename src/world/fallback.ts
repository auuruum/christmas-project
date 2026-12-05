import type { FixedLayout } from './generate';

/**
 * The hand-made safe layout (PLAN §3.7): used when every seed fails validation. Same templates
 * as the generator, fixed angles, no noise; `generate.test.ts` checks that it always validates.
 */
export const FALLBACK_LAYOUT: FixedLayout = {
  groveAngle: Math.PI * 0.2,
  penAngle: Math.PI * 1.2,
  houseAngles: [Math.PI * 0.72, Math.PI * 1.62, Math.PI * 1.92],
};
