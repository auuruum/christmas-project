import { generateWorld } from './generate';
import { generateLakes } from './lakes';
import type { WorldData, WorldTheme } from './types';

/**
 * Which generator builds a globe (1-based, play order of src/globe/defs.ts). The bridges and the
 * cave have no world of their own yet and use the forest's.
 */
export function themeForGlobe(globeIndex: number): WorldTheme {
  return globeIndex === 2 ? 'lakes' : 'forest';
}

export function generateFor(theme: WorldTheme, seed: number): WorldData {
  return theme === 'lakes' ? generateLakes({ seed }) : generateWorld({ seed });
}
