import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Atmosphere } from '../components/Atmosphere';
import { IconButton } from '../components/ui/IconButton';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, radius, space, type } from '../theme/tokens';

interface Section {
  h: string;
  b: string;
}

/** Kurallar — ilk kez oynayanlar için kısa, iki sütunlu kartlar. */
export default function HowToPlayScreen() {
  const { t } = useTranslation();
  const sections = t('howTo.sections', { returnObjects: true }) as Section[];

  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} showMoon={false} />
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'top']}>
        <View style={styles.header}>
          <IconButton icon="back" label={t('common.back')} onPress={() => router.back()} />
          <Text style={styles.title} accessibilityRole="header">
            {t('howTo.title')}
          </Text>
        </View>
        <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
          {sections.map((s, i) => (
            <View key={s.h} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.num}>{i + 1}</Text>
                <Text style={styles.h}>{s.h}</Text>
              </View>
              <Text style={styles.b}>{s.b}</Text>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base },
  safe: { flex: 1, paddingHorizontal: space.xxl, paddingTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  title: { fontFamily: fonts.displaySemi, fontSize: type.lg + 2, color: colors.text.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingBottom: space.xxl },
  card: {
    width: '48.5%',
    padding: space.lg,
    gap: space.sm,
    borderRadius: radius.lg - 4,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.8)',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  num: {
    width: 26,
    height: 26,
    borderRadius: 13,
    textAlign: 'center',
    lineHeight: 26,
    fontFamily: fonts.bodySemi,
    fontSize: type.sm,
    color: colors.bg.base,
    backgroundColor: colors.night.glow,
    overflow: 'hidden',
  },
  h: { fontFamily: fonts.displaySemi, fontSize: type.md + 1, color: colors.text.primary },
  b: { fontFamily: fonts.body, fontSize: type.sm, lineHeight: 21, color: colors.text.secondary },
});
