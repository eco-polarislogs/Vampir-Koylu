import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { api } from '../../net/api';
import type { AppRoomView } from '../../store/room';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Button } from '../ui/Button';
import { nameOf, useRemaining } from './context';

export interface ProposalInfo {
  id: string;
  proposedBy: string;
  required: number;
  approvals: number;
  expiresAt: number;
  myResponse: 'APPROVE' | 'REJECT' | null;
}

/**
 * "Ayşe oylama önerdi — 2/3" [Evet] [Hayır] + kalan süre çubuğu.
 * Vampir-Köylü gündüzü ve Ajan sorgusu ortak kullanır; `title` metni moda göre değişir.
 */
export function ProposalBanner({
  view,
  proposal: p,
  canRespond,
  totalMs,
  title,
  accent = colors.day.accent,
}: {
  view: AppRoomView;
  proposal: ProposalInfo;
  canRespond: boolean;
  totalMs: number;
  title?: string;
  accent?: string;
}) {
  const { t } = useTranslation();
  const remaining = useRemaining(p.expiresAt) ?? 0;

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  }, [p.id]);

  return (
    <Animated.View
      entering={FadeIn.duration(250)}
      exiting={FadeOut.duration(200)}
      style={[styles.banner, { borderColor: accent, shadowColor: accent }]}
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.text}>
        <Text style={styles.title}>
          {title ?? t('game.day.proposalBy', { name: nameOf(view, p.proposedBy) })}
        </Text>
        <Text style={styles.sub}>
          {t('game.day.proposalProgress', { approvals: p.approvals, required: p.required })}
        </Text>
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              { width: `${(remaining / totalMs) * 100}%`, backgroundColor: accent },
            ]}
          />
        </View>
      </View>
      {canRespond && p.myResponse === null ? (
        <View style={styles.btns}>
          <Button
            label={t('game.day.yes')}
            accent={colors.success}
            onPress={() => void api.respondProposal(true)}
          />
          <Button
            label={t('game.day.no')}
            variant="secondary"
            onPress={() => void api.respondProposal(false)}
          />
        </View>
      ) : p.myResponse ? (
        <Text style={styles.sub}>
          {t('game.day.responded', {
            answer: p.myResponse === 'APPROVE' ? t('game.day.yes') : t('game.day.no'),
          })}
        </Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: '72%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg - 4,
    backgroundColor: colors.bg.elevated,
    borderWidth: 1,
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  text: { flex: 1, gap: 4 },
  title: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text.primary },
  sub: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.secondary },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border.subtle,
    overflow: 'hidden',
  },
  fill: { height: '100%' },
  btns: { flexDirection: 'row', gap: space.sm, width: 220 },
});
