import { describe, expect, it } from 'vitest';
import { Stats } from './stats';

const S = 'player.moveSpeed';

describe('Stats', () => {
  it('returns the base value without modifiers', () => {
    expect(new Stats().get(S)).toBe(4);
  });

  it('applies phases in order regardless of registration order', () => {
    const s = new Stats();
    s.addModifier({ id: 'f', stat: S, phase: 'final', op: 'mul', value: 0.5, source: 't' });
    s.addModifier({ id: 'c', stat: S, phase: 'cap', op: 'min', value: 5, source: 't' });
    s.addModifier({ id: 'm', stat: S, phase: 'mul', op: 'mul', value: 2, source: 't' });
    s.addModifier({ id: 'a', stat: S, phase: 'add', op: 'add', value: 1, source: 't' });
    // ((4 + 1) * 2) = 10 -> min 5 -> * 0.5 = 2.5
    expect(s.get(S)).toBe(2.5);
    expect(s.explain(S).steps.map((st) => st.id)).toEqual(['a', 'm', 'c', 'f']);
  });

  it('breaks ties within a phase by order, then id', () => {
    const s = new Stats();
    s.addModifier({ id: 'b', stat: S, phase: 'add', op: 'set', value: 1, source: 't' });
    s.addModifier({ id: 'a', stat: S, phase: 'add', op: 'set', value: 2, source: 't' });
    expect(s.get(S)).toBe(1);
    s.addModifier({ id: 'z', stat: S, phase: 'add', op: 'set', value: 3, order: -1, source: 't' });
    expect(s.get(S)).toBe(1);
  });

  it('removal restores the exact previous value', () => {
    const s = new Stats();
    const off = s.addModifier({
      id: 'x',
      stat: S,
      phase: 'mul',
      op: 'mul',
      value: 1.7,
      source: 't',
    });
    off();
    off();
    expect(s.get(S)).toBe(4);
    expect(s.modifierCount()).toBe(0);
  });

  it('a stale remover does not touch a newer modifier with the same id', () => {
    const s = new Stats();
    const mod = { id: 'x', stat: S, phase: 'mul', op: 'mul', value: 0.5, source: 't' } as const;
    const off1 = s.addModifier({ ...mod });
    off1();
    s.addModifier({ ...mod });
    off1();
    expect(s.get(S)).toBe(2);
    expect(s.modifierCount()).toBe(1);
    expect(() => s.addModifier({ ...mod })).toThrow();
  });

  it('rejects duplicate ids', () => {
    const s = new Stats();
    s.addModifier({ id: 'x', stat: S, phase: 'add', op: 'add', value: 1, source: 't' });
    expect(() =>
      s.addModifier({ id: 'x', stat: S, phase: 'add', op: 'add', value: 1, source: 't' }),
    ).toThrow();
  });

  it('evaluates function values per entity', () => {
    const s = new Stats();
    s.addModifier({
      id: 'e',
      stat: S,
      phase: 'final',
      op: 'mul',
      value: (ctx) => (ctx.entity === 1 ? 0.5 : 1),
      source: 't',
    });
    expect(s.get(S, 1)).toBe(2);
    expect(s.get(S, 2)).toBe(4);
  });
});
