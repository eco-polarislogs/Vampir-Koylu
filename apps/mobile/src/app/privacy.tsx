import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BRAND } from '@gece-yarisi/shared';
import { Atmosphere } from '../components/Atmosphere';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { resetIdentity } from '../net/socket';
import { useRoom } from '../store/room';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, radius, space, type } from '../theme/tokens';

interface Point {
  h: string;
  b: string;
}

/**
 * Gizlilik özeti + "Verilerimi sil" (Play: uygulama içi veri silme yolu).
 * Hesap olmadığı için silinecek veri cihazdaki takma ad, avatar ve oturum anahtarından ibaret.
 */
export default function PrivacyScreen() {
  const { t } = useTranslation();
  const points = t('privacy.points', { returnObjects: true }) as Point[];
  const inRoom = useRoom((s) => s.view !== null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const columns = [points.slice(0, 2), points.slice(2)];

  const confirmDelete = () =>
    Alert.alert(t('privacy.confirmTitle'), t('privacy.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('privacy.confirmOk'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await resetIdentity();
            setDone(true);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} showMoon={false} />
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'top']}>
        <View style={styles.header}>
          <IconButton icon="back" label={t('common.back')} onPress={() => router.back()} />
          <Text style={styles.title} accessibilityRole="header">
            {t('privacy.title')}
          </Text>
        </View>
        <View style={styles.body}>
          <ScrollView
            style={styles.points}
            contentContainerStyle={styles.columns}
            showsVerticalScrollIndicator={false}
          >
            {columns.map((col, ci) => (
              <View key={ci} style={styles.column}>
                {col.map((p) => (
                  <View key={p.h} style={styles.card}>
                    <Text style={styles.h}>{p.h}</Text>
                    <Text style={styles.b}>{p.b}</Text>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>

          <View style={styles.side}>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              style={styles.linkHit}
              onPress={() => void Linking.openURL(`${BRAND.serverUrl}/gizlilik`)}
            >
              <Text style={styles.link}>{t('privacy.policy')} ↗</Text>
            </Pressable>
            <Text style={styles.hint}>
              {done
                ? t('privacy.done')
                : inRoom
                  ? t('privacy.deleteInRoom')
                  : t('privacy.deleteHint')}
            </Text>
            <Button
              label={t('privacy.deleteButton')}
              variant="secondary"
              accent={colors.danger}
              disabled={inRoom || busy || done}
              onPress={confirmDelete}
            />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base },
  safe: { flex: 1, paddingHorizontal: space.xxl, paddingTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  title: { fontFamily: fonts.displaySemi, fontSize: type.lg + 2, color: colors.text.primary },
  body: { flex: 1, flexDirection: 'row', gap: space.xl },
  points: { flex: 1 },
  columns: { flexDirection: 'row', gap: space.md, paddingBottom: space.xxl },
  column: { flex: 1, gap: space.md },
  card: {
    padding: space.lg,
    gap: space.xs,
    borderRadius: radius.lg - 4,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.8)',
  },
  h: { fontFamily: fonts.displaySemi, fontSize: type.md + 1, color: colors.text.primary },
  b: { fontFamily: fonts.body, fontSize: type.sm, lineHeight: 20, color: colors.text.secondary },
  side: { width: 240, gap: space.md, paddingTop: space.xs },
  linkHit: { minHeight: 44, justifyContent: 'center' },
  link: { fontFamily: fonts.bodySemi, fontSize: type.sm, color: colors.night.glow },
  hint: {
    fontFamily: fonts.body,
    fontSize: type.xs + 1,
    lineHeight: 18,
    color: colors.text.secondary,
  },
});
