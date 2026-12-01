import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { createRng } from '@gece-yarisi/game-engine';
import type { PhaseTheme } from '../theme/phase';
import { colors } from '../theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Gökyüzü bir tam turu bu sürede döner (yıldızlar ekranda ~10 px/sn kayar). */
const SKY_ROTATION_MS = 240_000;
/** Ay evreleri: bir tam döngü (yeni ay → dolunay → yeni ay). */
const MOON_CYCLE_MS = 120_000;
/**
 * Açılışta ayın evresi: 0 yeni ay, 0.25 ilk dördün, 0.5 dolunay, 0.75 son dördün.
 * Büyüyen hilalle başlar ki ekran açık kaldıkça ay önce dolunaya doğru büyüsün
 * (küçülen hilalle başlasaydı ilk saniyelerde kaybolurdu).
 */
const MOON_START_PHASE = 0.12;
const STAR_GROUPS = 3;

/**
 * Tüm ekranların arkasındaki gece atmosferi. Her şey UI thread'de çalışır;
 * "animasyonları azalt" açıksa sahne durağan çizilir.
 */
export function Atmosphere({
  theme,
  showMoon = true,
  showSkyline = true,
  showStars = true,
  moonLeft = 0.04,
}: {
  theme: PhaseTheme;
  /** Ay kutusunun sol kenarı (ekran genişliğinin oranı) — başlıkla çakışmasın diye ayarlanır */
  moonLeft?: number;
  showMoon?: boolean;
  showSkyline?: boolean;
  showStars?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const animate = !reduced;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={theme.gradient} style={StyleSheet.absoluteFill} />
      {showStars && <StarSky width={width} height={height} animate={animate} />}
      {showStars && animate && <ShootingStars width={width} height={height} />}
      {showMoon && <Moon glow={theme.glow} width={width} animate={animate} left={moonLeft} />}
      {showSkyline && <Skyline width={width} height={height} />}
      <Fog width={width} height={height} animate={animate} />
    </View>
  );
}

/* ───────────────────────── yıldızlar ───────────────────────── */

/**
 * Gökyüzü ekranın üstündeki bir kutup noktası etrafında yavaşça döner. Yıldız alanı, dönerken
 * ekranın hiçbir köşesi boş kalmayacak büyüklükte bir karedir; içindeki 3 grup ayrı ritimlerde
 * göz kırpar.
 */
function StarSky({ width, height, animate }: { width: number; height: number; animate: boolean }) {
  const pivot = { x: width * 0.55, y: -height * 0.25 };
  const radius = Math.ceil(
    Math.max(Math.hypot(pivot.x, height - pivot.y), Math.hypot(width - pivot.x, height - pivot.y)),
  );
  const side = radius * 2;
  // Ekrandaki yoğunluk sabit kalsın: alan büyüdükçe yıldız sayısı artar (~45 yıldız / ekran).
  const perGroup = Math.round(((side * side) / (width * height)) * 15);

  const spin = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    spin.value = withRepeat(
      withTiming(1, { duration: SKY_ROTATION_MS, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(spin);
  }, [animate, spin]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[
        styles.abs,
        { width: side, height: side, left: pivot.x - radius, top: pivot.y - radius },
        style,
      ]}
    >
      {Array.from({ length: STAR_GROUPS }, (_, g) => (
        <StarGroup key={g} index={g} side={side} count={perGroup} animate={animate} />
      ))}
    </Animated.View>
  );
}

function StarGroup(props: { index: number; side: number; count: number; animate: boolean }) {
  const { index, side, count, animate } = props;
  const stars = useMemo(() => {
    const rng = createRng(1000 + index);
    return Array.from({ length: count }, () => ({
      x: rng.next() * side,
      y: rng.next() * side,
      r: 0.5 + rng.next() * (index === 0 ? 1.5 : 1.1),
    }));
  }, [index, side, count]);

  const opacity = useSharedValue(0.4);
  useEffect(() => {
    if (!animate) return;
    opacity.value = withDelay(
      index * 900,
      withRepeat(
        withTiming(1, { duration: 2400 + index * 900, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(opacity);
  }, [animate, index, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={side} height={side}>
        {stars.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={colors.text.primary} />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** Ara sıra (7–13 sn'de bir) gökyüzünün üst yarısında çapraz kayan bir yıldız. */
function ShootingStars({ width, height }: { width: number; height: number }) {
  const t = useSharedValue(0);
  const start = useSharedValue({ x: width * 0.6, y: height * 0.1 });

  useEffect(() => {
    const rng = createRng(Date.now() % 100_000);
    let timer: ReturnType<typeof setTimeout>;
    const launch = () => {
      start.value = { x: width * (0.35 + rng.next() * 0.6), y: height * (0.02 + rng.next() * 0.3) };
      t.value = 0;
      t.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) });
      timer = setTimeout(launch, 7_000 + rng.int(6_000));
    };
    timer = setTimeout(launch, 3_000);
    return () => {
      clearTimeout(timer);
      cancelAnimation(t);
    };
  }, [width, height, t, start]);

  const LEN = 90;
  const style = useAnimatedStyle(() => {
    const travel = t.value * 220;
    return {
      opacity: t.value === 0 ? 0 : Math.sin(Math.PI * t.value),
      transform: [
        { translateX: start.value.x - travel },
        { translateY: start.value.y + travel * 0.45 },
        { rotate: '-24deg' },
      ],
    };
  });

  return (
    <Animated.View style={[styles.abs, { left: 0, top: 0, width: LEN, height: 2 }, style]}>
      <LinearGradient
        colors={['rgba(242,240,250,0.95)', 'rgba(185,166,255,0)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.streak}
      />
    </Animated.View>
  );
}

/* ───────────────────────── ay ───────────────────────── */

/**
 * Ay evresi `p` için aydınlık kısmın yolu (0 yeni ay, 0.5 dolunay). Dış kenar aydınlık taraftaki
 * yarım daire; gölge sınırı (terminator) yatay yarıçapı r·|cos 2πp| olan yarım elips.
 */
function moonPath(p: number, c: number, r: number): string {
  'worklet';
  const phase = ((p % 1) + 1) % 1;
  const rx = r * Math.abs(Math.cos(2 * Math.PI * phase));
  const waxing = phase < 0.5;
  // Büyüyen ay sağdan aydınlanır (dış yay sağdan, saat yönünde); küçülen ay soldan.
  const outerSweep = waxing ? 1 : 0;
  // Hilalde gölge sınırı aydınlık tarafa, şişkin ayda karanlık tarafa doğru bombelidir.
  const crescent = phase < 0.25 || phase > 0.75;
  const innerSweep = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0;
  const top = `${c} ${c - r}`;
  const bottom = `${c} ${c + r}`;
  return `M ${top} A ${r} ${r} 0 0 ${outerSweep} ${bottom} A ${rx} ${r} 0 0 ${innerSweep} ${top} Z`;
}

function Moon({
  glow,
  width,
  animate,
  left,
}: {
  glow: string;
  width: number;
  animate: boolean;
  left: number;
}) {
  const size = Math.min(width * 0.4, 320);
  const r = size * 0.11;
  const c = size / 2;

  const cycle = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    cycle.value = withRepeat(
      withTiming(1, { duration: MOON_CYCLE_MS, easing: Easing.linear }),
      -1,
      false,
    );
    pulse.value = withRepeat(
      withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(cycle);
      cancelAnimation(pulse);
    };
  }, [animate, cycle, pulse]);

  const litProps = useAnimatedProps(() => ({
    d: moonPath(MOON_START_PHASE + cycle.value, c, r),
  }));

  // Dolunaya yaklaştıkça hale güçlenir.
  const haloStyle = useAnimatedStyle(() => {
    const illumination = (1 - Math.cos(2 * Math.PI * (MOON_START_PHASE + cycle.value))) / 2;
    return {
      opacity: (0.35 + illumination * 0.45) * (0.75 + pulse.value * 0.25),
      transform: [{ scale: 0.85 + illumination * 0.15 + pulse.value * 0.08 }],
    };
  });

  return (
    <View style={[styles.abs, { width: size, height: size, left: width * left, top: '-5%' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, haloStyle]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={glow} stopOpacity={0.45} />
              <Stop offset="0.35" stopColor={glow} stopOpacity={0.12} />
              <Stop offset="1" stopColor={glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={c} fill="url(#halo)" />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {/* Ayın karanlık yüzü hafifçe seçilir: yeni ayda da ay "orada" görünür. */}
        <Circle cx={c} cy={c} r={r} fill={glow} opacity={0.08} />
        <AnimatedPath animatedProps={litProps} fill={glow} />
      </Svg>
    </View>
  );
}

/* ───────────────────────── ufuk ───────────────────────── */

/** Köy silüeti ve birkaç yanan pencere (tasarım tuvalindeki gibi). */
function Skyline({ width, height }: { width: number; height: number }) {
  const h = Math.min(120, height * 0.3);
  return (
    <Svg
      width={width}
      height={h}
      viewBox="0 0 844 120"
      preserveAspectRatio="none"
      style={[styles.abs, { bottom: 0, left: 0 }]}
    >
      <Path
        d="M0 120 V78 L40 70 L52 50 L64 70 L120 74 L140 56 L150 40 L160 56 L180 72 L260 80 L300 66 L330 76 L420 84 L470 70 L486 46 L502 70 L560 80 L640 72 L700 82 L760 76 L800 60 L812 44 L824 60 L844 66 V120 Z"
        fill="#06071A"
      />
      <Rect x={146} y={52} width={4} height={5} fill={colors.day.accent} opacity={0.8} />
      <Rect x={483} y={58} width={4} height={5} fill={colors.day.accent} opacity={0.6} />
    </Svg>
  );
}

function Fog({ width, height, animate }: { width: number; height: number; animate: boolean }) {
  const drift = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 14000, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(drift);
  }, [animate, drift]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * 0.15 + drift.value * width * 0.3 }],
  }));

  return (
    <Animated.View
      style={[styles.fog, { width: width * 1.6, height: height * 0.35, left: -width * 0.3 }, style]}
    >
      <LinearGradient
        colors={['transparent', 'rgba(124,92,255,0.10)', 'rgba(10,11,20,0.9)']}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  fog: { position: 'absolute', bottom: 0 },
  streak: { flex: 1, borderRadius: 1 },
});
