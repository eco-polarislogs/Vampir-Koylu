import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { createRng } from '@gece-yarisi/game-engine';
import { colors, fonts, type } from '../../theme/tokens';

/**
 * Sinematik parçaları: yarasalar, ay, köy, güneş, meşaleli kalabalık, konfeti ve bunlardan
 * kurulan faz sahneleri. Çizimler durağan SVG, hareket yalnızca transform/opaklık — UI
 * thread'inde çalışır, telefonu yormaz.
 */

const EASE = Easing.out(Easing.cubic);

/** 0 → 1 tek seferlik ilerleme (gecikmeli). */
function useProgress(duration: number, delay = 0, easing: (t: number) => number = EASE) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(1, { duration, easing }));
    return () => cancelAnimation(v);
    // Bileşen takılınca bir kez oynar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

/* ───────────────────────── yarasa ───────────────────────── */

const BAT =
  'M32 14c-2-5-4-6-5-9-1 3-2 4-3 5-6-3-14-3-22 3 5 0 8 2 10 6 3-2 7-2 10 1 2 3 6 7 10 10 4-3 8-7 10-10 3-3 7-3 10-1 2-4 5-6 10-6-8-6-16-6-22-3-1-1-2-2-3-5-1 3-3 4-5 9z';

interface BatSpec {
  y0: number;
  y1: number;
  size: number;
  delay: number;
  duration: number;
  flap: number;
  ltr: boolean;
}

function Bat({ width, color, ...b }: BatSpec & { width: number; color: string }) {
  const p = useSharedValue(0);
  const wing = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(b.delay, withTiming(1, { duration: b.duration, easing: Easing.linear }));
    wing.value = withRepeat(
      withTiming(1, { duration: b.flap, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(p);
      cancelAnimation(wing);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => {
    const x = interpolate(p.value, [0, 1], b.ltr ? [-90, width + 90] : [width + 90, -90]);
    return {
      opacity: p.value > 0 && p.value < 1 ? 1 : 0,
      transform: [
        { translateX: x },
        {
          translateY: interpolate(p.value, [0, 1], [b.y0, b.y1]) + Math.sin(p.value * 14) * 10,
        },
        { scaleY: interpolate(wing.value, [0, 1], [1, 0.45]) },
        { scaleX: interpolate(wing.value, [0, 1], [1, 0.86]) },
      ],
    };
  });
  return (
    <Animated.View style={[styles.abs, style]}>
      <Svg width={b.size} height={b.size * 0.53} viewBox="0 0 64 34">
        <Path d={BAT} fill={color} />
      </Svg>
    </Animated.View>
  );
}

/** Ekranı baştan başa geçen yarasa sürüsü. */
export function Bats({
  count = 9,
  delay = 0,
  color = '#05040C',
  seed = 5,
  spread = 900,
}: {
  count?: number;
  delay?: number;
  color?: string;
  seed?: number;
  /** Sürünün ilk ve son yarasası arasındaki süre (ms) */
  spread?: number;
}) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const bats = useMemo(() => {
    const rng = createRng(seed);
    return Array.from({ length: count }, (): BatSpec => {
      const size = 34 + rng.next() * 58;
      const y0 = height * (0.08 + rng.next() * 0.7);
      return {
        size,
        y0,
        y1: y0 - height * (rng.next() * 0.35),
        delay: delay + rng.next() * spread,
        // Büyük (yakın) yarasa daha hızlı geçer.
        duration: 1900 - size * 8,
        flap: 85 + rng.next() * 60,
        ltr: rng.next() < 0.6,
      };
    });
  }, [count, delay, height, seed, spread]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bats.map((b, i) => (
        <Bat key={i} {...b} width={width} color={color} />
      ))}
    </View>
  );
}

/* ───────────────────────── ay, güneş, köy, kalabalık ───────────────────────── */

/** Geceler ilerledikçe ay kızarır: 1. gece leylak, 3. geceden sonra kan kırmızısı. */
export function moonTone(round: number): { disc: string; glow: string; crater: string } {
  if (round <= 1) return { disc: '#EFEAFF', glow: '#B9A6FF', crater: '#CFC6EE' };
  if (round === 2) return { disc: '#FFD9DC', glow: '#F58BA6', crater: '#E9A9B4' };
  return { disc: '#F0364F', glow: '#FF2E4D', crater: '#B31B33' };
}

export function BigMoon({ round, size }: { round: number; size: number }) {
  const tone = moonTone(round);
  return (
    <Svg width={size * 2} height={size * 2} viewBox="0 0 200 200">
      <Defs>
        <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0.45" stopColor={tone.glow} stopOpacity={0.6} />
          <Stop offset="0.7" stopColor={tone.glow} stopOpacity={0.16} />
          <Stop offset="1" stopColor={tone.glow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={100} cy={100} r={100} fill="url(#moonGlow)" />
      <Circle cx={100} cy={100} r={50} fill={tone.disc} />
      <G fill={tone.crater} opacity={0.55}>
        <Circle cx={84} cy={86} r={9} />
        <Circle cx={116} cy={78} r={5} />
        <Circle cx={112} cy={110} r={12} />
        <Circle cx={82} cy={120} r={6} />
        <Circle cx={128} cy={98} r={4} />
      </G>
    </Svg>
  );
}

const WINDOWS = [
  [92, 128],
  [150, 116],
  [232, 132],
  [318, 122],
  [421, 104],
  [512, 130],
  [604, 118],
  [688, 132],
  [742, 126],
] as const;

/** Köy silüeti. `lit`: pencereler yanık başlar; `sleep` ile birer birer söner. */
export function Village({
  height,
  color = '#070613',
  sleep = false,
  lit = true,
}: {
  height: number;
  color?: string;
  sleep?: boolean;
  lit?: boolean;
}) {
  const { width } = useWindowDimensions();
  const w = width + 240;
  return (
    <View style={{ width: w, height }}>
      <Svg width={w} height={height} viewBox="0 0 844 180" preserveAspectRatio="none">
        <Path
          d="M0 180V140l30-4v-18l26-20 26 20v14h22v-26l30-24 32 24v26h34v-14l26-18 28 18v12h32v-20l30-22 30 22v18h38V96h10V62l16-34 16 34v34h12v36h36v-16l28-20 30 20v14h24v-22l30-24 30 24v24h28v-12l26-18 28 18v10h22v-14l20-14 22 14v18l32 6v40z"
          fill={color}
        />
      </Svg>
      {lit &&
        WINDOWS.map(([x, y], i) => (
          <Window
            key={i}
            left={(x / 844) * w}
            top={(y / 180) * height}
            off={sleep ? 500 + ((i * 5) % 9) * 130 : null}
          />
        ))}
    </View>
  );
}

function Window({ left, top, off }: { left: number; top: number; off: number | null }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (off === null) return;
    o.value = withDelay(off, withTiming(0, { duration: 160 }));
    return () => cancelAnimation(o);
  }, [o, off]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.window, { left, top }, style]} />;
}

function Rays({ size, color }: { size: number; color: string }) {
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.value = withRepeat(withTiming(1, { duration: 40_000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(spin);
  }, [spin]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const rays = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    const b = a + 0.13;
    const p = (r: number, x: number) => `${100 + r * Math.cos(x)} ${100 + r * Math.sin(x)}`;
    return `M${p(26, a)}L${p(100, a - 0.03)}L${p(100, b + 0.03)}L${p(26, b)}Z`;
  }).join('');
  return (
    <Animated.View style={style}>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <RadialGradient id="ray" cx="50%" cy="50%" r="50%">
            <Stop offset="0.1" stopColor={color} stopOpacity={0.75} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={rays} fill="url(#ray)" />
      </Svg>
    </Animated.View>
  );
}

function Sun({ size }: { size: number }) {
  return (
    <View style={[styles.center, { width: size * 4, height: size * 4 }]}>
      <View style={styles.abs}>
        <Rays size={size * 4} color="#FFF3C4" />
      </View>
      <Svg width={size * 1.6} height={size * 1.6} viewBox="0 0 160 160">
        <Defs>
          <RadialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0.55" stopColor="#FFE58A" stopOpacity={0.9} />
            <Stop offset="1" stopColor="#FFE58A" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={80} cy={80} r={80} fill="url(#sunGlow)" />
        <Circle cx={80} cy={80} r={48} fill="#FFF1B0" />
      </Svg>
    </View>
  );
}

/** Oylama: meşaleleri ve yabalarıyla toplanan köylüler. */
function Crowd({ height }: { height: number }) {
  const { width } = useWindowDimensions();
  const w = width + 240;
  const heads = useMemo(() => {
    const rng = createRng(31);
    return Array.from({ length: 15 }, (_, i) => ({
      x: 20 + i * 58 + rng.next() * 18,
      r: 13 + rng.next() * 5,
      y: 78 + rng.next() * 26,
    }));
  }, []);
  return (
    <View style={{ width: w, height }}>
      <Svg width={w} height={height} viewBox="0 0 844 170" preserveAspectRatio="none">
        <G fill="#0B0206">
          {heads.map((h, i) => (
            <G key={i}>
              <Circle cx={h.x} cy={h.y} r={h.r} />
              <Path d={`M${h.x - 32} 172q2-${150 - h.y} 32-${150 - h.y}t32 ${150 - h.y}z`} />
            </G>
          ))}
        </G>
        <G stroke="#0B0206" strokeWidth={4} strokeLinecap="round" fill="none">
          <Path d="M118 170V46M604 170V40M372 170V52" />
          <Path d="M232 170V38M222 20v14q10 8 20 0V20M232 40V18M742 170V44M732 26v14q10 8 20 0V26M742 46V24" />
        </G>
      </Svg>
      {[118, 372, 604].map((x, i) => (
        <Flame
          key={x}
          left={(x / 844) * w - 22}
          top={((i === 0 ? 46 : i === 1 ? 52 : 40) / 170) * height - 46}
          beat={150 + i * 37}
        />
      ))}
    </View>
  );
}

function Flame({ left, top, beat }: { left: number; top: number; beat: number }) {
  const f = useSharedValue(0);
  useEffect(() => {
    f.value = withRepeat(withTiming(1, { duration: beat }), -1, true);
    return () => cancelAnimation(f);
  }, [f, beat]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: -f.value * 2 },
      { scaleX: 1 - f.value * 0.14 },
      { scaleY: 1 + f.value * 0.16 },
    ],
  }));
  return (
    <Animated.View style={[styles.abs, { left, top }, style]}>
      <Svg width={44} height={56} viewBox="0 0 44 56">
        <Defs>
          <RadialGradient id="fl" cx="50%" cy="60%" r="50%">
            <Stop offset="0" stopColor="#FFD36B" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#FF4D4D" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={22} cy={32} r={22} fill="url(#fl)" />
        <Path
          d="M22 8c2 9 11 13 11 24a11 11 0 0 1-22 0c0-7 4-9 6-15 2 3 3 4 3 7 2-4 3-9 2-16z"
          fill="#FF5A4F"
        />
        <Path d="M22 24c1 5 6 7 6 13a6 6 0 0 1-12 0c0-4 3-6 6-13z" fill="#FFE08A" />
      </Svg>
    </Animated.View>
  );
}

/* ───────────────────────── konfeti ───────────────────────── */

const PARTY = ['#F25CC3', '#22D3C5', '#FFE066', '#8B7CFF', '#F2F0FA'];

/** Soytarı kazanınca: tepeden yağan konfeti (bir süre sonra kendiliğinden biter). */
export function Confetti({ count = 44, delay = 0 }: { count?: number; delay?: number }) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const bits = useMemo(() => {
    const rng = createRng(12);
    return Array.from({ length: count }, (_, i) => ({
      x: rng.next() * width,
      w: 6 + rng.next() * 6,
      h: 9 + rng.next() * 8,
      delay: delay + rng.next() * 1800,
      duration: 2600 + rng.next() * 2200,
      sway: 16 + rng.next() * 34,
      turns: 2 + rng.next() * 5,
      color: PARTY[i % PARTY.length]!,
    }));
  }, [count, delay, width]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b, i) => (
        <Bit key={i} {...b} fall={height + 60} />
      ))}
    </View>
  );
}

function Bit(b: {
  x: number;
  w: number;
  h: number;
  delay: number;
  duration: number;
  sway: number;
  turns: number;
  color: string;
  fall: number;
}) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(
      b.delay,
      withRepeat(withTiming(1, { duration: b.duration, easing: Easing.linear }), 3, false),
    );
    return () => cancelAnimation(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: p.value === 0 || p.value === 1 ? 0 : 1,
    transform: [
      { translateX: b.x + Math.sin(p.value * Math.PI * 4) * b.sway },
      { translateY: -40 + p.value * b.fall },
      { rotate: `${p.value * b.turns * 180}deg` },
      { scaleX: Math.cos(p.value * b.turns * Math.PI) },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.abs,
        { width: b.w, height: b.h, borderRadius: 2, backgroundColor: b.color },
        style,
      ]}
    />
  );
}

/* ───────────────────────── faz sahneleri ───────────────────────── */

export type SceneKind =
  'night' | 'day' | 'vote' | 'hunter' | 'overVillage' | 'overVampires' | 'overJester';

/** Sahnenin süresi (ms): bu sırada dokunma kilitli. */
export const SCENE_MS: Record<SceneKind, number> = {
  night: 2600,
  day: 2000,
  vote: 1800,
  hunter: 1500,
  overVillage: 2300,
  overVampires: 2300,
  overJester: 2300,
};

/** Sahne yazıları büyük ekranda (bilgisayar, sergi televizyonu) orantılı büyür. */
export function useSceneScale() {
  const { height } = useWindowDimensions();
  return Math.max(1, Math.min(2.5, height / 420));
}

const scaled = (s: { fontSize: number; lineHeight?: number }, k: number) => ({
  fontSize: s.fontSize * k,
  ...(s.lineHeight ? { lineHeight: s.lineHeight * k } : {}),
});

export function Scene({
  kind,
  title,
  subtitle,
  round,
}: {
  kind: SceneKind;
  title: string;
  subtitle?: string;
  round: number;
}) {
  const { height } = useWindowDimensions();
  const scale = useSceneScale();
  const light = kind === 'day' || kind === 'overVillage';
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      {(kind === 'night' || kind === 'overVampires') && (
        <NightScene round={kind === 'overVampires' ? 9 : round} sleep={kind === 'night'} />
      )}
      {light && <DawnScene />}
      {kind === 'vote' && <VoteScene />}
      {kind === 'hunter' && <HunterScene />}
      {kind === 'overJester' && <JesterScene />}
      <Animated.View
        entering={FadeInDown.delay(kind === 'day' ? 500 : 350)
          .duration(700)
          .easing(EASE)}
        style={[
          styles.center,
          { marginTop: height * (kind === 'night' || kind === 'overVampires' ? 0.46 : 0.1) },
        ]}
      >
        <Text
          style={[
            styles.title,
            scaled(styles.title, scale),
            light
              ? { color: '#2B1608', textShadowColor: 'rgba(255,255,255,0.75)' }
              : { textShadowColor: kind === 'night' ? '#000' : 'rgba(0,0,0,0.8)' },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Animated.Text
            entering={FadeIn.delay(900).duration(500)}
            style={[styles.subtitle, scaled(styles.subtitle, scale), light && { color: '#4A2E12' }]}
          >
            {subtitle}
          </Animated.Text>
        ) : null}
      </Animated.View>
    </View>
  );
}

function NightScene({ round, sleep }: { round: number; sleep: boolean }) {
  const { height } = useWindowDimensions();
  const rise = useProgress(1500);
  const moon = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(rise.value, [0, 1], [height * 0.55, -height * 0.2]) },
      { scale: interpolate(rise.value, [0, 1], [0.8, 1.15]) },
    ],
  }));
  const blood = round >= 3;
  const size = height * 0.42;
  return (
    <>
      <LinearGradient
        colors={blood ? ['#2A0512', '#5A0B1E', '#12030A'] : ['#090C2C', '#251B63', '#0A0820']}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[styles.abs, moon]}>
        <BigMoon round={round} size={size} />
      </Animated.View>
      <Bats delay={500} color="#05030C" />
      <View style={styles.ground}>
        <Village height={height * 0.42} sleep={sleep} color={blood ? '#0B0207' : '#060512'} />
      </View>
    </>
  );
}

function DawnScene() {
  const { height } = useWindowDimensions();
  const rise = useProgress(1700);
  const sky = useAnimatedStyle(() => ({ opacity: rise.value }));
  const sun = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(rise.value, [0, 1], [height * 0.62, height * 0.02]) },
      { scale: interpolate(rise.value, [0, 1], [0.7, 1]) },
    ],
  }));
  return (
    <>
      <LinearGradient colors={['#141A4D', '#5B3F8E']} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, sky]}>
        <LinearGradient
          colors={['#4FB4F2', '#A9DDF7', '#FFE9B8']}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View style={[styles.abs, sun]}>
        <Sun size={height * 0.42} />
      </Animated.View>
      <View style={styles.ground}>
        <Village height={height * 0.36} color="#3A2748" lit={false} />
      </View>
    </>
  );
}

function VoteScene() {
  const { height } = useWindowDimensions();
  const come = useProgress(900);
  const crowd = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(come.value, [0, 1], [height * 0.4, 0]) }],
  }));
  const tilt = useSharedValue(0);
  useEffect(() => {
    tilt.value = withDelay(
      250,
      withSequence(
        withTiming(-9, { duration: 330 }),
        withTiming(7, { duration: 330 }),
        withTiming(-4, { duration: 300 }),
        withTiming(0, { duration: 300 }),
      ),
    );
    return () => cancelAnimation(tilt);
  }, [tilt]);
  const beam = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));
  return (
    <>
      <LinearGradient colors={['#1A0309', '#6A0A20', '#2A0510']} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.scales, beam]}>
        <Svg width={height * 0.5} height={height * 0.5} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0zM8 21h8"
            stroke="#FF6B81"
            strokeOpacity={0.35}
            strokeWidth={1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.ground, crowd]}>
        <Crowd height={height * 0.44} />
      </Animated.View>
    </>
  );
}

function HunterScene() {
  const { height } = useWindowDimensions();
  const aim = useProgress(900);
  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(aim.value, [0, 1], [0, 0.55]),
    transform: [
      { scale: interpolate(aim.value, [0, 1], [2.6, 1]) },
      { rotate: `${interpolate(aim.value, [0, 1], [80, 0])}deg` },
    ],
  }));
  const s = height * 0.86;
  return (
    <>
      <LinearGradient colors={['#071A14', '#0E3B2C', '#050D0A']} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.abs, ring]}>
        <Svg width={s} height={s} viewBox="0 0 100 100" fill="none">
          <Circle cx={50} cy={50} r={44} stroke="#FF5A5F" strokeWidth={1.6} />
          <Circle cx={50} cy={50} r={27} stroke="#FF5A5F" strokeWidth={0.9} />
          <Path
            d="M50 0v24M50 76v24M0 50h24M76 50h24"
            stroke="#FF5A5F"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
    </>
  );
}

function JesterScene() {
  const { height } = useWindowDimensions();
  const pop = useProgress(700, 100, Easing.out(Easing.back(1.8)));
  const hat = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }, { rotate: `${interpolate(pop.value, [0, 1], [-40, 0])}deg` }],
  }));
  return (
    <>
      <LinearGradient colors={['#1C0730', '#6B1466', '#1A0B3A']} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.jesterHat, hat]}>
        <JesterHat size={height * 0.52} opacity={0.5} />
      </Animated.View>
      <Confetti />
    </>
  );
}

/** Soytarı şapkası: üç çıngıraklı uç. */
export function JesterHat({ size, opacity = 1 }: { size: number; opacity?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" opacity={opacity}>
      <Path d="M12 47C10 34 13 22 25 17 17 10 5 14 4 31c0 3 4 3 5 0 1-3 3-4 4-2z" fill="#22D3C5" />
      <Path d="M52 47c2-13-1-25-13-30 8-7 20-3 21 14 0 3-4 3-5 0-1-3-3-4-4-2z" fill="#22D3C5" />
      <Path d="M12 47C12 30 22 16 32 8c10 8 20 22 20 39z" fill="#F25CC3" />
      <Path d="M32 8c-5 10-8 24-8 39h16c0-15-3-29-8-39z" fill="#C93A9C" />
      <Path
        d="M9 45l6 9 6-7 5.5 8 5.5-8 5.5 8 5.5-8 6 7 6-9z"
        fill="#FFE066"
        stroke="#FFE066"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={6.5} cy={35} r={4} fill="#FFE066" />
      <Circle cx={57.5} cy={35} r={4} fill="#FFE066" />
      <Circle cx={32} cy={7} r={4.4} fill="#FFE066" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  center: { alignItems: 'center', justifyContent: 'center' },
  ground: { position: 'absolute', bottom: 50, left: 0 },
  window: {
    position: 'absolute',
    width: 7,
    height: 9,
    borderRadius: 1.5,
    backgroundColor: '#FFD36B',
    shadowColor: '#FFD36B',
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  scales: { position: 'absolute', top: '16%' },
  jesterHat: { position: 'absolute', top: '10%' },
  title: {
    fontFamily: fonts.display,
    fontSize: type.xxl + 6,
    color: colors.text.primary,
    letterSpacing: 3,
    textAlign: 'center',
    textShadowRadius: 22,
  },
  subtitle: {
    marginTop: 6,
    fontFamily: fonts.bodyMedium,
    fontSize: type.md,
    color: 'rgba(242,240,250,0.85)',
    textAlign: 'center',
  },
});
