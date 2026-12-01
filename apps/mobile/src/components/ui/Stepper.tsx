import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, fonts, HIT, radius, space, type } from '../../theme/tokens';
import { Icon } from './Icon';

/** "Etiket   −  değer  +" ; sınırlarda ilgili düğme pasifleşir. */
export function Stepper({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  display?: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, v));
    if (next === value || disabled) return;
    void Haptics.selectionAsync();
    onChange(next);
  };
  const shown = display ?? String(value);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: shown }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))
      }
    >
      <Text style={styles.label}>{label}</Text>
      <View style={styles.controls}>
        <StepButton
          icon="minus"
          disabled={!!disabled || value <= min}
          onPress={() => set(value - step)}
        />
        <Text style={styles.value}>{shown}</Text>
        <StepButton
          icon="plus"
          disabled={!!disabled || value >= max}
          onPress={() => set(value + step)}
        />
      </View>
    </View>
  );
}

function StepButton(props: { icon: 'minus' | 'plus'; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      disabled={props.disabled}
      onPress={props.onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed, props.disabled && styles.dim]}
    >
      <Icon name={props.icon} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: HIT,
  },
  label: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.text.primary, flex: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  btn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: colors.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.bg.elevated },
  dim: { opacity: 0.35 },
  value: {
    minWidth: 56,
    textAlign: 'center',
    fontFamily: fonts.bodySemi,
    fontSize: type.md,
    color: colors.text.primary,
    fontVariant: ['tabular-nums'],
  },
});
