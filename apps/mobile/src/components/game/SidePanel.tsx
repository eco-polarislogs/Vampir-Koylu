import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, fonts, space } from '../../theme/tokens';
import { Surface } from '../ui/Surface';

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
  const { width } = useWindowDimensions();
  return (
    <Surface
      style={[styles.panel, width < 720 && styles.narrow]}
      border={border === colors.border.subtle ? undefined : border}
    >
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.body}>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 230,
    padding: space.md,
    gap: space.sm,
  },
  narrow: { width: 214 },
  title: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 2,
    color: colors.text.secondary,
  },
  body: { flex: 1, gap: space.sm, minHeight: 0 },
  footer: { gap: space.sm },
});
