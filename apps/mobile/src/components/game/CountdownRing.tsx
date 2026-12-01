import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { colors, fonts, type } from '../../theme/tokens';
import { formatClock, useRemaining } from './context';

const SIZE = 52;
const STROKE = 5;

/**
 * Dairesel faz sayacı; son 10 saniyede nabız atar. Süresiz fazda (moderatör) gizlenir.
 * `pausedMs` verilirse (moderatör duraklattı) sayaç o değerde donar.
 */
export function CountdownRing({
  endsAt,
  totalMs,
  color,
  pausedMs = null,
}: {
  endsAt: number | null;
  totalMs: number;
  color: string;
  pausedMs?: number | null;
}) {
  const { t } = useTranslation();
  const live = useRemaining(pausedMs === null ? endsAt : null);
  const paused = pausedMs !== null;
  const remaining = paused ? pausedMs : live;
  const urgent = !paused && remaining !== null && remaining <= 10_000 && remaining > 0;
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!urgent || reduced) return;
    pulse.value = withRepeat(
      withSequence(withTiming(1.1, { duration: 300 }), withTiming(1, { duration: 700 })),
      -1,
      false,
    );
    return () => {
      cancelAnimation(pulse);
      pulse.value = 1;
    };
  }, [urgent, reduced, pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  if (remaining === null) return null;
  const r = (SIZE - STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = totalMs > 0 ? Math.min(1, remaining / totalMs) : 0;
  const label = formatClock(remaining);
  const a11y = paused
    ? `${t('game.paused')}, ${t('game.remaining', { time: label })}`
    : t('game.remaining', { time: label });

  return (
    <Animated.View
      style={[styles.wrap, style]}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={a11y}
    >
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={r}
          stroke={colors.border.subtle}
          strokeWidth={STROKE}
          fill="none"
        />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={r}
          stroke={urgent ? colors.blood.base : paused ? colors.text.muted : color}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - fraction)}
          rotation={-90}
          origin={`${SIZE / 2}, ${SIZE / 2}`}
        />
      </Svg>
      <Text style={[styles.text, urgent && { color: '#FF8A9B' }, paused && styles.paused]}>
        {paused ? '❚❚' : label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Koyu zemin: aydınlık gündüz gökyüzünde de okunur.
  wrap: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: 'rgba(10,11,20,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paused: { fontSize: type.xs, color: colors.text.secondary, letterSpacing: -1 },
  text: {
    fontFamily: fonts.bodySemi,
    fontSize: type.sm,
    color: colors.text.primary,
    fontVariant: ['tabular-nums'],
  },
});
