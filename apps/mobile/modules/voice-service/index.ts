import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

interface VoiceServiceNative {
  start(title: string, text: string): void;
  stop(): void;
}

// Expo Go'da ve iOS'ta yerel modül yok: çağrılar sessizce boşa düşer.
const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<VoiceServiceNative>('VoiceService')
    : null;

/** Sesli oda bildirimini göster (Android ön plan hizmeti): arka planda ses kesilmesin. */
export function startVoiceService(title: string, text: string) {
  try {
    native?.start(title, text);
  } catch {
    // İzin yoksa ya da sistem reddederse ses yine ön planda çalışır.
  }
}

export function stopVoiceService() {
  try {
    native?.stop();
  } catch {
    /* yok say */
  }
}
