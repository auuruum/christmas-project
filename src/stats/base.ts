export const BASE_STATS = {
  'player.moveSpeed': 4,
  /** On slippery ice: how fast the elf gains or changes speed (m/s²); on snow it is instant. */
  'ice.accel': 5,
  /** On slippery ice without input: how fast the slide dies out (m/s²); 4 m/s glides 2.5 m. */
  'ice.friction': 3.2,
  /** Push (m/s) the elf gets when a shake knocks him over; carries him about 0.11 × this far. */
  'shake.tumbleSpeed': 11,
  /** Fragile ice: seconds of standing on one tile before it cracks (walking across is safe). */
  'fragile.crackTime': 0.8,
  /** Fragile ice: seconds from the crack until it breaks (a hole: the elf falls if still on it). */
  'fragile.breakTime': 1.2,
  /** Fragile ice: seconds a broken tile stays open before it freezes over again. */
  'fragile.regrowTime': 6,
  /** How clearly the player sees the globe: 1 = clear, lower = darker screen (floor in render). */
  'view.visibility': 1,
} as const satisfies Record<string, number>;

export type StatId = keyof typeof BASE_STATS;
