/**
 * Oyun durumu yalnızca düz veridir (sayı, metin, dizi, nesne) — JSON kopyası yeterli ve
 * Node, Hermes ve tarayıcıda aynı çalışır. Fonksiyon/Date/Map konmaz.
 */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
