import type { ExpoConfig } from 'expo/config';
// Uygulama adı/kimliği tek kaynaktan: packages/shared/brand.json
import brand from '../../packages/shared/brand.json';

const BG = '#0A0B14';

const config: ExpoConfig = {
  name: brand.name,
  slug: brand.slug,
  scheme: brand.scheme,
  version: '0.1.0',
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
    adaptiveIcon: {
      backgroundColor: BG,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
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
  ],
};

export default config;
