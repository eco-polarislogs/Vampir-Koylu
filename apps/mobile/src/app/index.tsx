import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { BRAND } from '@gece-yarisi/shared';
import { Atmosphere } from '../components/Atmosphere';
import { ConnectionPill } from '../components/ConnectionPill';
import { Button } from '../components/ui/Button';
import { useConnection } from '../store/connection';
import { useRoom } from '../store/room';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, space, type } from '../theme/tokens';

const theme = themeForPhase('NIGHT');

/** Ana menü. Odadaysak (ör. uygulama arka plana atıldı) önce "Odaya Dön" gösterilir. */
export default function MainMenu() {
  const { t } = useTranslation();
  const online = useConnection((s) => s.status === 'online');
  const roomCode = useRoom((s) => s.view?.code ?? null);

  return (
    <View style={styles.root}>
      <Atmosphere theme={theme} />
      <SafeAreaView style={styles.safe}>
        <View style={styles.hero}>
          <Animated.Text
            entering={FadeInDown.delay(400).duration(900)}
            style={[styles.title, { textShadowColor: theme.glow }]}
            accessibilityRole="header"
          >
            {BRAND.name}
          </Animated.Text>
          <Animated.Text entering={FadeIn.delay(1100).duration(900)} style={styles.tagline}>
            {t('menu.tagline')}
          </Animated.Text>
        </View>

        <Animated.View entering={FadeInDown.delay(1400).duration(700)} style={styles.actions}>
          <View style={styles.pill}>
            <ConnectionPill />
          </View>
          {roomCode && (
            <Button
              label={t('menu.resume', { code: roomCode })}
              accent={colors.day.accent}
              onPress={() => router.push({ pathname: '/room/[code]', params: { code: roomCode } })}
            />
          )}
          <Button
            label={t('menu.createRoom')}
            variant={roomCode ? 'secondary' : 'primary'}
            disabled={!online}
            onPress={() => router.push('/create')}
          />
          <Button
            label={t('menu.joinRoom')}
            variant="secondary"
            disabled={!online}
            onPress={() => router.push('/join')}
          />
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => router.push('/how-to')}
              style={styles.linkHit}
            >
              <Text style={styles.link}>{t('menu.howToPlay')}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base },
  // Yatay düzen: solda başlık, sağda eylem sütunu.
  safe: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxxl,
    paddingHorizontal: space.xxxl,
    paddingVertical: space.lg,
  },
  hero: { flex: 1, justifyContent: 'center', paddingTop: space.xxxl + space.xl },
  title: {
    fontFamily: fonts.display,
    fontSize: type.xxl,
    color: colors.text.primary,
    letterSpacing: 4,
    textShadowRadius: 24,
    textShadowOffset: { width: 0, height: 0 },
  },
  tagline: {
    marginTop: space.md,
    fontFamily: fonts.body,
    fontSize: type.md,
    color: colors.text.secondary,
  },
  actions: { width: 300, gap: space.md },
  pill: { alignSelf: 'flex-end', marginBottom: space.sm },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  linkHit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  link: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.text.secondary },
});
