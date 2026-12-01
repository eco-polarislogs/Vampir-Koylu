import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space, type } from '../../theme/tokens';

const TONES = {
  night: { bg: 'rgba(124,92,255,0.2)', fg: colors.night.glow, bd: 'rgba(185,166,255,0.35)' },
  day: { bg: 'rgba(245,179,61,0.16)', fg: colors.day.glow, bd: 'rgba(255,217,138,0.3)' },
  blood: { bg: 'rgba(200,16,46,0.22)', fg: '#FF8A9B', bd: 'rgba(255,138,155,0.35)' },
  spy: { bg: 'rgba(45,212,191,0.16)', fg: '#99F6E4', bd: 'rgba(153,246,228,0.3)' },
  outline: { bg: 'rgba(255,255,255,0.04)', fg: colors.text.secondary, bd: colors.border.strong },
} as const;

export function Chip({ label, tone = 'outline' }: { label: string; tone?: keyof typeof TONES }) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg, borderColor: t.bd }]}>
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: space.sm + 4,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  text: { fontFamily: fonts.bodySemi, fontSize: type.xs, letterSpacing: 0.3 },
});
