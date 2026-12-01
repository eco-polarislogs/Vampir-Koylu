import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, fonts, HIT, radius, space, type } from '../../theme/tokens';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** Tek seçimli düğme grubu (radyo). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  // Az seçenek: eşit genişlik. Çok seçenek (ör. oyuncu listesi): her biri kendi genişliğinde, satır kayar.
  const fluid = options.length > 3;
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(o.value);
            }}
            style={[
              styles.item,
              fluid && styles.fluid,
              selected && styles.selected,
              disabled && !selected && styles.dim,
            ]}
          >
            <Text style={[styles.label, selected && styles.labelOn]}>{o.label}</Text>
            {o.hint && <Text style={styles.hint}>{o.hint}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  item: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: HIT - 4,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    justifyContent: 'center',
  },
  fluid: { flexGrow: 0, flexBasis: 'auto' },
  selected: { borderColor: colors.night.accent, backgroundColor: 'rgba(124,92,255,0.16)' },
  dim: { opacity: 0.5 },
  label: { fontFamily: fonts.bodySemi, fontSize: type.sm, color: colors.text.secondary },
  labelOn: { color: colors.text.primary },
  hint: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted, marginTop: 2 },
});
