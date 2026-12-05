import { describe, expect, it, vi } from 'vitest';
import { canRequestVibration, MenuVibration, vibrationSupport } from './menuVibration';

const active = () => true;
const chromeAndroid = {
  maxTouchPoints: 5,
  userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/145.0 Mobile Safari/537.36',
};

describe('vibration support', () => {
  it('only treats a touch browser with the API as eligible', () => {
    expect(vibrationSupport(chromeAndroid)).toBe('unsupported');
    expect(vibrationSupport({ ...chromeAndroid, vibrate: () => true })).toBe('available');
    expect(vibrationSupport({ ...chromeAndroid, maxTouchPoints: 0, vibrate: () => true })).toBe(
      'no-touch',
    );
  });

  it('recognises Android Firefox even when its API accepts the command', () => {
    const userAgent = 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0';
    expect(vibrationSupport({ maxTouchPoints: 5, userAgent, vibrate: () => true })).toBe(
      'firefox-android',
    );
  });
});

describe('menu vibration', () => {
  it('requires a visible page and checks for activation where supported', () => {
    const visible = { hidden: false };
    const activeDevice = { userActivation: { hasBeenActive: true } };
    expect(canRequestVibration(visible, activeDevice)).toBe(true);
    expect(canRequestVibration(visible, { userActivation: { hasBeenActive: false } })).toBe(false);
    expect(canRequestVibration({ hidden: true }, activeDevice)).toBe(false);
    expect(canRequestVibration(visible, {})).toBe(true);
  });

  it('only pulses for impacts and uses a distinct pattern for the Grinch', () => {
    const vibrate = vi.fn(() => true);
    const feedback = new MenuVibration(vibrate, true, active);
    feedback.play('fire-on');
    feedback.play('curtains');
    feedback.play('knock');
    feedback.play('grinch');
    feedback.play('clock');
    feedback.play('globe');
    expect(vibrate.mock.calls).toEqual([[55], [[70, 75, 90]], [65], [85]]);
  });

  it('gives every game action its own pattern', () => {
    const vibrate = vi.fn(() => true);
    const feedback = new MenuVibration(vibrate, true, active);
    const cues = [
      'lamp',
      'bell',
      'bellWrong',
      'pickup',
      'deliver',
      'reject',
      'solved',
      'shard',
      'shake',
    ] as const;
    for (const cue of cues) feedback.play(cue);
    expect(vibrate.mock.calls).toEqual([
      [12],
      [[18, 40, 18]],
      [60],
      [[10, 30, 10]],
      [[15, 40, 25, 40, 40]],
      [[45, 30, 45]],
      [[20, 50, 20, 50, 60]],
      [45],
      [[120, 60, 120, 60, 180, 80, 90, 50, 60]],
    ]);
    const patterns = vibrate.mock.calls.map((c: unknown[]) => JSON.stringify(c[0]));
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  it('game actions stay silent when vibration is switched off', () => {
    const vibrate = vi.fn(() => true);
    const feedback = new MenuVibration(vibrate, false, active);
    feedback.play('lamp');
    feedback.play('deliver');
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('cancels a pulse when switched off and stays off until re-enabled', () => {
    const vibrate = vi.fn(() => true);
    const feedback = new MenuVibration(vibrate, true, active);
    feedback.play('grinch');
    feedback.setEnabled(false);
    feedback.play('clock');
    expect(feedback.isEnabled).toBe(false);
    expect(feedback.testPulse()).toBe('disabled');
    expect(vibrate.mock.calls).toEqual([[[70, 75, 90]], [0]]);
    feedback.setEnabled(true);
    feedback.play('clock');
    expect(vibrate).toHaveBeenLastCalledWith(65);
  });

  it('does not request a pulse while the page is inactive, but can still cancel', () => {
    const vibrate = vi.fn(() => true);
    let allowed = true;
    const feedback = new MenuVibration(vibrate, true, () => allowed);
    expect(feedback.testPulse()).toBe('requested');
    allowed = false;
    expect(feedback.testPulse()).toBe('inactive');
    feedback.play('clock');
    feedback.cancel();
    feedback.cancel();
    expect(vibrate.mock.calls).toEqual([[300], [0]]);
  });

  it('distinguishes browser outcomes, without claiming physical playback', () => {
    const absent = new MenuVibration(undefined, true, active);
    expect(absent.testPulse()).toBe('unsupported');
    const refused = new MenuVibration(() => false, true, active);
    expect(refused.testPulse()).toBe('refused');
    const restricted = new MenuVibration(
      () => {
        throw new Error('not allowed');
      },
      true,
      active,
    );
    expect(restricted.testPulse()).toBe('refused');
  });
});
