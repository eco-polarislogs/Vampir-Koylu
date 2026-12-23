import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, fonts, space, type } from '../../theme/tokens';
import { confirmLeave } from '../../net/leave';
import { IconButton } from '../ui/IconButton';
import { VoiceButton } from '../../voice/VoiceButton';
import { SoundButton } from '../../sound/SoundButton';
import { CountdownRing } from './CountdownRing';
import { ReactionButton } from './Reactions';

export type PhaseIcon = 'moon' | 'sun' | 'scales' | 'spy' | 'target';

export function Glyph({
  icon,
  color,
  size = 28,
}: {
  icon: PhaseIcon;
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {icon === 'moon' && (
        <Path
          d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"
          stroke={color}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      )}
      {icon === 'sun' && (
        <>
          <Circle cx={12} cy={12} r={4.5} stroke={color} strokeWidth={1.8} />
          <Path
            d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            stroke={color}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </>
      )}
      {icon === 'spy' && (
        <>
          <Circle cx={10.5} cy={10.5} r={6} stroke={color} strokeWidth={1.8} />
          <Path d="M15 15l5.5 5.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </>
      )}
      {icon === 'target' && (
        <>
          <Circle cx={12} cy={12} r={7.5} stroke={color} strokeWidth={1.8} />
          <Circle cx={12} cy={12} r={2.5} stroke={color} strokeWidth={1.8} />
          <Path
            d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"
            stroke={color}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </>
      )}
      {icon === 'scales' && (
        <Path
          d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0zM8 21h8"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}

/** Faz başlığı: ikon + başlık/alt başlık, sağda ek içerik ve geri sayım halkası. */
export function PhaseHeader(props: {
  icon: PhaseIcon;
  title: string;
  subtitle: string;
  accent: string;
  endsAt: number | null;
  totalMs: number;
  /** Moderatör sayacı duraklattıysa kalan süre (ms). */
  pausedMs?: number | null;
  /** Aydınlık (gündüz) arka plan: başlık koyu yazılır. */
  onLight?: boolean;
  right?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <IconButton icon="exit" label={t('lobby.leave')} onPress={() => confirmLeave(true)} />
      <VoiceButton />
      <SoundButton />
      <ReactionButton />
      <Glyph icon={props.icon} color={props.onLight ? '#B45309' : props.accent} />
      <View style={styles.titles}>
        <Text style={[styles.title, props.onLight && styles.titleLight]} accessibilityRole="header">
          {props.title}
        </Text>
        <Text
          style={[styles.subtitle, { color: props.onLight ? '#7A3E00' : props.accent }]}
          numberOfLines={1}
        >
          {props.subtitle}
        </Text>
      </View>
      <View style={styles.right}>{props.right}</View>
      {props.pausedMs != null && <Text style={styles.pausedTag}>{t('game.paused')}</Text>}
      <CountdownRing
        endsAt={props.endsAt}
        totalMs={props.totalMs}
        color={props.accent}
        pausedMs={props.pausedMs ?? null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2, minHeight: 52 },
  titles: { flexShrink: 1 },
  title: { fontFamily: fonts.display, fontSize: type.lg + 2, color: colors.text.primary },
  titleLight: {
    color: '#2B1608',
    textShadowColor: 'rgba(255,255,255,0.6)',
    textShadowRadius: 8,
  },
  subtitle: { fontFamily: fonts.bodySemi, fontSize: type.xs },
  pausedTag: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.text.secondary,
  },
  right: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
});
