import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BRAND } from '@gece-yarisi/shared';
import { acceptRules, useRules } from '../store/rules';
import { colors, fonts, radius, space, type } from '../theme/tokens';
import { Button } from './ui/Button';

/**
 * Takma ad ve yazışma başkalarına görünür; Google Play bunlardan önce kuralların onaylanmasını
 * ister. Oda kurma/katılma ekranının üstünü kaplar, onaylanınca bir daha çıkmaz.
 */
export function RulesGate() {
  const { t } = useTranslation();
  const accepted = useRules((s) => s.accepted);
  if (accepted) return null;
  const points = t('rules.points', { returnObjects: true }) as string[];
  return (
    <View style={styles.root} accessibilityViewIsModal>
      <View style={styles.card}>
        <Text style={styles.title} accessibilityRole="header">
          {t('rules.title')}
        </Text>
        <View style={styles.points}>
          {points.map((p) => (
            <Text key={p} style={styles.point}>
              {'•  '}
              {p}
            </Text>
          ))}
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            style={styles.link}
            onPress={() =>
              void Linking.openURL(`${Platform.OS === 'web' ? '' : BRAND.serverUrl}/kurallar`)
            }
          >
            <Text style={styles.linkText}>{t('rules.full')} ↗</Text>
          </Pressable>
          <View style={styles.accept}>
            <Button label={t('rules.accept')} onPress={acceptRules} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
    backgroundColor: 'rgba(5,6,12,0.86)',
  },
  card: {
    width: 540,
    maxWidth: '100%',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.bg.surface,
  },
  title: { fontFamily: fonts.display, fontSize: type.lg + 2, color: colors.text.primary },
  points: { gap: 6 },
  point: {
    fontFamily: fonts.body,
    fontSize: type.sm + 1,
    lineHeight: 22,
    color: colors.text.primary,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: fonts.bodySemi, fontSize: type.sm, color: colors.night.glow },
  accept: { width: 230 },
});
