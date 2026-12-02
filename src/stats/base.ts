export const BASE_STATS = {
  'player.moveSpeed': 4,
} as const satisfies Record<string, number>;

export type StatId = keyof typeof BASE_STATS;
