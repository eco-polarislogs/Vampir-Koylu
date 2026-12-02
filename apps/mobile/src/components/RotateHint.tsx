import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, fonts } from '../theme/tokens';

/**
 * Oyun yatay tasarlandı. Uygulamada yön kilitli; tarayıcıda kilitlenemez, bu yüzden telefon
 * dik tutulunca "yan çevir" perdesi çıkar (masaüstü pencereler zaten yatay).
 */
export function RotateHint() {
  const { width, height } = useWindowDimensions();
  const show = Platform.OS === 'web' && height > width && width < 760;
  if (!show) return null;
  return <Overlay />;
}

function Overlay() {
  const { t } = useTranslation();
  const [turn] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(turn, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.delay(900),
        Animated.timing(turn, { toValue: 0, duration: 0, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);

  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-90deg'] });

  return (
    <View style={styles.root} accessibilityRole="alert">
      <Animated.View style={[styles.phone, { transform: [{ rotate }] }]}>
        <View style={styles.notch} />
      </Animated.View>
      <Text style={styles.title}>{t('rotate.title')}</Text>
      <Text style={styles.body}>{t('rotate.body')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    // Web'de sayfaya sabit: alttaki içerik taşsa bile perde tüm ekranı kaplar.
    position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute',
    zIndex: 1000,
    backgroundColor: colors.bg.base,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 16,
  },
  phone: {
    width: 56,
    height: 96,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: colors.night.glow,
    alignItems: 'center',
    marginBottom: 16,
  },
  notch: {
    marginTop: 6,
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.night.glow,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.text.primary,
    textAlign: 'center',
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text.secondary,
    textAlign: 'center',
    maxWidth: 280,
  },
});
