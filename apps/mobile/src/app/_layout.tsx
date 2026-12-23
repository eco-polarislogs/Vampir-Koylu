import '../i18n';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts, Cinzel_600SemiBold, Cinzel_700Bold } from '@expo-google-fonts/cinzel';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { installWebAlert } from '../platform/web-alert';
import { installWebFullscreen } from '../platform/web-fullscreen';
import { RotateHint } from '../components/RotateHint';
import { UpdateGate } from '../components/UpdateGate';
import { getSocket } from '../net/socket';
import { loadSoundPref } from '../sound/engine';
import { loadBlocked } from '../chat/store';
import { loadProfile } from '../store/profile';
import { loadRules } from '../store/rules';
import { colors } from '../theme/tokens';

installWebAlert();
installWebFullscreen();
void SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync(colors.bg.base);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Cinzel_600SemiBold,
    Cinzel_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  useEffect(() => {
    getSocket();
    void loadProfile();
    void loadRules();
    void loadBlocked();
    void loadSoundPref();
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg.base }}>
      {/* Yatay oyun ekranı: durum çubuğu gizli, dikey alan oyuna kalsın. */}
      <StatusBar style="light" hidden />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: colors.bg.base },
        }}
      />
      <UpdateGate />
      <RotateHint />
    </GestureHandlerRootView>
  );
}
