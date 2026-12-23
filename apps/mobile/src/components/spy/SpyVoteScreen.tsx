import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import type { PlayerId } from '@gece-yarisi/shared';
import type { SPY } from '@gece-yarisi/game-engine';
import { errorText } from '../../i18n/errors';
import { api } from '../../net/api';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { ChatOverlay } from '../../chat/ChatPanel';
import { Avatar } from '../Avatar';
import { formatClock, nameOf, seatPlayers, type SpyProps } from '../game/context';
import { BloodFlash } from '../game/effects';
import { PhaseHeader } from '../game/PhaseHeader';
import { SidePanel } from '../game/SidePanel';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { LocationList } from './LocationList';
import { SpyActions } from './SpyQuestioningScreen';

const RED = colors.blood.base;

/** VOTING (suçlama) / SPY_FINAL_VOTE (süre bitti) / VOTE_RESULT. */
export function SpyVoteScreen({ view, game }: SpyProps) {
  const { t } = useTranslation();
  const v = game.vote;
  const timers = view.settings.spy.timers;
  const players = seatPlayers(view, game);
  const [choice, setChoice] = useState<PlayerId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [peek, setPeek] = useState(false);
  const final = game.phase === 'SPY_FINAL_VOTE' || v?.kind === 'FINAL';

  useEffect(() => {
    setChoice(null);
    setError(null);
  }, [v?.id]);

  const candidates = v ? players.filter((p) => v.candidates.includes(p.id)) : [];
  const locked = v?.myBallot ?? null;
  const shown = locked ?? choice;

  async function lock(target: PlayerId | 'SKIP') {
    setBusy(true);
    setError(null);
    const res = await api.castVote(target);
    setBusy(false);
    if (res.ok) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else setError(errorText(res.error));
  }

  const paused =
    game.phase === 'VOTING' && game.questioningRemainingMs !== null
      ? t('spy.questioning.paused', { time: formatClock(game.questioningRemainingMs) })
      : null;

  return (
    <View style={styles.root}>
      <PhaseHeader
        icon="scales"
        title={final ? t('spy.vote.finalTitle') : t('spy.vote.accuseTitle')}
        subtitle={final ? t('spy.vote.finalRule') : t('spy.vote.accuseRule')}
        accent="#FF6B81"
        endsAt={game.phaseEndsAt}
        totalMs={
          (game.phase === 'VOTE_RESULT'
            ? timers.voteResultSec
            : final
              ? timers.finalVoteSec
              : timers.votingSec) * 1000
        }
        right={paused ? <Chip tone="spy" label={paused} /> : null}
      />
      <View style={styles.body}>
        <View style={styles.cands}>
          {candidates.map((p) => {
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
                accessibilityLabel={p.nickname}
                style={[styles.cand, selected && styles.candSelected, isMe && styles.candMe]}
              >
                <Avatar avatar={p.avatar} nickname={p.nickname} size={36} />
                <Text style={styles.candName} numberOfLines={1}>
                  {p.nickname}
                </Text>
              </Pressable>
            );
          })}
          <ChatOverlay />
        </View>
        <SidePanel
          title={t('game.voting.yourVote')}
          border="#4a1622"
          footer={
            <>
              {v?.canVote && (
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
                    disabled={!choice || busy}
                    onPress={() => choice && void lock(choice)}
                  />
                </>
              )}
              {/* Son oylamada ajanın son tahmin şansı — düğmeler herkeste aynı */}
              {game.phase === 'SPY_FINAL_VOTE' && (
                <SpyActions
                  game={game}
                  onPeek={setPeek}
                  onOpenList={() => setListOpen(true)}
                  showAccuse={false}
                />
              )}
            </>
          }
        >
          {v && (
            <>
              {shown ? (
                <Text style={styles.choice} numberOfLines={1}>
                  {shown === 'SKIP' ? t('game.voting.skip') : nameOf(view, shown)}
                </Text>
              ) : (
                <Text style={styles.muted}>{t('game.voting.none')}</Text>
              )}
              {locked && (
                <Text style={styles.locked}>
                  {locked === 'SKIP' ? t('game.voting.lockedSkip') : t('game.voting.locked')}
                </Text>
              )}
              {!v.canVote && !locked && (
                <Text style={styles.muted}>{t('game.voting.cantVote')}</Text>
              )}
              <Text style={styles.muted}>
                {t('spy.vote.progress', { voted: v.votedCount, total: v.eligibleCount })}
              </Text>
            </>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </SidePanel>
      </View>
      {game.phase === 'VOTE_RESULT' && <SpyVoteResult view={view} game={game} />}
      {peek && (
        <View pointerEvents="none" style={styles.overlay}>
          <Text style={styles.peekText}>
            {game.me.roleId === 'spy' ? t('spy.spyRole') : game.me.locationRole}
          </Text>
        </View>
      )}
      <LocationList
        visible={listOpen}
        onClose={() => setListOpen(false)}
        canGuess={game.me.canGuess}
      />
    </View>
  );
}

function SpyVoteResult({ view, game }: SpyProps) {
  const { t } = useTranslation();
  const last = [...game.log]
    .reverse()
    .find((l): l is Extract<SPY.SpyLogRecord, { type: 'VOTE_RESULT' }> => l.type === 'VOTE_RESULT');
  const accused = last?.accused ?? null;
  const rp = view.players.find((p) => p.id === accused);
  const caughtSoFar = game.players.filter((p) => p.caught).length;
  useEffect(() => {
    void Haptics.impactAsync(
      accused ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
    );
  }, [accused]);
  if (!last) return null;
  const title = accused
    ? t(last.wasSpy ? 'spy.result.caught' : 'spy.result.wrong', { name: nameOf(view, accused) })
    : t('spy.result.noMajority');
  const stillOne = last.wasSpy && last.kind === 'ACCUSE' && caughtSoFar < game.settings.spyCount;
  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.overlay}>
      {accused && <BloodFlash />}
      <Animated.View
        entering={ZoomIn.delay(120).duration(420)}
        style={[styles.result, last.wasSpy ? styles.resultSpy : accused && styles.resultWrong]}
      >
        {rp && <Avatar avatar={rp.avatar} nickname={rp.nickname} size={64} />}
        <Text style={styles.resultTitle}>{title}</Text>
        {stillOne && <Text style={styles.resultSub}>{t('spy.result.stillOne')}</Text>}
      </Animated.View>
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
  },
  candSelected: { borderColor: RED, backgroundColor: 'rgba(110,10,26,0.35)' },
  candMe: { opacity: 0.55 },
  candName: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: type.sm,
    color: colors.text.primary,
  },
  choice: { fontFamily: fonts.bodySemi, fontSize: type.md, color: colors.text.primary },
  locked: { fontFamily: fonts.bodySemi, fontSize: type.xs, color: colors.success },
  muted: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.secondary },
  error: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.danger },
  overlay: {
    position: 'absolute',
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,6,12,0.6)',
  },
  peekText: { fontFamily: fonts.display, fontSize: type.xl, color: colors.spy.glow },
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
  resultSpy: { borderColor: colors.spy.accent, backgroundColor: colors.spy.bg },
  resultWrong: { borderColor: RED, backgroundColor: '#2A0710' },
  resultTitle: {
    fontFamily: fonts.display,
    fontSize: type.lg + 2,
    color: colors.text.primary,
    textAlign: 'center',
  },
  resultSub: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.spy.glow },
});
