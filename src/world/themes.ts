import { generateWorld } from './generate';
import { generateBridges } from './bridges';
import { generateLakes } from './lakes';
import type { WorldData, WorldTheme } from './types';

/**
 * Which generator builds a globe (1-based, play order of src/globe/defs.ts). The cave has no world
 * of its own yet and uses the forest's.
 */
export function themeForGlobe(globeIndex: number): WorldTheme {
  return globeIndex === 2 ? 'lakes' : globeIndex === 3 ? 'bridges' : 'forest';
}

export function generateFor(theme: WorldTheme, seed: number): WorldData {
  if (theme === 'lakes') return generateLakes({ seed });
  if (theme === 'bridges') return generateBridges({ seed });
  return generateWorld({ seed });
}
