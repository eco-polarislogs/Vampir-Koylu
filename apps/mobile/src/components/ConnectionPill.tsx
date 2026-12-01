import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useConnection, type ConnectionStatus } from '../store/connection';
import { colors, fonts, radius, space, type } from '../theme/tokens';

const DOT: Record<ConnectionStatus, string> = {
  connecting: colors.day.accent,
  online: colors.success,
  offline: colors.danger,
  outdated: colors.danger,
};

const LABEL = {
  connecting: 'connection.connecting',
  online: 'connection.online',
  offline: 'connection.offline',
  outdated: 'connection.protocolMismatch',
} as const;

export function ConnectionPill() {
  const { t } = useTranslation();
  const status = useConnection((s) => s.status);
  return (
    <View style={styles.pill} accessibilityLiveRegion="polite">
      <View style={[styles.dot, { backgroundColor: DOT[status] }]} />
      <Text style={styles.text}>{t(LABEL[status])}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(20,22,38,0.7)',
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.text.secondary },
});
