import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { BRAND } from '@gece-yarisi/shared';
import { Atmosphere } from '../components/Atmosphere';
import { Avatar } from '../components/Avatar';
import { AVATARS } from '../theme/avatars';
import { ConnectionPill } from '../components/ConnectionPill';
import { Button } from '../components/ui/Button';
import { useNearbyRooms } from '../net/nearby';
import { useConnection } from '../store/connection';
import { useRoom } from '../store/room';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, space, type } from '../theme/tokens';

const theme = themeForPhase('NIGHT');
const LINEUP = [
  AVATARS[6]!.key,
  AVATARS[0]!.key,
  AVATARS[4]!.key,
  AVATARS[8]!.key,
  AVATARS[7]!.key,
];

/** Ana menü. Odadaysak (ör. uygulama arka plana atıldı) önce "Odaya Dön" gösterilir. */
export default function MainMenu() {
  const { t } = useTranslation();
  const online = useConnection((s) => s.status === 'online');
  const roomCode = useRoom((s) => s.view?.code ?? null);
  // Aynı Wi-Fi'da açık oda varsa "Odaya Katıl" üzerinde rozet: kod sormadan katılınabilir.
  const nearby = useNearbyRooms(!roomCode);
  // Sergi ekranı yalnızca bilgisayar/televizyon tarayıcısında anlamlı.
  const big = useWindowDimensions().width >= 1000 && Platform.OS === 'web';

  return (
    <View style={styles.root}>
      <Atmosphere theme={theme} moonLeft={0.22} />
      <SafeAreaView style={styles.safe}>
        <View style={styles.hero}>
          <Animated.Text
            entering={FadeInDown.delay(400).duration(900)}
            style={[styles.title, { textShadowColor: theme.glow }]}
            accessibilityRole="header"
          >
            {/* Her ekranda iki satır: geniş ekranda tek satır ayın üstüne biniyordu. */}
            {BRAND.name.replace(' ', '\n')}
          </Animated.Text>
          <Animated.View entering={FadeIn.delay(900).duration(900)} style={styles.ornament}>
            <View style={styles.ornLine} />
            <View style={styles.ornDiamond} />
            <View style={styles.ornLine} />
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(1100).duration(900)} style={styles.tagline}>
            {t('menu.tagline')}
          </Animated.Text>
          {/* Karakter dizilimi: oyunun "kadrosu" — üst üste binen madalyonlar */}
          <Animated.View entering={FadeInDown.delay(1300).duration(800)} style={styles.lineup}>
            {LINEUP.map((key, i) => (
              <View
                key={key}
                style={[styles.lineupItem, { zIndex: i === 2 ? 3 : i === 1 || i === 3 ? 2 : 1 }]}
              >
                <Avatar
                  avatar={key}
                  nickname={key}
                  size={i === 2 ? 64 : i === 1 || i === 3 ? 54 : 46}
                />
              </View>
            ))}
          </Animated.View>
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
            variant={roomCode || nearby.length > 0 ? 'secondary' : 'primary'}
            disabled={!online}
            onPress={() => router.push('/create')}
          />
          <Button
            label={t('menu.joinRoom')}
            variant={nearby.length > 0 && !roomCode ? 'primary' : 'secondary'}
            accent={colors.spy.accent}
            badge={nearby.length > 0 ? t('menu.nearbyBadge', { count: nearby.length }) : undefined}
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
            <Text style={styles.sep}>·</Text>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => router.push('/privacy')}
              style={styles.linkHit}
            >
              <Text style={styles.link}>{t('menu.privacy')}</Text>
            </Pressable>
            {big && (
              <>
                <Text style={styles.sep}>·</Text>
                <Pressable
                  accessibilityRole="link"
                  hitSlop={8}
                  onPress={() => router.push('/sergi')}
                  style={styles.linkHit}
                >
                  <Text style={styles.link}>{t('menu.show')}</Text>
                </Pressable>
              </>
            )}
            {Platform.OS === 'web' && (
              <>
                <Text style={styles.sep}>·</Text>
                {/* Ana ekrana ekleme / APK sayfası (sunucudaki /indir). */}
                <Pressable
                  accessibilityRole="link"
                  hitSlop={8}
                  onPress={() => window.location.assign('/indir')}
                  style={styles.linkHit}
                >
                  <Text style={styles.link}>{t('menu.androidApp')}</Text>
                </Pressable>
              </>
            )}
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
  hero: { flex: 1, justifyContent: 'center', paddingTop: space.xl },
  title: {
    fontFamily: fonts.display,
    fontSize: type.xxl + 12,
    lineHeight: type.xxl + 20,
    color: colors.text.primary,
    letterSpacing: 5,
    textShadowRadius: 28,
    textShadowOffset: { width: 0, height: 0 },
  },
  ornament: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
    width: 260,
  },
  ornLine: { flex: 1, height: 1, backgroundColor: 'rgba(185,166,255,0.45)' },
  ornDiamond: {
    width: 8,
    height: 8,
    transform: [{ rotate: '45deg' }],
    backgroundColor: colors.night.glow,
  },
  lineup: { flexDirection: 'row', alignItems: 'flex-end', marginTop: space.xl },
  lineupItem: { marginRight: -12 },
  tagline: {
    marginTop: space.md,
    fontFamily: fonts.body,
    fontSize: type.md,
    color: colors.text.secondary,
  },
  actions: { width: 340, gap: space.md },
  pill: { alignSelf: 'flex-end', marginBottom: space.sm },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs },
  sep: { fontFamily: fonts.body, fontSize: type.sm, color: colors.text.secondary },
  linkHit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  link: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.text.secondary },
});
