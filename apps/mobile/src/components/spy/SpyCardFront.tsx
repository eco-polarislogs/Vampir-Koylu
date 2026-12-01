import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path } from 'react-native-svg';
import { SPY } from '@gece-yarisi/game-engine';
import { colors, fonts, space, type } from '../../theme/tokens';

/**
 * Ajan modunun kart rengi AJANDA VE SAKİNDE AYNI: kart açıkken yandaki kişi renge bakıp
 * kimin ajan olduğunu anlayamasın.
 */
export const spyTone = {
  grad: [colors.spy.deep, colors.spy.bg, '#031413'] as const,
  border: colors.spy.accent,
  fg: colors.spy.glow,
  glow: 'rgba(45,212,191,0.35)',
};

export function SpyGlyph({
  size = 64,
  color = colors.spy.accent,
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={10.5} cy={10.5} r={6} stroke={color} strokeWidth={1.8} />
      <Path d="M15 15l5.5 5.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Path d="M8 9.5a3 3 0 0 1 3-2.5" stroke={color} strokeWidth={1.4} strokeLinecap="round" />
    </Svg>
  );
}

/** Kartın ön yüzü: sakinde mekân + rol, ajanda "Ajan". `compact`: "Kartım" bakışı için. */
export function SpyCardFront({
  roleId,
  locationId,
  locationRole,
  compact,
}: {
  roleId: 'spy' | 'agent' | undefined;
  locationId: string | null;
  locationRole: string | null;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const location = locationId ? SPY.locationById(locationId) : undefined;
  if (roleId === 'spy') {
    return (
      <View style={styles.wrap}>
        <Text style={styles.caption}>{t('spy.teams.SPY')}</Text>
        <SpyGlyph size={compact ? 48 : 68} />
        <Text style={[styles.big, compact && styles.bigCompact]}>{t('spy.spyRole')}</Text>
        {!compact && <Text style={styles.desc}>{t('spy.spyDesc')}</Text>}
      </View>
    );
  }
  return (
    <View style={styles.wrap}>
      <Text style={styles.caption}>{t('spy.location')}</Text>
      <SpyGlyph size={compact ? 40 : 56} color={colors.spy.glow} />
      <Text style={[styles.big, compact && styles.bigCompact]} numberOfLines={2}>
        {location?.name ?? '?'}
      </Text>
      <View style={styles.roleBox}>
        <Text style={styles.roleLabel}>{t('spy.yourRole')}</Text>
        <Text style={styles.role}>{locationRole}</Text>
      </View>
      {!compact && <Text style={styles.desc}>{t('spy.agentDesc')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.sm },
  caption: { fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 2, color: colors.spy.glow },
  big: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.text.primary,
    textAlign: 'center',
    textShadowColor: 'rgba(45,212,191,0.6)',
    textShadowRadius: 16,
  },
  bigCompact: { fontSize: 20 },
  roleBox: { alignItems: 'center' },
  roleLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 10,
    letterSpacing: 1.5,
    color: colors.spy.glow,
  },
  role: { fontFamily: fonts.bodySemi, fontSize: type.md, color: colors.text.primary },
  desc: {
    fontFamily: fonts.body,
    fontSize: type.xs,
    lineHeight: 17,
    color: '#CDEFEA',
    textAlign: 'center',
  },
});
