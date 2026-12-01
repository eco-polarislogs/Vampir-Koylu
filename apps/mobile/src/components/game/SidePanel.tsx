import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme/tokens';

/** Faz ekranlarının sağ sütunu (tasarımdaki yarı saydam panel). */
export function SidePanel({
  title,
  border = colors.border.subtle,
  children,
  footer,
}: {
  title?: string;
  border?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <View style={[styles.panel, { borderColor: border }]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.body}>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 230,
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.lg - 4,
    borderWidth: 1,
    backgroundColor: 'rgba(20,22,38,0.75)',
  },
  title: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.text.secondary,
  },
  body: { flex: 1, gap: space.sm, minHeight: 0 },
  footer: { gap: space.sm },
});
