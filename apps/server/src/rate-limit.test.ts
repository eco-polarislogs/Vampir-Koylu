import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit';

describe('hız sınırı', () => {
  it('patlamaya izin verir, sonra keser, zamanla geri dolar', () => {
    let t = 0;
    const take = createRateLimiter({ burst: 3, perSec: 2 }, () => t);
    expect([take(), take(), take(), take()]).toEqual([true, true, true, false]);
    t += 500; // 0.5 sn → 1 jeton
    expect([take(), take()]).toEqual([true, false]);
    t += 10_000; // kova tavanı aşılmaz
    expect([take(), take(), take(), take()]).toEqual([true, true, true, false]);
  });
});
