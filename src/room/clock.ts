/** Kūčių night on the room clock: 20:00 at the start, an hour closer to midnight per globe. */
export const CLOCK_START_HOUR = 20;

export function clockHour(globesDone: number): number {
  return CLOCK_START_HOUR + globesDone;
}
