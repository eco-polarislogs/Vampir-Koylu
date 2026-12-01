import { StyleSheet, Switch, Text, View } from 'react-native';
import { colors, fonts, HIT, space, type } from '../../theme/tokens';

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: colors.border.strong, true: colors.night.accent }}
        thumbColor={value ? colors.night.glow : colors.text.secondary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: HIT, gap: space.md },
  text: { flex: 1 },
  label: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.text.primary },
  hint: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted, marginTop: 2 },
});
