/**
 * Soket başına jeton kovası (token bucket): kısa patlamalara izin verir, sürekli seli keser.
 * Oda kodu tahmin etme denemelerini ve hatalı/kötü niyetli istemcilerin sunucuyu boğmasını önler.
 */
export interface RateLimitOptions {
  /** Kovanın kapasitesi: art arda en fazla bu kadar olay */
  burst: number;
  /** Saniyede geri dolan jeton sayısı */
  perSec: number;
}

export function createRateLimiter(opts: RateLimitOptions, now: () => number = Date.now) {
  let tokens = opts.burst;
  let last = now();
  return function take(): boolean {
    const t = now();
    tokens = Math.min(opts.burst, tokens + ((t - last) / 1000) * opts.perSec);
    last = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
