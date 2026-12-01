import { Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn } from 'react-native-reanimated';
import { BRAND } from '@gece-yarisi/shared';
import { useConnection } from '../store/connection';
import { colors, fonts, radius, space, type } from '../theme/tokens';
import { Button } from './ui/Button';

const STORE_APP = `market://details?id=${BRAND.androidPackage}`;
const STORE_WEB = `https://play.google.com/store/apps/details?id=${BRAND.androidPackage}`;

async function openStore() {
  try {
    await Linking.openURL(STORE_APP);
  } catch {
    // Play Store uygulaması yoksa (ör. emülatör) tarayıcıda aç.
    await Linking.openURL(STORE_WEB).catch(() => undefined);
  }
}

/**
 * Sunucu PROTOCOL_MISMATCH döndürünce tüm ekranların üstüne çıkan zorunlu güncelleme perdesi.
 * Eski sürüm yeni sunucuyla oynayamaz; geri tuşu da perdeyi kapatmaz.
 */
export function UpdateGate() {
  const { t } = useTranslation();
  const outdated = useConnection((s) => s.status === 'outdated');
  if (!outdated) return null;
  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.scrim} accessibilityViewIsModal>
      <View style={styles.card}>
        <Text style={styles.title} accessibilityRole="header">
          {t('update.title')}
        </Text>
        <Text style={styles.body}>{t('update.body')}</Text>
        <Button label={t('update.button')} accent={colors.day.accent} onPress={openStore} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(6,7,16,0.92)',
  },
  card: {
    width: 380,
    padding: space.xl,
    gap: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.95)',
  },
  title: { fontFamily: fonts.displaySemi, fontSize: type.lg + 2, color: colors.text.primary },
  body: { fontFamily: fonts.body, fontSize: type.sm, lineHeight: 21, color: colors.text.secondary },
});
