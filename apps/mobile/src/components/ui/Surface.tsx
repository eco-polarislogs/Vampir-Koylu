import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { radius as R } from '../../theme/tokens';

/**
 * Cam panel: yarı saydam koyu zemin + üstten aşağı hafif aydınlık degrade + ince açık kenar
 * + üst kenarda parlama çizgisi. Arkadaki atmosfer (yıldızlar, sis) panelin içinden sezilir.
 * `tint` verilirse degradenin üst kısmı o renge çalar (seçili/vurgulu durumlar).
 */
export function Surface({
  children,
  style,
  tint,
  border,
  radius = R.lg - 4,
  strong,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  tint?: string;
  border?: string;
  radius?: number;
  /** Daha opak zemin (metin yoğun paneller için) */
  strong?: boolean;
}) {
  return (
    <View
      style={[
        styles.base,
        {
          borderRadius: radius,
          borderColor: border ?? 'rgba(255,255,255,0.09)',
          backgroundColor: strong ? 'rgba(14,15,30,0.88)' : 'rgba(16,18,36,0.66)',
        },
        style,
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[tint ?? 'rgba(255,255,255,0.075)', 'rgba(255,255,255,0.01)']}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
      />
      <View pointerEvents="none" style={[styles.shine, { left: radius, right: radius }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, overflow: 'hidden' },
  shine: {
    position: 'absolute',
    top: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
});
