import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, space, type } from '../theme/tokens';
import { Atmosphere } from './Atmosphere';
import { RulesGate } from './RulesGate';
import { ConnectionPill } from './ConnectionPill';
import { IconButton } from './ui/IconButton';

/**
 * Kur/Katıl ekranlarının ortak iskeleti. Gönder düğmesi (`action`) başlık satırındadır:
 * yatay ekranda klavye alt yarıyı kapatsa da görünür kalır.
 */
export function FormScreen({
  title,
  action,
  error,
  children,
}: {
  title: string;
  action: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} showMoon={false} />
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'top']}>
        <View style={styles.header}>
          <IconButton icon="back" label={t('common.back')} onPress={() => router.back()} />
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <ConnectionPill />
          <View style={styles.action}>{action}</View>
        </View>
        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="assertive">
            {error}
          </Text>
        ) : null}
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
      <RulesGate />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base },
  safe: { flex: 1, paddingHorizontal: space.xxl, paddingTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: {
    flex: 1,
    fontFamily: fonts.displaySemi,
    fontSize: type.lg + 2,
    color: colors.text.primary,
  },
  action: { width: 220 },
  error: {
    marginTop: space.sm,
    fontFamily: fonts.bodyMedium,
    fontSize: type.sm,
    color: colors.danger,
    textAlign: 'right',
  },
  body: {
    flexDirection: 'row',
    gap: space.xxl,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
  },
});
