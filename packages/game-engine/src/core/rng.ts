/**
 * Tohumlu (seeded) rastgele sayı üreteci — mulberry32.
 * Motor saf kalsın diye Math.random kullanılmaz: aynı tohum → aynı rol dağıtımı,
 * böylece testler ve hata kayıtları birebir tekrarlanabilir.
 */
export interface Rng {
  /** [0, 1) aralığında sayı */
  next(): number;
  /** [0, max) aralığında tam sayı */
  int(max: number): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (max) => Math.floor(next() * max) };
}

/** Fisher–Yates; girdiyi değiştirmez. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  if (items.length === 0) throw new Error('pick: boş liste');
  return items[rng.int(items.length)]!;
}
