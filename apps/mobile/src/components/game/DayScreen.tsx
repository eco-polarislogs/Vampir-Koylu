import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { api } from '../../net/api';
import { colors, fonts, HIT, radius, space, type } from '../../theme/tokens';
import { Button } from '../ui/Button';
import { type GameProps, nameOf, seatPlayers, useRemaining } from './context';
import { historyLines } from './history';
import { useSceneScale } from './cinema';
import { useAfterTransitionDelay } from './effects';
import { FallScene } from './FallScene';
import { ModeratorPanel } from './ModeratorPanel';
import { PhaseHeader } from './PhaseHeader';
import { ProposalBanner } from './ProposalBanner';
import { PlayerTile, TileGrid } from './PlayerTile';
import { RoleGlyph, roleTone } from './RoleCard';
import { SidePanel } from './SidePanel';

/** DAY_ANNOUNCE + DAY_DISCUSSION: ölüm duyurusu, tartışma, geçmiş, oylama önerisi. */
export function DayScreen({ view, game }: GameProps) {
  const { t } = useTranslation();
  const me = game.me;
  const players = seatPlayers(view, game);
  const alive = players.filter((p) => p.alive).length;
  const victim = game.lastNightVictim;
  const announcing = game.phase === 'DAY_ANNOUNCE';
  const [peek, setPeek] = useState(false);
  const isMod = me.kind === 'MODERATOR';
  const timers = view.settings.vv.timers;

  return (
    <View style={styles.root}>
      <PhaseHeader
        icon="sun"
        title={t('game.day.title', { round: game.round })}
        subtitle={
          announcing
            ? t('game.day.subtitleAnnounce')
            : t('game.day.subtitleDiscussion', { count: alive })
        }
        accent={colors.day.accent}
        onLight
        endsAt={game.phaseEndsAt}
        pausedMs={game.pausedRemainingMs}
        totalMs={(announcing ? timers.announceSec : timers.discussionSec) * 1000}
        right={
          !announcing ? (
            <View style={styles.deathChip}>
              <Text style={styles.deathText} numberOfLines={1}>
                {victim
                  ? t('game.day.killed', { name: nameOf(view, victim) })
                  : t('game.day.noKill')}
              </Text>
            </View>
          ) : null
        }
      />
      {me.kind === 'PLAYER' && !me.alive && (
        <Text style={styles.ghost}>{t('game.day.ghostBanner')}</Text>
      )}
      <View style={styles.body}>
        <TileGrid
          items={players}
          render={(p, size) => (
            <PlayerTile
              player={p}
              size={size}
              accent={colors.day.accent}
              state={!p.alive ? 'dead' : p.id === me.id ? 'me' : 'idle'}
              tag={
                !p.alive
                  ? p.left
                    ? t('game.day.left')
                    : `${t('game.day.ghost')}${p.roleId ? ` · ${t(`game.roles.${p.roleId}`)}` : ''}`
                  : isMod && p.roleId
                    ? t(`game.roles.${p.roleId}`)
                    : undefined
              }
            />
          )}
        />
        {isMod ? (
          <ModeratorPanel view={view} game={game} />
        ) : (
          <SidePanel
            title={t('game.day.history')}
            border="#3a2e1c"
            footer={<DayActions {...{ view, game }} onPeek={setPeek} />}
          >
            <History {...{ view, game }} />
          </SidePanel>
        )}
      </View>

      {game.proposal && game.phase === 'DAY_DISCUSSION' && (
        <ProposalBanner
          view={view}
          proposal={game.proposal}
          canRespond={me.kind === 'PLAYER' && me.alive}
          totalMs={timers.proposalSec * 1000}
        />
      )}
      {announcing && <Announcement {...{ view, game }} />}
      {peek && <RolePeek {...{ view, game }} />}
    </View>
  );
}

function History({ view, game }: GameProps) {
  const { t } = useTranslation();
  const lines = historyLines(view, game.log);
  if (!lines.length) return <Text style={styles.empty}>{t('game.day.emptyHistory')}</Text>;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.history}>
      {lines.map((l) => (
        <View key={l.key} style={styles.historyRow}>
          <Text
            style={[
              styles.historyLabel,
              { color: l.kind === 'night' ? colors.night.glow : colors.day.accent },
            ]}
          >
            {l.label}
          </Text>
          <Text style={styles.historyText}>
            {l.text}
            {l.detail ? <Text style={styles.historyDetail}> · {l.detail}</Text> : null}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

function DayActions({ game, onPeek }: GameProps & { onPeek: (v: boolean) => void }) {
  const { t } = useTranslation();
  const me = game.me;
  const cooldownMs =
    useRemaining(game.proposalCooldownUntil > 0 ? game.proposalCooldownUntil : null) ?? 0;
  const canPropose =
    game.phase === 'DAY_DISCUSSION' &&
    me.kind === 'PLAYER' &&
    me.alive &&
    !game.proposal &&
    cooldownMs <= 0;
  return (
    <View style={styles.actions}>
      {me.kind === 'PLAYER' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('game.day.myRole')}
          accessibilityHint={t('game.day.myRoleHint')}
          onPressIn={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onPeek(true);
          }}
          onPressOut={() => onPeek(false)}
          style={({ pressed }) => [styles.peekBtn, pressed && styles.peekPressed]}
        >
          <Text style={styles.peekText}>{t('game.day.myRole')}</Text>
        </Pressable>
      )}
      {me.kind === 'PLAYER' && me.alive && (
        <View style={styles.flex}>
          <Button
            label={
              cooldownMs > 0
                ? t('game.day.cooldown', { sec: Math.ceil(cooldownMs / 1000) })
                : t('game.day.propose')
            }
            accent={colors.day.accent}
            disabled={!canPropose}
            onPress={() => void api.proposeVote()}
          />
        </View>
      )}
    </View>
  );
}

/** Sabah duyurusu: kurban kartı ya da "kimse ölmedi". */
export function Announcement({ view, game }: GameProps) {
  const { t } = useTranslation();
  const scale = useSceneScale();
  const victim = game.lastNightVictim;
  const seat = game.players.find((p) => p.id === victim);
  const rp = view.players.find((p) => p.id === victim);
  // Gözcü gecenin son hamlesini yaptıysa gece anında biter: bakışının sonucunu sabah da göster.
  const vision = [...game.log]
    .reverse()
    .find(
      (l): l is Extract<typeof l, { type: 'INSPECT' }> =>
        l.type === 'INSPECT' && l.round === game.round,
    );
  // Sabah her zaman geceden geçişle gelir: kart, sinematik bitince açılır.
  const delay = useAfterTransitionDelay();
  useEffect(() => {
    const id = setTimeout(() => {
      void Haptics.impactAsync(
        victim ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
      );
    }, delay);
    return () => clearTimeout(id);
  }, [victim, delay]);
  const visionCard = vision && (
    <Animated.View
      entering={FadeIn.delay(delay + 900).duration(400)}
      style={[styles.vision, vision.team === 'VAMPIRES' && styles.visionVamp]}
    >
      <RoleGlyph roleId="seer" size={22} />
      <Text style={styles.visionText}>
        {t(vision.team === 'VAMPIRES' ? 'game.night.seerVampire' : 'game.night.seerClean', {
          name: nameOf(view, vision.target),
        })}
      </Text>
    </Animated.View>
  );
  if (victim && rp) {
    return (
      <FallScene
        kind="claw"
        player={rp}
        caption={t('game.day.foundCaption')}
        title={t('game.day.killed', { name: rp.nickname })}
        roleId={seat?.roleId}
        delay={delay}
        extra={visionCard}
      />
    );
  }
  return (
    <Animated.View
      // Salt gösterim: moderatörün paneline (Duraklat vb.) dokunulabilsin.
      pointerEvents="none"
      entering={FadeIn.delay(delay).duration(400)}
      exiting={FadeOut.duration(300)}
      style={styles.overlay}
    >
      <View style={{ transform: [{ scale }] }}>
        <Animated.View
          entering={ZoomIn.delay(delay + 150).duration(450)}
          style={[styles.announce, styles.announceSafe]}
        >
          <Svg width={64} height={64} viewBox="0 0 64 64">
            <Path d="M32 4l22 8v17c0 15-9 26-22 31C19 55 10 44 10 29V12z" fill="#2FBF8A" />
            <Path
              d="M21 32l8 8 15-17"
              stroke="#F4FFF9"
              strokeWidth={6}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
          <Text style={styles.announceTitle}>{t('game.day.noKill')}</Text>
          <Text style={styles.announceSub}>{t('game.day.noKillSub')}</Text>
          {visionCard}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** "Rolüm" basılı tutulurken küçük rol kartı (yan yana modda gizlice bakmak için). */
function RolePeek({ view, game }: GameProps) {
  const { t } = useTranslation();
  const roleId = game.me.roleId;
  const tone = roleTone(roleId);
  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={[styles.peekCard, { borderColor: tone.border, backgroundColor: tone.grad[1] }]}>
        <RoleGlyph roleId={roleId} size={56} />
        <Text style={styles.peekRole}>{roleId ? t(`game.roles.${roleId}`) : ''}</Text>
        {game.me.allies.length > 0 && (
          <Text style={[styles.peekAllies, { color: tone.fg }]}>
            {t('game.allies')}: {game.me.allies.map((id) => nameOf(view, id)).join(', ')}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  body: { flex: 1, flexDirection: 'row', gap: space.lg, minHeight: 0 },
  flex: { flex: 1 },
  deathChip: {
    maxWidth: 260,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.md - 2,
    backgroundColor: 'rgba(110,10,26,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,138,155,0.5)',
  },
  deathText: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: '#F2D5DA' },
  ghost: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    color: '#3B2412',
    textAlign: 'center',
  },
  empty: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted },
  history: { gap: space.sm },
  historyRow: { flexDirection: 'row', gap: space.sm },
  historyLabel: { width: 52, fontFamily: fonts.bodySemi, fontSize: type.xs },
  historyText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: type.xs,
    color: colors.text.primary,
    lineHeight: 17,
  },
  historyDetail: { color: colors.text.secondary },
  actions: { flexDirection: 'row', gap: space.sm },
  peekBtn: {
    minHeight: HIT + 8,
    paddingHorizontal: space.sm + 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.strong,
    justifyContent: 'center',
  },
  peekPressed: { backgroundColor: colors.bg.elevated },
  peekText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text.primary },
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
    borderColor: colors.day.accent,
    shadowColor: colors.day.accent,
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  bannerText: { flex: 1, gap: 4 },
  bannerTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text.primary },
  bannerSub: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.secondary },
  bannerTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border.subtle,
    overflow: 'hidden',
  },
  bannerFill: { height: '100%', backgroundColor: colors.day.accent },
  bannerBtns: { flexDirection: 'row', gap: space.sm, width: 220 },
  overlay: {
    position: 'absolute',
    // GameScreen'in iç boşluğunu ve güvenli alan (kamera çentiği) payını taşarak tüm ekranı karart.
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,6,12,0.55)',
  },
  announce: {
    minWidth: 320,
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.day.accent,
  },
  announceSafe: { borderColor: '#2FBF8A', backgroundColor: '#0B2A20' },
  announceTitle: {
    fontFamily: fonts.display,
    fontSize: type.lg + 2,
    color: colors.text.primary,
    textAlign: 'center',
  },
  vision: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(182,156,255,0.55)',
    backgroundColor: 'rgba(60,40,110,0.55)',
  },
  visionVamp: { borderColor: '#FF8A9B', backgroundColor: 'rgba(110,10,26,0.7)' },
  visionText: { fontFamily: fonts.bodySemi, fontSize: type.sm, color: colors.text.primary },
  announceSub: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: '#A9EBD0' },
  peekCard: {
    width: 200,
    alignItems: 'center',
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  peekRole: { fontFamily: fonts.display, fontSize: type.xl - 4, color: colors.text.primary },
  peekAllies: { fontFamily: fonts.bodyMedium, fontSize: type.xs, textAlign: 'center' },
});
