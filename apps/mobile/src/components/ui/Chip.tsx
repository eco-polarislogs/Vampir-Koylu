import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space, type } from '../../theme/tokens';

const TONES = {
  night: { bg: 'rgba(124,92,255,0.18)', fg: colors.night.glow },
  day: { bg: 'rgba(245,179,61,0.15)', fg: colors.day.glow },
  blood: { bg: 'rgba(200,16,46,0.2)', fg: '#FF8A9B' },
  spy: { bg: 'rgba(45,212,191,0.16)', fg: '#99F6E4' },
  outline: { bg: 'transparent', fg: colors.text.secondary },
} as const;

export function Chip({ label, tone = 'outline' }: { label: string; tone?: keyof typeof TONES }) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }, tone === 'outline' && styles.outline]}>
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: space.sm + 2, paddingVertical: 5, borderRadius: radius.pill },
  outline: { borderWidth: 1, borderColor: colors.border.subtle },
  text: { fontFamily: fonts.bodyMedium, fontSize: type.xs },
});
