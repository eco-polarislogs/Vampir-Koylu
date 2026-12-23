import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import type { PlayerId } from '@gece-yarisi/shared';
import type { VV } from '@gece-yarisi/game-engine';
import { errorText } from '../../i18n/errors';
import { api } from '../../net/api';
import { playSound } from '../../sound/engine';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { ChatOverlay } from '../../chat/ChatPanel';
import { Avatar } from '../Avatar';
import { Button } from '../ui/Button';
import { type GameProps, type GamePlayer, nameOf, seatPlayers } from './context';
import { useSceneScale } from './cinema';
import { FallScene } from './FallScene';
import { ModeratorPanel } from './ModeratorPanel';
import { Glyph, PhaseHeader } from './PhaseHeader';
import { ReactionBubble } from './Reactions';
import { SidePanel } from './SidePanel';

const RED = colors.blood.base;
const PINK = '#FF8A9B';

/** VOTING + VOTE_RESULT: aday seç → "Oyumu kilitle"; ardından sonuç kartı. */
export function VotingScreen({ view, game }: GameProps) {
  const { t } = useTranslation();
  const v = game.vote;
  const players = seatPlayers(view, game);
  const [choice, setChoice] = useState<PlayerId | 'SKIP' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isMod = game.me.kind === 'MODERATOR';

  // Yeni oylama (ör. eşitlik sonrası tekrar) açılınca yerel seçimi sıfırla.
  useEffect(() => {
    setChoice(null);
    setError(null);
  }, [v?.id]);

  const candidates = v ? players.filter((p) => v.candidates.includes(p.id)) : [];
  const locked = v?.myBallot ?? null;
  const shown = locked ?? choice;
  const maxCount = Math.max(1, ...Object.values(v?.liveCounts ?? {}));
  const tie =
    game.settings.tieRule === 'REVOTE_TIED' ? t('game.voting.tieRevote') : t('game.voting.tieNone');

  async function lock(target: PlayerId | 'SKIP') {
    setBusy(true);
    setError(null);
    const res = await api.castVote(target);
    setBusy(false);
    if (res.ok) {
      playSound('lock', 0.8);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else setError(errorText(res.error));
  }

  return (
    <View style={styles.root}>
      <PhaseHeader
        icon="scales"
        title={v && v.attempt > 0 ? t('game.voting.revote') : t('game.voting.title')}
        subtitle={t('game.voting.rule', { tie })}
        accent="#FF6B81"
        endsAt={game.phaseEndsAt}
        pausedMs={game.pausedRemainingMs}
        totalMs={
          (game.phase === 'VOTING'
            ? view.settings.vv.timers.votingSec
            : view.settings.vv.timers.voteResultSec) * 1000
        }
      />
      <View style={styles.body}>
        <View style={styles.cands}>
          {candidates.map((p) => {
            const count = v?.liveCounts?.[p.id];
            const isMe = p.id === game.me.id;
            const selectable = !!v?.canVote && !isMe && !busy;
            const selected = shown === p.id;
            return (
              <Pressable
                key={p.id}
                disabled={!selectable}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setChoice(p.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: !selectable }}
                accessibilityLabel={[
                  p.nickname,
                  count !== undefined ? t('game.voting.votes', { count }) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                style={[styles.cand, selected && styles.candSelected, isMe && styles.candMe]}
              >
                {count !== undefined && (
                  <View style={[styles.bar, { width: `${(count / maxCount) * 100}%` }]} />
                )}
                <Avatar avatar={p.avatar} nickname={p.nickname} size={36} />
                <Text style={styles.candName} numberOfLines={1}>
                  {p.nickname}
                </Text>
                {count !== undefined && (
                  <Text style={styles.count}>{t('game.voting.votes', { count })}</Text>
                )}
                <ReactionBubble id={p.id} compact />
              </Pressable>
            );
          })}
          <ChatOverlay />
        </View>

        {isMod ? (
          <ModeratorPanel view={view} game={game} />
        ) : (
          <SidePanel
            title={t('game.voting.yourVote')}
            border="#4a1622"
            footer={
              v?.canVote ? (
                <>
                  <Button
                    label={t('game.voting.skip')}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => void lock('SKIP')}
                  />
                  <Button
                    label={t('game.voting.lock')}
                    accent={RED}
                    textColor={colors.text.primary}
                    disabled={!choice || choice === 'SKIP' || busy}
                    onPress={() => choice && void lock(choice)}
                  />
                </>
              ) : null
            }
          >
            {v && <MyChoice player={players.find((p) => p.id === shown)} skip={shown === 'SKIP'} />}
            {locked && (
              <Text style={styles.locked}>
                {locked === 'SKIP' ? t('game.voting.lockedSkip') : t('game.voting.locked')}
              </Text>
            )}
            {v && !v.canVote && !locked && (
              <Text style={styles.muted}>{t('game.voting.cantVote')}</Text>
            )}
            {v && (
              <Text style={styles.muted}>
                {t('game.voting.progress', { voted: v.votedCount, total: v.eligibleCount })}
              </Text>
            )}
            {error && <Text style={styles.error}>{error}</Text>}
          </SidePanel>
        )}
      </View>
      {game.phase === 'VOTE_RESULT' && <VoteResult {...{ view, game }} />}
    </View>
  );
}

function MyChoice({ player, skip }: { player?: GamePlayer; skip: boolean }) {
  const { t } = useTranslation();
  if (skip) return <Text style={styles.choiceName}>{t('game.voting.skip')}</Text>;
  if (!player) return <Text style={styles.muted}>{t('game.voting.none')}</Text>;
  return (
    <View style={styles.choice}>
      <Avatar avatar={player.avatar} nickname={player.nickname} size={40} />
      <Text style={styles.choiceName} numberOfLines={1}>
        {player.nickname}
      </Text>
    </View>
  );
}

/** Son oylamanın sonucu: elenen + rolü, eşitlik ya da pas. */
export function VoteResult({ view, game }: GameProps) {
  const { t } = useTranslation();
  const scale = useSceneScale();
  const last = [...game.log]
    .reverse()
    .find((l): l is Extract<VV.LogRecord, { type: 'VOTE_RESULT' }> => l.type === 'VOTE_RESULT');
  const out = last?.eliminated ?? null;
  const rp = view.players.find((p) => p.id === out);
  useEffect(() => {
    void Haptics.impactAsync(
      out ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
    );
  }, [out]);
  if (!last) return null;
  const title = out
    ? t('game.result.eliminated', { name: nameOf(view, out) })
    : t(
        `game.result.${last.outcome === 'TIE' ? 'tie' : last.outcome === 'REVOTE' ? 'revote' : 'skipped'}`,
      );
  if (out && rp) {
    return (
      <FallScene
        kind="exile"
        player={rp}
        caption={t('game.result.decided', { count: last.counts[out] ?? 0 })}
        title={title}
        roleId={last.roleId}
      />
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(300)} pointerEvents="none" style={styles.overlay}>
      <View style={{ transform: [{ scale }] }}>
        <Animated.View entering={ZoomIn.delay(120).duration(420)} style={styles.result}>
          <Glyph icon="scales" color={PINK} size={56} />
          <Text style={styles.resultTitle}>{title}</Text>
          <Text style={styles.resultSub}>{t('game.result.vampireStill')}</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  body: { flex: 1, flexDirection: 'row', gap: space.lg, minHeight: 0 },
  cands: {
    zIndex: 1,
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    alignContent: 'center',
  },
  cand: {
    width: '48%',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.6)',
    overflow: 'hidden',
  },
  candSelected: { borderColor: RED, backgroundColor: 'rgba(110,10,26,0.35)' },
  candMe: { opacity: 0.55 },
  bar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(200,16,46,0.22)',
  },
  candName: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: type.sm,
    color: colors.text.primary,
  },
  count: { fontFamily: fonts.bodySemi, fontSize: 13, color: PINK, fontVariant: ['tabular-nums'] },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2 },
  choiceName: {
    flex: 1,
    fontFamily: fonts.bodySemi,
    fontSize: type.md,
    color: colors.text.primary,
  },
  locked: { fontFamily: fonts.bodySemi, fontSize: type.xs, color: colors.success },
  muted: {
    fontFamily: fonts.body,
    fontSize: type.xs,
    color: colors.text.secondary,
    fontVariant: ['tabular-nums'],
  },
  error: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.danger },
  overlay: {
    position: 'absolute',
    // GameScreen'in iç boşluğunu ve güvenli alan (kamera çentiği) payını taşarak tüm ekranı karart.
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,6,12,0.6)',
  },
  result: {
    minWidth: 320,
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.bg.surface,
  },
  resultTitle: {
    fontFamily: fonts.display,
    fontSize: type.lg + 2,
    color: colors.text.primary,
    textAlign: 'center',
  },
  resultSub: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: PINK },
});
