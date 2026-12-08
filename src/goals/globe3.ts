import type { GoalDef } from './types';

/**
 * Griūvantys ledo tiltai: three shards (docs/ISTORIJA.md). Mending the broken bridge teaches the
 * height and the abyss; then the beacons and the letter on the far pillar in any order.
 */
export const GLOBE3_GOALS: readonly GoalDef[] = [
  {
    id: 'bridge',
    kind: 'repair',
    title: 'goal.bridge.title',
    hint: 'goal.bridge.hint',
    compactHint: 'goal.bridge.hintCompact',
    after: [],
    cheer: { step: 6, solved: 6 },
  },
  {
    id: 'beacons',
    kind: 'beacons',
    title: 'goal.beacons.title',
    hint: 'goal.beacons.hint',
    compactHint: 'goal.beacons.hintCompact',
    after: ['bridge'],
    cheer: { step: 6, solved: 6 },
  },
  {
    id: 'letter',
    kind: 'farLetter',
    title: 'goal.farLetter.title',
    hint: 'goal.farLetter.hint',
    compactHint: 'goal.farLetter.hintCompact',
    after: ['bridge'],
    cheer: { step: 0, solved: 10 },
  },
];
