import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { RoleId } from '@gece-yarisi/shared';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { Bats, Confetti } from './cinema';
import { BloodFlash } from './effects';
import { RoleGlyph, roleTone } from './RoleCard';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** claw: gece vampir saldırısı · shot: avcının oku · exile: köyün kapısı kapanır */
export type FallKind = 'claw' | 'shot' | 'exile';

/** Darbenin anı (ms, sahne başından). Ses dosyalarıyla (death / shot / banish) eşlidir. */
const HIT: Record<FallKind, number> = { claw: 1040, shot: 230, exile: 1560 };

const STAGE = 132;

/**
 * Bir oyuncunun düştüğü an: önce olay, sonra yavaşça dönen kartla rolü. Rol açıklanmıyorsa
 * (oda ayarı) kart hiç çıkmaz ve bunu söyler.
 */
export function FallScene({
  kind,
  player,
  caption,
  title,
  roleId,
  delay = 0,
  extra,
}: {
  kind: FallKind;
  player: { avatar: string; nickname: string };
  caption: string;
  title: string;
  roleId?: RoleId;
  /** Faz geçiş sahnesi sürerken bekle (ms) */
  delay?: number;
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const scale = Math.max(1, Math.min(1.8, height / 420));
  const hit = delay + (reduced ? 0 : HIT[kind]);
  const reveal = hit + (reduced ? 0 : 900);
  const tone = roleTone(roleId);
  const verdict = !roleId
    ? t('game.fall.hidden')
    : t(
        `game.fall.${roleId === 'vampire' ? 'vampire' : roleId === 'jester' ? 'jester' : 'innocent'}`,
        {
          context: kind,
        },
      );

  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.delay(delay).duration(350)}
      exiting={FadeOut.duration(300)}
      style={styles.overlay}
    >
      <LinearGradient
        colors={
          kind === 'claw'
            ? ['rgba(10,4,16,0.98)', 'rgba(74,8,26,0.97)', 'rgba(8,3,10,0.98)']
            : kind === 'shot'
              ? ['rgba(5,16,12,0.95)', 'rgba(12,48,36,0.97)', 'rgba(4,10,8,0.96)']
              : ['rgba(20,3,9,0.98)', 'rgba(60,8,22,0.97)', 'rgba(12,3,8,0.96)']
        }
        style={StyleSheet.absoluteFill}
      />
      {kind === 'claw' && <Bats count={14} delay={delay} spread={550} color="#1B0710" seed={9} />}
      <BloodFlash delay={hit} />
      {roleId === 'jester' && kind === 'exile' && <Confetti delay={reveal + 200} />}

      {/* Bilgisayar/tablet ekranında sahne küçük kalmasın. */}
      <View style={[styles.content, { transform: [{ scale }] }]}>
        <Text style={styles.caption}>{caption}</Text>
        <View style={styles.row}>
          <Shake at={hit}>
            <View style={styles.stage}>
              <Victim kind={kind} player={player} delay={delay} hit={hit} />
              {kind === 'claw' && <Claws at={hit} />}
              {kind === 'shot' && <Arrow at={hit} />}
              {kind === 'exile' && <Gate from={delay + 450} at={hit} />}
            </View>
          </Shake>
          {roleId && <FlipCard roleId={roleId} at={reveal} />}
        </View>
        <Animated.Text
          entering={FadeInDown.delay(hit + 120).duration(500)}
          style={styles.title}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {title}
        </Animated.Text>
        <Animated.Text
          entering={FadeIn.delay(reveal + 380).duration(450)}
          style={[styles.verdict, { color: roleId ? tone.fg : colors.text.secondary }]}
        >
          {verdict}
        </Animated.Text>
        {extra}
      </View>
    </Animated.View>
  );
}

function Shake({ at, children }: { at: number; children: ReactNode }) {
  const x = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const s = (v: number) => withTiming(v, { duration: 45 });
    x.value = withDelay(at, withSequence(s(-13), s(11), s(-8), s(6), s(-3), s(0)));
    return () => cancelAnimation(x);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Darbede rengi solan avatar; sürgünde ise kapıya doğru uzaklaşır. */
function Victim(props: {
  kind: FallKind;
  player: { avatar: string; nickname: string };
  delay: number;
  hit: number;
}) {
  const { kind, player, delay, hit } = props;
  const fall = useSharedValue(0);
  const walk = useSharedValue(0);
  useEffect(() => {
    fall.value = withDelay(hit, withTiming(1, { duration: 650, easing: Easing.out(Easing.quad) }));
    walk.value = withDelay(
      delay + 250,
      withTiming(1, { duration: Math.max(1, hit - delay - 250) }),
    );
    return () => {
      cancelAnimation(fall);
      cancelAnimation(walk);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const exile = kind === 'exile';
  const box = useAnimatedStyle(() => ({
    transform: exile
      ? [
          { translateY: interpolate(walk.value, [0, 1], [16, -4]) + Math.sin(walk.value * 18) * 3 },
          { scale: interpolate(walk.value, [0, 1], [1.12, 0.66]) },
        ]
      : [{ translateY: fall.value * 6 }, { rotate: `${fall.value * -11}deg` }],
  }));
  const alive = useAnimatedStyle(() => ({ opacity: exile ? 1 : 1 - fall.value }));
  return (
    <Animated.View style={box}>
      <Avatar avatar={player.avatar} nickname={player.nickname} size={96} dimmed />
      <Animated.View style={[StyleSheet.absoluteFill, alive]}>
        <Avatar avatar={player.avatar} nickname={player.nickname} size={96} />
      </Animated.View>
    </Animated.View>
  );
}

const CLAWS = ['M34 8C46 44 42 86 24 126', 'M70 2C82 42 80 90 62 132', 'M106 8c12 38 8 80-8 118'];

function Claws({ at }: { at: number }) {
  return (
    <Svg width={STAGE} height={STAGE} viewBox="0 0 132 132" style={styles.abs}>
      {CLAWS.map((d, i) => (
        <Claw key={d} d={d} at={at + (i - 1) * 90} />
      ))}
    </Svg>
  );
}

function Claw({ d, at }: { d: string; at: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(at, withTiming(1, { duration: 130 }));
    return () => cancelAnimation(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const props = useAnimatedProps(() => ({
    strokeDashoffset: 140 * (1 - p.value),
    opacity: p.value > 0 ? 1 : 0,
  }));
  return (
    <AnimatedPath
      d={d}
      animatedProps={props}
      strokeDasharray={[140, 140]}
      stroke="#FF2E4D"
      strokeWidth={9}
      strokeLinecap="round"
      fill="none"
    />
  );
}

function Arrow({ at }: { at: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(at - 210, withTiming(1, { duration: 210, easing: Easing.in(Easing.quad) }));
    return () => cancelAnimation(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: p.value > 0 ? 1 : 0,
    transform: [{ translateX: interpolate(p.value, [0, 1], [-520, -34]) }, { rotate: '-7deg' }],
  }));
  return (
    <Animated.View style={[styles.abs, style]}>
      <Svg width={120} height={26} viewBox="0 0 120 26">
        <Path d="M14 13h92" stroke="#D9C2A0" strokeWidth={4} strokeLinecap="round" />
        <Path d="M100 4l18 9-18 9 5-9z" fill="#E8EEF2" />
        <Path d="M4 3l16 10L4 23l5-10zM14 3l14 10-14 10 4-10z" fill="#FF5A5F" />
      </Svg>
    </Animated.View>
  );
}

/** İki kanatlı köy kapısı: `at` anında çarparak kapanır. */
function Gate({ from, at }: { from: number; at: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(
      from,
      withTiming(1, { duration: at - from, easing: Easing.in(Easing.poly(4)) }),
    );
    return () => cancelAnimation(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const half = STAGE / 2;
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -half * (1 - p.value) }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: half * (1 - p.value) }] }));
  return (
    <View style={styles.gate}>
      <Animated.View style={[styles.abs, { left: 0 }, left]}>
        <Door flip={false} />
      </Animated.View>
      <Animated.View style={[styles.abs, { left: half }, right]}>
        <Door flip />
      </Animated.View>
    </View>
  );
}

function Door({ flip }: { flip: boolean }) {
  return (
    <Svg
      width={STAGE / 2}
      height={STAGE}
      viewBox="0 0 66 132"
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      <Rect width={66} height={132} fill="#4A2B22" />
      <Path d="M16 0v132M33 0v132M50 0v132" stroke="#2E1811" strokeWidth={2.5} />
      <Path d="M0 24h66M0 108h66" stroke="#1B0E0A" strokeWidth={11} />
      <Circle cx={8} cy={24} r={2.6} fill="#8F7466" />
      <Circle cx={34} cy={24} r={2.6} fill="#8F7466" />
      <Circle cx={8} cy={108} r={2.6} fill="#8F7466" />
      <Circle cx={34} cy={108} r={2.6} fill="#8F7466" />
      <Circle cx={57} cy={67} r={6} stroke="#C9A66B" strokeWidth={3} fill="none" />
    </Svg>
  );
}

/** Kapalı gelen, `at` anında dönüp rolü gösteren kart. */
function FlipCard({ roleId, at }: { roleId: RoleId; at: number }) {
  const { t } = useTranslation();
  const tone = roleTone(roleId);
  const rot = useSharedValue(0);
  useEffect(() => {
    rot.value = withDelay(
      at,
      withTiming(180, { duration: 620, easing: Easing.inOut(Easing.cubic) }),
    );
    return () => cancelAnimation(rot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const card = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateY: `${rot.value}deg` },
      { scale: interpolate(rot.value, [0, 90, 180], [1, 1.14, 1]) },
    ],
  }));
  const back = useAnimatedStyle(() => ({ opacity: rot.value < 90 ? 1 : 0 }));
  const front = useAnimatedStyle(() => ({ opacity: rot.value >= 90 ? 1 : 0 }));
  return (
    <Animated.View entering={FadeInDown.delay(Math.max(0, at - 550)).duration(380)}>
      <Animated.View style={[styles.card, card]}>
        <Animated.View style={[StyleSheet.absoluteFill, back]}>
          <LinearGradient
            colors={[colors.bg.elevated, colors.night.bg]}
            style={[styles.face, { borderColor: colors.border.strong }]}
          >
            <Text style={styles.question}>?</Text>
          </LinearGradient>
        </Animated.View>
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ rotateY: '180deg' }] }, front]}
        >
          <LinearGradient colors={tone.grad} style={[styles.face, { borderColor: tone.border }]}>
            <RoleGlyph roleId={roleId} size={54} />
            <Text style={styles.role} numberOfLines={1} adjustsFontSizeToFit>
              {t(`game.roles.${roleId}`)}
            </Text>
          </LinearGradient>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  overlay: {
    position: 'absolute',
    // GameScreen'in iç boşluğunu ve kamera çentiği payını taşarak tüm ekranı kapla.
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { alignItems: 'center', gap: space.md },
  caption: {
    fontFamily: fonts.bodySemi,
    fontSize: type.sm,
    letterSpacing: 1,
    color: 'rgba(242,240,250,0.75)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' },
  gate: {
    position: 'absolute',
    width: STAGE,
    height: STAGE,
    borderTopLeftRadius: STAGE / 2,
    borderTopRightRadius: STAGE / 2,
    borderWidth: 5,
    borderColor: '#6D5A55',
    overflow: 'hidden',
  },
  card: { width: 104, height: STAGE },
  face: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  question: { fontFamily: fonts.display, fontSize: 44, color: colors.night.glow },
  role: { fontFamily: fonts.display, fontSize: 19, color: colors.text.primary },
  title: {
    maxWidth: 640,
    fontFamily: fonts.display,
    fontSize: type.xl,
    color: colors.text.primary,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowRadius: 12,
  },
  verdict: { fontFamily: fonts.bodySemi, fontSize: type.md, textAlign: 'center' },
});
