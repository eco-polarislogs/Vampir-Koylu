import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import type { RoleId } from '@gece-yarisi/shared';
import { colors, fonts, motion, radius, space, type } from '../../theme/tokens';

const W = 190;
const H = 270;

export interface RoleTone {
  grad: readonly [string, string, string];
  border: string;
  fg: string;
  glow: string;
}

/** Rol renkleri: vampir kan kırmızısı, köylü kehribar. */
export function roleTone(roleId: RoleId | undefined): RoleTone {
  return roleId === 'vampire'
    ? {
        grad: ['#6E0A1A', '#2A0710', '#12030A'] as const,
        border: colors.blood.base,
        fg: '#FF8A9B',
        glow: 'rgba(200,16,46,0.45)',
      }
    : {
        grad: ['#3A2A0E', '#1A140C', '#0F0B06'] as const,
        border: colors.day.accent,
        fg: colors.day.glow,
        glow: 'rgba(245,179,61,0.35)',
      };
}

export function RoleGlyph({ roleId, size = 80 }: { roleId: RoleId | undefined; size?: number }) {
  if (roleId === 'vampire') {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Path
          d="M32 18c-6 0-10-4-12-8-2 6-8 10-16 10 6 4 8 10 8 16 6-2 12 0 16 6 2-4 2-4 4-6 2 2 2 2 4 6 4-6 10-8 16-6 0-6 2-12 8-16-8 0-14-4-16-10-2 4-6 8-12 8z"
          fill={colors.blood.base}
        />
        <Circle cx={28} cy={26} r={1.6} fill={colors.day.glow} />
        <Circle cx={36} cy={26} r={1.6} fill={colors.day.glow} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Path d="M10 30 L32 12 L54 30 V52 H10 Z" fill={colors.day.accent} opacity={0.9} />
      <Path d="M26 52 V38 H38 V52" fill="#1A140C" />
      <Path d="M42 22 V14 H48 V27" fill={colors.day.accent} />
      <Path d="M16 34 H22 V40 H16 Z" fill={colors.day.glow} />
    </Svg>
  );
}

/**
 * Basılı tutunca dönen rol kartı (450 ms, rotateY). Bırakınca kapanır.
 * Yüzler arasında 90°'de opaklık değişir — Android'de backfaceVisibility'ye güvenmeden.
 */
export function RoleCard({
  roleId,
  allies,
  scale = 1,
  onReveal,
  front: customFront,
  tone: customTone,
  hint,
}: {
  roleId: RoleId | undefined;
  allies: string[];
  scale?: number;
  onReveal?: (open: boolean) => void;
  /** Başka modlar (Ajan) kendi ön yüzünü verir; verilmezse Vampir-Köylü rol yüzü. */
  front?: ReactNode;
  tone?: RoleTone;
  /** Ekran okuyucu için ön yüzün özeti */
  hint?: string;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const rot = useSharedValue(0);
  const tone = customTone ?? roleTone(roleId);

  const set = (open: boolean) => {
    rot.value = withTiming(open ? 180 : 0, { duration: reduced ? 0 : motion.cardFlipMs });
    if (open) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onReveal?.(open);
  };

  const card = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1000 },
      { rotateY: `${rot.value}deg` },
      { scale: scale * interpolate(rot.value, [0, 180], [1, 1.04]) },
    ],
  }));
  const back = useAnimatedStyle(() => ({ opacity: rot.value < 90 ? 1 : 0 }));
  const front = useAnimatedStyle(() => ({ opacity: rot.value >= 90 ? 1 : 0 }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('game.reveal.holdLabel')}
      accessibilityHint={hint ?? (roleId ? t(`game.roles.${roleId}`) : undefined)}
      onPressIn={() => set(true)}
      onPressOut={() => set(false)}
      style={{ width: W * scale, height: H * scale }}
    >
      <Animated.View style={[styles.card, { width: W * scale, height: H * scale }, card]}>
        {/* Arka yüz: desen + ay */}
        <Animated.View style={[StyleSheet.absoluteFill, back]}>
          <LinearGradient
            colors={[colors.bg.elevated, colors.night.bg]}
            style={[styles.face, styles.backFace]}
          >
            <View style={styles.pattern} />
            <Svg width={52} height={52} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"
                stroke={colors.night.glow}
                strokeWidth={1.5}
                strokeLinejoin="round"
              />
            </Svg>
            <Text style={styles.hold}>{t('game.reveal.hold')}</Text>
          </LinearGradient>
        </Animated.View>
        {/* Ön yüz: rol (kart döndüğü için ön yüz aynalanır, geri çeviriyoruz) */}
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ rotateY: '180deg' }] }, front]}
        >
          <LinearGradient
            colors={tone.grad}
            style={[styles.face, { borderColor: tone.border, shadowColor: tone.border }]}
          >
            {customFront ?? (
              <>
                <Text style={[styles.team, { color: tone.fg }]}>
                  {roleId === 'vampire' ? t('game.teams.VAMPIRES') : t('game.teams.VILLAGE')}
                </Text>
                <RoleGlyph roleId={roleId} size={72 * scale} />
                <Text style={[styles.role, { fontSize: 26 * scale }]}>
                  {roleId ? t(`game.roles.${roleId}`) : ''}
                </Text>
                <Text style={styles.desc}>{roleId ? t(`game.roleDesc.${roleId}`) : ''}</Text>
                {allies.length > 0 && (
                  <View style={styles.allies}>
                    <Text style={[styles.alliesLabel, { color: tone.fg }]}>{t('game.allies')}</Text>
                    <Text style={styles.alliesNames} numberOfLines={2}>
                      {allies.join(', ')}
                    </Text>
                  </View>
                )}
              </>
            )}
          </LinearGradient>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {},
  face: {
    flex: 1,
    borderRadius: radius.lg - 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.lg,
    overflow: 'hidden',
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 10,
  },
  backFace: { borderColor: colors.border.strong, shadowColor: colors.night.accent },
  pattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    margin: 10,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: 'rgba(185,166,255,0.25)',
  },
  hold: {
    fontFamily: fonts.displaySemi,
    fontSize: 15,
    color: colors.text.primary,
    letterSpacing: 1,
  },
  team: { fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 2 },
  role: { fontFamily: fonts.display, color: colors.text.primary },
  desc: {
    fontFamily: fonts.body,
    fontSize: type.xs,
    color: '#F2D5DA',
    textAlign: 'center',
    lineHeight: 17,
  },
  allies: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 2,
    paddingTop: space.sm,
    borderTopWidth: 1,
    borderColor: 'rgba(255,138,155,0.3)',
  },
  alliesLabel: { fontFamily: fonts.bodySemi, fontSize: 10, letterSpacing: 1.5 },
  alliesNames: { fontFamily: fonts.bodySemi, fontSize: type.sm, color: colors.text.primary },
});
