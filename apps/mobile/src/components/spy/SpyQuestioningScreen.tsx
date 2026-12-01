import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { SPY } from '@gece-yarisi/game-engine';
import i18n from '../../i18n';
import { api } from '../../net/api';
import { colors, fonts, HIT, radius, space, type } from '../../theme/tokens';
import { nameOf, seatPlayers, useArmed, useRemaining, type SpyProps } from '../game/context';
import { PhaseHeader } from '../game/PhaseHeader';
import { PlayerTile, TileGrid } from '../game/PlayerTile';
import { ProposalBanner } from '../game/ProposalBanner';
import { SidePanel } from '../game/SidePanel';
import { Button } from '../ui/Button';
import { LocationList } from './LocationList';
import { SpyCardFront } from './SpyCardFront';

/**
 * SPY_QUESTIONING. Ekran ajanda ve sakinde BİREBİR aynıdır: herkesin "Kartım" (basılı tut)
 * ve "Mekân listesi" düğmesi var; tahmin hakkı yalnızca ajanın açtığı listede görünür.
 */
export function SpyQuestioningScreen({ view, game }: SpyProps) {
  const { t } = useTranslation();
  const me = game.me;
  const players = seatPlayers(view, game);
  const timers = view.settings.spy.timers;
  const [peek, setPeek] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const inPlay = players.filter((p) => p.alive).length;

  return (
    <View style={styles.root}>
      <PhaseHeader
        icon="spy"
        title={t('spy.questioning.title')}
        subtitle={t('spy.questioning.subtitle', {
          name: nameOf(view, game.firstAsker),
          count: inPlay,
        })}
        accent={colors.spy.accent}
        endsAt={game.phaseEndsAt}
        totalMs={timers.questioningSec * 1000}
      />
      <View style={styles.body}>
        <TileGrid
          items={players}
          render={(p, size) => (
            <PlayerTile
              player={p}
              size={size}
              accent={colors.spy.accent}
              state={!p.active || p.caught ? 'dead' : p.id === me.id ? 'me' : 'idle'}
              tag={
                p.caught
                  ? t('spy.questioning.caught')
                  : !p.active
                    ? t('spy.questioning.left')
                    : p.id === game.firstAsker
                      ? t('spy.questioning.firstAsker')
                      : undefined
              }
            />
          )}
        />
        <SidePanel
          title={t('spy.questioning.panel')}
          border="rgba(45,212,191,0.35)"
          footer={<SpyActions game={game} onPeek={setPeek} onOpenList={() => setListOpen(true)} />}
        >
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.panelBody}>
            <Text style={styles.hint}>{t('spy.questioning.hint')}</Text>
            {spyHistory(view, game).map((line) => (
              <Text key={line.key} style={styles.history}>
                {line.text}
              </Text>
            ))}
          </ScrollView>
        </SidePanel>
      </View>

      {game.proposal && (
        <ProposalBanner
          view={view}
          proposal={game.proposal}
          canRespond={me.alive}
          totalMs={timers.proposalSec * 1000}
          accent={colors.spy.accent}
          title={t('spy.questioning.proposalBy', { name: nameOf(view, game.proposal.proposedBy) })}
        />
      )}
      {peek && (
        <View pointerEvents="none" style={styles.overlay}>
          <View style={styles.peekCard}>
            <SpyCardFront
              compact
              roleId={me.roleId}
              locationId={me.locationId}
              locationRole={me.locationRole}
            />
          </View>
        </View>
      )}
      <LocationList visible={listOpen} onClose={() => setListOpen(false)} canGuess={me.canGuess} />
    </View>
  );
}

/** Kartım (basılı tut) + Mekân listesi + Suçlama Başlat — herkeste aynı düğmeler. */
export function SpyActions({
  game,
  onPeek,
  onOpenList,
  showAccuse = true,
}: {
  game: SPY.SpyPlayerView;
  onPeek: (v: boolean) => void;
  onOpenList: () => void;
  showAccuse?: boolean;
}) {
  const { t } = useTranslation();
  const me = game.me;
  const cooldownMs =
    useRemaining(game.proposalCooldownUntil > 0 ? game.proposalCooldownUntil : null) ?? 0;
  const armed = useArmed();
  const canPropose =
    armed && game.phase === 'SPY_QUESTIONING' && me.alive && !game.proposal && cooldownMs <= 0;
  return (
    <View style={styles.actions}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('spy.questioning.myCard')}
          accessibilityHint={t('spy.questioning.myCardHint')}
          onPressIn={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onPeek(true);
          }}
          onPressOut={() => onPeek(false)}
          style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
        >
          <Text style={styles.ghostText}>{t('spy.questioning.myCard')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenList}
          style={({ pressed }) => [styles.ghostBtn, styles.flex, pressed && styles.pressed]}
        >
          <Text style={styles.ghostText}>{t('spy.questioning.locations')}</Text>
        </Pressable>
      </View>
      {showAccuse && me.alive && (
        <Button
          label={
            cooldownMs > 0
              ? t('game.day.cooldown', { sec: Math.ceil(cooldownMs / 1000) })
              : t('spy.questioning.accuse')
          }
          accent={colors.spy.accent}
          disabled={!canPropose}
          onPress={() => void api.proposeVote()}
        />
      )}
    </View>
  );
}

/** Ajan kaydı → okunur satırlar (en yeni üstte). */
export function spyHistory(view: SpyProps['view'], game: SPY.SpyPlayerView) {
  const out: { key: string; text: string }[] = [];
  const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o ?? {}) as string;
  for (const l of game.log) {
    if (l.type === 'VOTE_RESULT') {
      out.push({
        key: String(l.seq),
        text: l.accused
          ? t('spy.history.accuse', {
              name: nameOf(view, l.accused),
              result: t(l.wasSpy ? 'spy.history.spy' : 'spy.history.notSpy'),
            })
          : t('spy.history.noMajority'),
      });
    } else if (l.type === 'SPY_GUESS') {
      out.push({
        key: String(l.seq),
        text: t('spy.history.guess', {
          name: nameOf(view, l.spy),
          place: SPY.locationById(l.locationId)?.name,
          result: t(l.correct ? 'spy.history.correct' : 'spy.history.wrong'),
        }),
      });
    }
  }
  return out.reverse();
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  body: { flex: 1, flexDirection: 'row', gap: space.lg, minHeight: 0 },
  panelBody: { gap: space.sm },
  hint: {
    fontFamily: fonts.body,
    fontSize: type.xs + 1,
    lineHeight: 18,
    color: colors.text.secondary,
  },
  history: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.spy.glow },
  actions: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  ghostBtn: {
    minHeight: HIT,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.strong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: { backgroundColor: colors.bg.elevated },
  ghostText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text.primary },
  overlay: {
    position: 'absolute',
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(3,10,10,0.6)',
  },
  peekCard: {
    width: 220,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.spy.accent,
    backgroundColor: colors.spy.bg,
  },
});
