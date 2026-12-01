import { createHash, randomUUID } from 'node:crypto';

/**
 * Oturum anahtarı (gizli, yalnızca cihazda) → herkese açık oyuncu kimliği.
 * Tek yönlü özet: görünümlerdeki id'lerden anahtar geri üretilemez, sunucu yeniden
 * başlasa bile aynı cihaz aynı id'yi alır.
 */
export function playerIdFromToken(token: string): string {
  return createHash('sha256').update(`gy-player:${token}`).digest('base64url').slice(0, 16);
}

export const newSessionToken = () => randomUUID();
