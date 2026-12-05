import { describe, expect, it } from 'vitest';
import { CLOCK_START_HOUR, clockHour } from './clock';

describe('room clock', () => {
  it('starts at 20:00 and moves an hour per finished globe', () => {
    expect(clockHour(0)).toBe(CLOCK_START_HOUR);
    expect(clockHour(1)).toBe(21);
    expect(clockHour(4)).toBe(24);
  });
});
