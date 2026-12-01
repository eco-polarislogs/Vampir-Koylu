import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, fonts, HIT, radius, space, type } from '../../theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  accent?: string;
  disabled?: boolean;
  /** Varsayılan: dolu butonda koyu, çerçeveli butonda açık yazı. Koyu zeminli vurguda (kan kırmızısı) açık yazı ver. */
  textColor?: string;
  /** Devre dışı butonun sağında gösterilen küçük rozet (ör. "Yakında"). */
  badge?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  accent = colors.night.accent,
  disabled,
  badge,
  textColor,
}: Props) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const primary = variant === 'primary';

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={() => {
        scale.value = withSpring(0.96, { damping: 15, stiffness: 400 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 12, stiffness: 300 });
      }}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      style={[
        styles.base,
        primary
          ? { backgroundColor: accent, shadowColor: accent }
          : { borderColor: colors.border.strong, borderWidth: 1 },
        primary && styles.glow,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: textColor ?? (primary ? colors.bg.base : colors.text.primary) },
        ]}
      >
        {label}
      </Text>
      {badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: HIT + 8,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  glow: {
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  disabled: { opacity: 0.45 },
  label: { fontFamily: fonts.bodySemi, fontSize: type.md, letterSpacing: 0.3 },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
  },
  badgeText: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.text.secondary },
});
