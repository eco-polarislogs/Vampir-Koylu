import Constants from 'expo-constants';

const PORT = 3001;

/**
 * Sunucu adresi önceliği:
 * 1) EXPO_PUBLIC_SERVER_URL (.env) — prod / özel ağ
 * 2) Geliştirmede Metro'nun çalıştığı bilgisayarın IP'si — fiziksel telefon aynı Wi-Fi'da çalışır
 * 3) localhost
 */
export function resolveServerUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_SERVER_URL;
  if (fromEnv) return fromEnv;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:${PORT}`;
}
