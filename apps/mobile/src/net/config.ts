import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { BRAND } from '@gece-yarisi/shared';

const PORT = 3001;

/**
 * Sunucu adresi önceliği:
 * 1) EXPO_PUBLIC_SERVER_URL (.env / eas.json profili) — prod / özel ağ
 * 2) Web sürümü (__DEV__ yok): sayfayı sunan sunucu — oyun ve API aynı adreste
 * 3) Mağaza derlemesi (__DEV__ yok): brand.json'daki üretim sunucusu
 * 4) Geliştirmede Metro'nun çalıştığı bilgisayarın IP'si — fiziksel telefon aynı Wi-Fi'da çalışır
 */
export function resolveServerUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_SERVER_URL;
  if (fromEnv) return fromEnv;
  if (!__DEV__ && Platform.OS === 'web' && typeof location !== 'undefined') return location.origin;
  if (!__DEV__) return BRAND.serverUrl;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:${PORT}`;
}
