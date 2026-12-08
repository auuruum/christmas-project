import { describe, expect, it } from 'vitest';
import { GLOBES, isUnlocked, nextGlobe, PLAYABLE_GLOBES } from './defs';

describe('globe progression', () => {
  it('opens the lakes only after the forest', () => {
    expect(isUnlocked(0, [])).toBe(true);
    expect(isUnlocked(1, [])).toBe(false);
    expect(isUnlocked(1, ['forest'])).toBe(true);
  });

  it('opens the bridges only after the lakes, and keeps the cave locked', () => {
    expect(PLAYABLE_GLOBES).toBe(3);
    expect(isUnlocked(2, ['forest'])).toBe(false);
    expect(isUnlocked(2, ['forest', 'lakes'])).toBe(true);
    expect(isUnlocked(3, ['forest', 'lakes', 'bridges'])).toBe(false);
    expect(isUnlocked(-1, [])).toBe(false);
    expect(GLOBES[1]?.id).toBe('lakes');
  });

  it('„Žaisti“ goes to the first globe not done yet', () => {
    expect(nextGlobe([])).toBe(0);
    expect(nextGlobe(['forest'])).toBe(1);
    // Every playable globe done: back to the first, completed globes can be replayed.
    expect(nextGlobe(['forest', 'lakes'])).toBe(2);
    expect(nextGlobe(['forest', 'lakes', 'bridges'])).toBe(0);
  });
});
