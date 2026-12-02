import { describe, expect, it } from 'vitest';
import { createRng, hash32 } from './rng';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('forks are independent of how much the parent consumed', () => {
    const a = createRng(7);
    const b = createRng(7);
    for (let i = 0; i < 10; i++) b.next();
    expect(a.fork('worldgen').next()).toBe(b.fork('worldgen').next());
    expect(a.fork('worldgen').next()).not.toBe(a.fork('shake').next());
  });

  it('int stays in range and hits both ends', () => {
    const r = createRng(1);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(r.int(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it('hash32 separates parts', () => {
    expect(hash32(1, 23)).not.toBe(hash32(12, 3));
    expect(hash32('a', 1)).not.toBe(hash32('a1'));
  });
});
