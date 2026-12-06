export const BASE_STATS = {
  'player.moveSpeed': 4,
  /** On slippery ice: how fast the elf gains or changes speed (m/s²); on snow it is instant. */
  'ice.accel': 5,
  /** On slippery ice without input: how fast the slide dies out (m/s²); 4 m/s glides 2.5 m. */
  'ice.friction': 3.2,
  /** Push (m/s) the elf gets when a shake knocks him over; carries him about 0.11 × this far. */
  'shake.tumbleSpeed': 11,
  /** How clearly the player sees the globe: 1 = clear, lower = darker screen (floor in render). */
  'view.visibility': 1,
} as const satisfies Record<string, number>;

export type StatId = keyof typeof BASE_STATS;
