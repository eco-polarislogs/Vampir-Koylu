import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Küçük anahtar-değer saklama (SecureStore). Web önizlemesinde ve saklama başarısız olursa
 * oturum boyunca bellekte tutulur — uygulama hiçbir zaman saklama yüzünden çökmez.
 */
const memory = new Map<string, string>();

export async function loadItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return memory.get(key) ?? null;
  try {
    return (await SecureStore.getItemAsync(key)) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export async function saveItem(key: string, value: string): Promise<void> {
  memory.set(key, value);
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Saklanamazsa oturum boyunca bellekte kalır.
  }
}

export async function removeItem(key: string): Promise<void> {
  memory.delete(key);
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Silinemezse bir sonraki yazma üzerine yazar.
  }
}
