import type { ExpoConfig } from 'expo/config';
// Uygulama adı/kimliği tek kaynaktan: packages/shared/brand.json
import brand from '../../packages/shared/brand.json';

const BG = '#0A0B14';

/**
 * Sürüm. Google Play'e her yüklemede VERSION_CODE en az 1 artmalı (aynı sayı reddedilir);
 * VERSION oyuncuya görünen sürüm adıdır. APK ve AAB ikisi de buradan okur.
 */
const VERSION = '0.3.0';
const VERSION_CODE = 3;

const config: ExpoConfig = {
  name: brand.name,
  slug: brand.slug,
  scheme: brand.scheme,
  version: VERSION,
  // Oyun yatay oynanır (kullanıcı kararı, 2026-11-29).
  orientation: 'landscape',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: BG,
  ios: {
    bundleIdentifier: brand.iosBundleId,
    supportsTablet: false,
  },
  android: {
    package: brand.androidPackage,
    versionCode: VERSION_CODE,
    adaptiveIcon: {
      backgroundColor: BG,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Kütüphanelerin eklediği gereksiz izinleri engelle: Play "Data Safety" beyanı ve
    // kullanıcı güveni için izin listesi kısa kalmalı. Kamera ve mikrofon kullanılmaz.
    blockedPermissions: [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ],
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      { backgroundColor: BG, image: './assets/splash-icon.png', imageWidth: 160 },
    ],
    'expo-secure-store',
    'expo-localization',
    // Ses efektleri. Arka planda çalma ve kayıt kapalı: ek izin/hizmet eklenmesin
    // (FOREGROUND_SERVICE_MEDIA_PLAYBACK, Play Console'da ayrıca beyan ister).
    [
      'expo-audio',
      { enableBackgroundPlayback: false, recordAudioAndroid: false, microphonePermission: false },
    ],
    './plugins/with-windows-cmake',
  ],
};

export default config;
