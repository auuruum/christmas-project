import type { GoalDef } from './types';

/**
 * Užšalę ežerai: three shards (docs/ISTORIJA.md). The frozen presents teach sliding on the ice;
 * then the star pattern and the letter in the wind can be done in any order.
 */
export const GLOBE2_GOALS: readonly GoalDef[] = [
  {
    id: 'blocks',
    kind: 'break',
    title: 'goal.blocks.title',
    hint: 'goal.blocks.hint',
    compactHint: 'goal.blocks.hintCompact',
    after: [],
    cheer: { step: 8, solved: 6 },
  },
  {
    id: 'star',
    kind: 'pattern',
    title: 'goal.star.title',
    hint: 'goal.star.hint',
    compactHint: 'goal.star.hintCompact',
    after: ['blocks'],
    cheer: { step: 5, solved: 6 },
  },
  {
    id: 'letter',
    kind: 'letter',
    title: 'goal.letter.title',
    hint: 'goal.letter.hint',
    compactHint: 'goal.letter.hintCompact',
    after: ['blocks'],
    cheer: { step: 0, solved: 10 },
  },
];
