import type { GoalDef } from './types';

/**
 * Užburtas eglių miškas: three shards (docs/ISTORIJA.md). The lamps teach the interact action;
 * then the presents and the bells can be done in any order.
 */
export const GLOBE1_GOALS: readonly GoalDef[] = [
  {
    id: 'lights',
    kind: 'light',
    title: 'goal.lights.title',
    hint: 'goal.lights.hint',
    after: [],
    cheer: { step: 6, solved: 6 },
  },
  {
    id: 'presents',
    kind: 'deliver',
    title: 'goal.presents.title',
    hint: 'goal.presents.hint',
    after: ['lights'],
    colors: ['red', 'green', 'gold'],
    cheer: { step: 8, solved: 6 },
  },
  {
    id: 'bells',
    kind: 'sequence',
    title: 'goal.bells.title',
    hint: 'goal.bells.hint',
    after: ['lights'],
    cheer: { step: 5, solved: 6 },
  },
];
