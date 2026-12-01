import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * Gündüz sahnesi: aydınlık gökyüzü, ayın yerinde ışınları yavaşça dönen güneş, sürüklenen
 * bulutlar ve gün ışığında köy silüeti. Gece atmosferinin (Atmosphere) gündüz karşılığı.
 */
export function DaySky({ sunLeft = 0.42 }: { sunLeft?: number }) {
  const { width, height } = useWindowDimensions();
  const animate = !useReducedMotion();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={['#5DB6EC', '#9AD4F5', '#FBE3B0', '#F6C98A']}
        locations={[0, 0.45, 0.82, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Sun width={width} left={sunLeft} animate={animate} />
      <Clouds width={width} height={height} animate={animate} />
      <DaySkyline width={width} height={height} />
    </View>
  );
}

function Sun({ width, left, animate }: { width: number; left: number; animate: boolean }) {
  const size = Math.min(width * 0.36, 280);
  const c = size / 2;
  const r = size * 0.13;
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    spin.value = withRepeat(withTiming(1, { duration: 60_000, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(
      withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(spin);
      cancelAnimation(pulse);
    };
  }, [animate, spin, pulse]);
  const rays = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const halo = useAnimatedStyle(() => ({
    opacity: 0.75 + pulse.value * 0.25,
    transform: [{ scale: 0.95 + pulse.value * 0.08 }],
  }));
  const rayCount = 12;
  return (
    <View
      style={[styles.abs, { width: size, height: size, left: width * left - c, top: -size * 0.18 }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, halo]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="sunHalo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFF4C2" stopOpacity={0.95} />
              <Stop offset="0.3" stopColor="#FFD66B" stopOpacity={0.45} />
              <Stop offset="1" stopColor="#FFD66B" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={c} fill="url(#sunHalo)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, rays]}>
        <Svg width={size} height={size}>
          <G>
            {Array.from({ length: rayCount }, (_, i) => {
              const a = (i / rayCount) * Math.PI * 2;
              const inner = r * 1.35;
              const outer = r * (i % 2 ? 1.9 : 2.3);
              const w = 0.09;
              const p = (ang: number, rad: number) =>
                `${c + Math.cos(ang) * rad} ${c + Math.sin(ang) * rad}`;
              return (
                <Path
                  key={i}
                  d={`M ${p(a - w, inner)} L ${p(a, outer)} L ${p(a + w, inner)} Z`}
                  fill="#FFC93C"
                  opacity={0.85}
                />
              );
            })}
          </G>
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="sunDisc" cx="40%" cy="38%" r="65%">
            <Stop offset="0" stopColor="#FFF8D6" />
            <Stop offset="0.6" stopColor="#FFD24D" />
            <Stop offset="1" stopColor="#F5A524" />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={r} fill="url(#sunDisc)" />
      </Svg>
    </View>
  );
}

const CLOUDS = [
  { y: 0.12, s: 1.0, x: 0.1, speed: 70_000, o: 0.9 },
  { y: 0.26, s: 0.7, x: 0.62, speed: 95_000, o: 0.75 },
  { y: 0.06, s: 0.55, x: 0.82, speed: 120_000, o: 0.6 },
  { y: 0.36, s: 0.85, x: 0.3, speed: 85_000, o: 0.55 },
];

function Clouds({ width, height, animate }: { width: number; height: number; animate: boolean }) {
  return (
    <>
      {CLOUDS.map((c, i) => (
        <Cloud key={i} {...c} width={width} height={height} animate={animate} />
      ))}
    </>
  );
}

function Cloud({
  y,
  s,
  x,
  speed,
  o,
  width,
  height,
  animate,
}: {
  y: number;
  s: number;
  x: number;
  speed: number;
  o: number;
  width: number;
  height: number;
  animate: boolean;
}) {
  const w = 180 * s;
  const h = 64 * s;
  const t = useSharedValue(x);
  useEffect(() => {
    if (!animate) return;
    // Bulut ekranı soldan sağa geçer, sağdan çıkınca soldan yeniden girer.
    t.value = x;
    t.value = withRepeat(withTiming(x + 1, { duration: speed, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [animate, t, x, speed]);
  const style = useAnimatedStyle(() => {
    const span = width + w;
    const pos = (t.value % 1) * span - w;
    return { transform: [{ translateX: pos }] };
  });
  return (
    <Animated.View style={[styles.abs, { top: height * y, left: 0, opacity: o }, style]}>
      <Svg width={w} height={h} viewBox="0 0 180 64">
        <Path
          d="M20 56 C 4 56, 2 36, 18 34 C 16 18, 38 10, 50 22 C 56 6, 86 2, 96 20 C 108 10, 132 14, 132 32 C 150 28, 166 40, 160 56 Z"
          fill="#FFFFFF"
        />
        <Ellipse cx={90} cy={54} rx={70} ry={6} fill="#D9ECFA" opacity={0.7} />
      </Svg>
    </Animated.View>
  );
}

/** Gün ışığında köy: aynı silüet, sıcak tonlar, sisin yerine yumuşak zemin. */
function DaySkyline({ width, height }: { width: number; height: number }) {
  const h = Math.min(130, height * 0.32);
  return (
    <>
      <Svg
        width={width}
        height={h}
        viewBox="0 0 844 120"
        preserveAspectRatio="none"
        style={[styles.abs, { bottom: 0, left: 0 }]}
      >
        <Path
          d="M0 120 V86 L60 80 L120 88 L200 76 L280 86 L360 80 L440 90 L520 78 L600 88 L700 80 L780 88 L844 82 V120 Z"
          fill="#C9A27A"
          opacity={0.55}
        />
        <Path
          d="M0 120 V78 L40 70 L52 50 L64 70 L120 74 L140 56 L150 40 L160 56 L180 72 L260 80 L300 66 L330 76 L420 84 L470 70 L486 46 L502 70 L560 80 L640 72 L700 82 L760 76 L800 60 L812 44 L824 60 L844 66 V120 Z"
          fill="#8A5A44"
        />
        <Rect x={146} y={52} width={4} height={5} fill="#FFE8B0" />
        <Rect x={483} y={58} width={4} height={5} fill="#FFE8B0" />
      </Svg>
      <LinearGradient
        pointerEvents="none"
        colors={['transparent', 'rgba(60,30,20,0.55)']}
        style={[styles.abs, { left: 0, right: 0, bottom: 0, height: height * 0.35 }]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
});
