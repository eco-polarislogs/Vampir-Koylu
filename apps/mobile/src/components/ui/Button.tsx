import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { alpha, darken, lighten, luminance } from '../../theme/color';
import { colors, fonts, HIT, radius, space, type } from '../../theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Butonun alt kenar kalınlığı: basınca yüz bu kadar aşağı iner ("tuşa basma" hissi). */
const EDGE = 4;

interface Props {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  accent?: string;
  disabled?: boolean;
  /** Varsayılan: açık vurguda koyu, koyu vurguda açık yazı (otomatik). */
  textColor?: string;
  /** Devre dışı butonun sağında gösterilen küçük rozet (ör. "Yakında"). */
  badge?: string;
}

/**
 * Oyun butonu: degrade yüz + alt kenar (kalınlık) + üst parlama çizgisi + renkli hale.
 * Basınca yüz kenarın üstüne iner; ikincil varyant koyu cam görünümündedir.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  accent = colors.night.accent,
  disabled,
  badge,
  textColor,
}: Props) {
  const press = useSharedValue(0);
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: press.value * (EDGE - 1) }] }));
  const primary = variant === 'primary';

  const faceColors = primary
    ? ([lighten(accent, 0.22), accent, darken(accent, 0.1)] as const)
    : (['#2A2D4A', '#1C1F36', '#171A2E'] as const);
  const edgeColor = primary ? darken(accent, 0.5) : '#0B0C18';
  const fg =
    textColor ??
    (primary ? (luminance(accent) > 0.55 ? '#14101F' : '#FFFFFF') : colors.text.primary);

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={() => {
        press.value = withTiming(1, { duration: 70 });
      }}
      onPressOut={() => {
        press.value = withTiming(0, { duration: 140 });
      }}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      style={[
        styles.outer,
        { backgroundColor: edgeColor },
        primary && !disabled && { shadowColor: accent, ...styles.glow },
        disabled && styles.disabled,
      ]}
    >
      <Animated.View style={[styles.face, !primary && styles.faceSecondary, face]}>
        <LinearGradient colors={faceColors} style={StyleSheet.absoluteFill} />
        {/* üst kenardaki ince parlama — yüzeye hacim verir */}
        <View
          style={[
            styles.shine,
            { backgroundColor: primary ? alpha('#FFFFFF', 0.45) : alpha('#FFFFFF', 0.1) },
          ]}
        />
        <Text
          style={[styles.label, { color: fg }, primary && fg === '#FFFFFF' && styles.labelShadow]}
          numberOfLines={2}
        >
          {label}
        </Text>
        {badge && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
      </Animated.View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: radius.md + 2,
    paddingBottom: EDGE,
  },
  glow: {
    shadowOpacity: 0.6,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  face: {
    minHeight: HIT + 4,
    borderRadius: radius.md + 2,
    overflow: 'hidden',
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  faceSecondary: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  shine: {
    position: 'absolute',
    top: 1.5,
    left: space.md,
    right: space.md,
    height: 1.5,
    borderRadius: 1,
  },
  disabled: { opacity: 0.4 },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: type.md + 1,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  labelShadow: {
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
  },
  badgeText: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.text.secondary },
});
