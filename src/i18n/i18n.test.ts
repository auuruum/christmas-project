import { describe, expect, it } from 'vitest';
import { format, t } from '.';

describe('i18n', () => {
  it('returns the Lithuanian string', () => {
    expect(t('menu.play')).toBe('Žaisti');
  });

  it('fills placeholders and leaves unknown ones', () => {
    expect(format('{n} dovanos, {x}', { n: 3 })).toBe('3 dovanos, {x}');
  });

  it('ignores names that only exist on the prototype', () => {
    expect(format('{constructor} {toString}', { n: 1 })).toBe('{constructor} {toString}');
  });
});
