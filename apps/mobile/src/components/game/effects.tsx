import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { createRng } from '@gece-yarisi/game-engine';
import type { PhaseTheme } from '../../theme/phase';
import { colors, fonts, motion, type } from '../../theme/tokens';
import { Scene, SCENE_MS, type SceneKind } from './cinema';
import { Glyph, type PhaseIcon } from './PhaseHeader';

/** Ekranın tamamını (GameScreen iç boşluğu ve kamera çentiği dahil) kaplayan katman. */
const FULL = { position: 'absolute', top: -60, bottom: -60, left: -120, right: -120 } as const;

export interface TransitionScene {
  key: string;
  title: string;
  subtitle?: string;
  icon: PhaseIcon;
  theme: PhaseTheme;
  /** Vampir-Köylü sahneleri (ay, gün doğumu, kalabalık…); yoksa sade ikonlu geçiş (Ajan modu). */
  kind?: SceneKind;
  round: number;
}

/**
 * Faz grubu değişince (gece → gündüz → oylama → gece) kısa sinematik geçiş: ay köyün üstüne
 * yükselir ve pencereler söner, güneş doğar ya da meşaleli kalabalık toplanır (cinema.tsx). Bu sırada dokunma
 * kilitlidir — yanlışlıkla bir önceki fazın düğmesine basılmasın. İlk açılışta ve
 * "animasyonları azalt" açıkken gösterilmez.
 */
/** Faz geçişinden sonra açılan kartların bekleme süresi (sinematik üstüne binmesin). */
export function useAfterTransitionDelay(): number {
  const reduced = useReducedMotion();
  return reduced ? 0 : SCENE_MS.day - 100;
}

export function PhaseTransition({ scene }: { scene: TransitionScene }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState<TransitionScene | null>(null);
  const firstKey = useRef(scene.key);

  useEffect(() => {
    if (scene.key === firstKey.current || reduced) return;
    firstKey.current = scene.key;
    setShown(scene);
    const id = setTimeout(
      () => setShown(null),
      scene.kind ? SCENE_MS[scene.kind] : motion.phaseCinematicMs,
    );
    return () => clearTimeout(id);
    // Yalnızca sahne anahtarı değişince tetiklenir; başlık güncellemeleri geçişi yeniden başlatmaz.
  }, [scene.key, reduced]);

  if (!shown) return null;
  return (
    <Animated.View
      key={shown.key}
      entering={FadeIn.duration(260)}
      exiting={FadeOut.duration(380)}
      style={[FULL, styles.center]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={shown.title}
    >
      {shown.kind ? (
        <Scene
          kind={shown.kind}
          title={shown.title}
          subtitle={shown.subtitle}
          round={shown.round}
        />
      ) : (
        <PlainScene shown={shown} />
      )}
    </Animated.View>
  );
}

/** Ajan modunun sade geçişi: renk + ikon + başlık. */
function PlainScene({ shown }: { shown: TransitionScene }) {
  return (
    <>
      <LinearGradient colors={shown.theme.gradient} style={StyleSheet.absoluteFill} />
      <Animated.View
        entering={FadeInDown.delay(120).duration(650).easing(Easing.out(Easing.cubic))}
        style={styles.center}
      >
        <View
          style={[
            styles.halo,
            { borderColor: `${shown.theme.glow}55`, backgroundColor: `${shown.theme.glow}1A` },
          ]}
        >
          <Glyph icon={shown.icon} color={shown.theme.glow} size={56} />
        </View>
        <Text style={[styles.title, { textShadowColor: shown.theme.glow }]}>{shown.title}</Text>
      </Animated.View>
    </>
  );
}

/** Ölüm anı: ekran kısa bir kızıllıkla iki kez nabız atar (bileşen takılınca bir kez çalar). */
/** `delay`: faz geçiş sinematiği sürerken oynatmamak için (ms). */
export function BloodFlash({ delay = 0 }: { delay?: number }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(0);
  useEffect(() => {
    const seq = reduced
      ? withSequence(withTiming(0.35, { duration: 120 }), withTiming(0, { duration: 400 }))
      : withSequence(
          withTiming(0.6, { duration: 110 }),
          withTiming(0.15, { duration: 160 }),
          withTiming(0.45, { duration: 110 }),
          withTiming(0, { duration: 600 }),
        );
    o.value = withDelay(delay, seq);
  }, [o, reduced, delay]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View pointerEvents="none" style={[FULL, style]}>
      <LinearGradient
        colors={['rgba(200,16,46,0.9)', 'rgba(110,10,26,0.4)', 'rgba(200,16,46,0.9)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/** Oyun sonu: alttan yükselen kıvılcımlar (köy kazandıysa kehribar, vampirler kazandıysa kızıl). */
export function Embers({ color }: { color: string }) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const sparks = useMemo(() => {
    const rng = createRng(77);
    return Array.from({ length: 16 }, () => ({
      x: rng.next() * width * 0.95,
      r: 1.2 + rng.next() * 1.8,
      duration: 4500 + rng.int(3000),
      delay: rng.int(4000),
      drift: (rng.next() - 0.5) * 60,
    }));
  }, [width]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={FULL}>
      {sparks.map((s, i) => (
        <Spark key={i} {...s} height={height} color={color} />
      ))}
    </View>
  );
}

function Spark(props: {
  x: number;
  r: number;
  duration: number;
  delay: number;
  drift: number;
  height: number;
  color: string;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      props.delay,
      withRepeat(withTiming(1, { duration: props.duration, easing: Easing.linear }), -1, false),
    );
    return () => cancelAnimation(t);
  }, [t, props.delay, props.duration]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.15 ? t.value / 0.15 : 1 - (t.value - 0.15) / 0.85,
    transform: [
      { translateY: -t.value * (props.height + 120) },
      { translateX: Math.sin(t.value * Math.PI * 2) * props.drift },
    ],
  }));
  const d = props.r * 2;
  return (
    <Animated.View
      style={[
        styles.spark,
        {
          left: props.x + 120,
          bottom: 40,
          width: d,
          height: d,
          borderRadius: props.r,
          backgroundColor: props.color,
          shadowColor: props.color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  halo: {
    width: 104,
    height: 104,
    borderRadius: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  title: {
    marginTop: 18,
    fontFamily: fonts.display,
    fontSize: type.xxl,
    color: colors.text.primary,
    letterSpacing: 3,
    textShadowRadius: 24,
  },
  spark: { position: 'absolute', shadowOpacity: 1, shadowRadius: 6, elevation: 4 },
});
