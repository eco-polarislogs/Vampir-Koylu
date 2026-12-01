import { describe, expect, it } from 'vitest';
import { createRng, defaultVampireCount, pick, shuffle } from '../index';

describe('rng', () => {
  it('aynı tohum aynı diziyi üretir', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it('int sınırlar içinde kalır', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const n = rng.int(5);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(5);
    }
  });

  it('shuffle elemanları korur ve girdiyi değiştirmez', () => {
    const input = ['a', 'b', 'c', 'd', 'e'] as const;
    const out = shuffle(input, createRng(1));
    expect([...out].sort()).toEqual([...input]);
    expect(input).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('pick boş listede hata verir', () => {
    expect(() => pick([], createRng(1))).toThrow();
  });
});

describe('varsayılan vampir sayısı', () => {
  it.each([
    [4, 1],
    [6, 1],
    [7, 2],
    [10, 2],
    [11, 3],
    [16, 3],
  ])('%i oyuncu → %i vampir', (players, vampires) => {
    expect(defaultVampireCount(players)).toBe(vampires);
  });
});
