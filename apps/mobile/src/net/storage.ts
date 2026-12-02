import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Küçük anahtar-değer saklama (SecureStore). Web'de localStorage; saklama başarısız olursa
 * oturum boyunca bellekte tutulur — uygulama hiçbir zaman saklama yüzünden çökmez.
 */
const memory = new Map<string, string>();

/** Tarayıcıda localStorage (gizli sekmede/engelliyse null → bellek). */
function webStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export async function loadItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return webStore()?.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  }
  try {
    return (await SecureStore.getItemAsync(key)) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export async function saveItem(key: string, value: string): Promise<void> {
  memory.set(key, value);
  if (Platform.OS === 'web') {
    try {
      webStore()?.setItem(key, value);
    } catch {
      // Saklanamazsa oturum boyunca bellekte kalır.
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Saklanamazsa oturum boyunca bellekte kalır.
  }
}

export async function removeItem(key: string): Promise<void> {
  memory.delete(key);
  if (Platform.OS === 'web') {
    try {
      webStore()?.removeItem(key);
    } catch {
      // Silinemezse bir sonraki yazma üzerine yazar.
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Silinemezse bir sonraki yazma üzerine yazar.
  }
}
