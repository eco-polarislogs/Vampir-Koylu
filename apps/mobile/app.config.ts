import type { ExpoConfig } from 'expo/config';
// Uygulama adı/kimliği tek kaynaktan: packages/shared/brand.json
import brand from '../../packages/shared/brand.json';

const BG = '#0A0B14';

/**
 * Sürüm. Google Play'e her yüklemede VERSION_CODE en az 1 artmalı (aynı sayı reddedilir);
 * VERSION oyuncuya görünen sürüm adıdır. APK ve AAB ikisi de buradan okur.
 */
const VERSION = '0.2.0';
const VERSION_CODE = 2;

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
    infoPlist: {
      NSMicrophoneUsageDescription:
        'Online odalarda arkadaşlarınla sesli konuşabilmen için mikrofon gerekir.',
    },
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
    // Online sesli oda: mikrofon (yalnızca canlı aktarılır, kaydedilmez) + arka planda
    // kesilmesin diye ön plan hizmeti bildirimi (modules/voice-service).
    permissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.POST_NOTIFICATIONS',
    ],
    // Kütüphanelerin eklediği gereksiz izinleri engelle: Play "Data Safety" beyanı ve
    // kullanıcı güveni için izin listesi kısa kalmalı. Kamera yok — yalnızca ses.
    blockedPermissions: [
      'android.permission.CAMERA',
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
      {
        enableBackgroundPlayback: false,
        recordAudioAndroid: false,
        microphonePermission:
          'Online odalarda arkadaşlarınla sesli konuşabilmen için mikrofon gerekir.',
      },
    ],
    // Online sesli oda (LiveKit) — development build gerektirir, Expo Go'da ses yok.
    ['@livekit/react-native-expo-plugin', { android: { audioType: 'communication' } }],
    [
      '@config-plugins/react-native-webrtc',
      {
        microphonePermission:
          'Online odalarda arkadaşlarınla sesli konuşabilmen için mikrofon gerekir.',
      },
    ],
    './plugins/with-windows-cmake',
  ],
};

export default config;
