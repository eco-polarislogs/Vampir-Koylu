import { loadItem, removeItem, saveItem } from './storage';

// Anahtar adı değişti: eski sürümün sakladığı herkese açık id artık geçerli bir oturum değil.
const KEY = 'gy.sessionToken';

/**
 * Cihazda saklanan GİZLİ oturum anahtarı — yeniden bağlanmada koltuğu geri almak için.
 * Herkese görünen oyuncu id'si sunucuda bundan türetilir; anahtar asla başka oyunculara gitmez.
 */
export const loadSessionToken = () => loadItem(KEY);
export const saveSessionToken = (token: string) => saveItem(KEY, token);
export const clearSessionToken = () => removeItem(KEY);
