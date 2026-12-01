import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import type { PlayerId } from '@gece-yarisi/shared';
import { errorText } from '../../i18n/errors';
import { api } from '../../net/api';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { Button } from '../ui/Button';
import { type GameProps, nameOf, seatPlayers, useArmed } from './context';
import { ModeratorPanel } from './ModeratorPanel';
import { PhaseHeader } from './PhaseHeader';
import { PlayerTile, TileGrid } from './PlayerTile';
import { ROLE_ACCENT, RoleGlyph } from './RoleCard';
import { SidePanel } from './SidePanel';

const ACCENT = ROLE_ACCENT.hunter;

/** HUNTER_SHOT: ölen avcı yanında birini götürür; diğerleri bekler, sonra sonucu görür. */
export function HunterScreen({ view, game }: GameProps) {
  const { t } = useTranslation();
  const h = game.hunter;
  const players = seatPlayers(view, game);
  const [choice, setChoice] = useState<PlayerId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Avcının ekranı açılır açılmaz kazara ateş etmesin.
  const armed = useArmed();
  const isMod = game.me.kind === 'MODERATOR';
  if (!h) return null;
  const hunterName = nameOf(view, h.id);

  async function shoot() {
    if (!choice) return;
    setBusy(true);
    setError(null);
    const res = await api.hunterShoot(choice);
    setBusy(false);
    if (res.ok) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else setError(errorText(res.error));
  }

  return (
    <View style={styles.root}>
      <PhaseHeader
        icon="target"
        title={t('game.hunter.title')}
        subtitle={t('game.hunter.subtitle', { name: hunterName })}
        accent={ACCENT}
        endsAt={game.phaseEndsAt}
        pausedMs={game.pausedRemainingMs}
        totalMs={(h.shot ? 4 : view.settings.vv.timers.hunterSec) * 1000}
      />
      <View style={styles.body}>
        <TileGrid
          items={players}
          render={(p, size) => (
            <PlayerTile
              player={p}
              size={size}
              accent={ACCENT}
              state={!p.alive ? 'dead' : p.id === choice ? 'selected' : 'idle'}
              tag={
                p.id === h.id ? t('game.roles.hunter') : !p.alive ? t('game.night.dead') : undefined
              }
              onPress={
                h.canShoot && p.alive && p.id !== h.id && !busy
                  ? () => {
                      void Haptics.selectionAsync();
                      setChoice(p.id);
                    }
                  : undefined
              }
            />
          )}
        />
        {isMod ? (
          <ModeratorPanel view={view} game={game} />
        ) : (
          <SidePanel
            title={t('game.hunter.panel')}
            border="rgba(251,146,60,0.45)"
            footer={
              h.canShoot ? (
                <Button
                  label={
                    choice
                      ? t('game.hunter.shoot', { name: nameOf(view, choice) })
                      : t('game.hunter.pick')
                  }
                  accent={ACCENT}
                  disabled={!choice || busy || !armed}
                  onPress={() => void shoot()}
                />
              ) : undefined
            }
          >
            <View style={styles.glyph}>
              <RoleGlyph roleId="hunter" size={56} />
            </View>
            <Text style={styles.hint}>
              {h.canShoot
                ? t('game.hunter.youHint')
                : t('game.hunter.waitHint', { name: hunterName })}
            </Text>
            {error && <Text style={styles.error}>{error}</Text>}
          </SidePanel>
        )}
      </View>
      {h.shot && <ShotResult {...{ view, game }} />}
    </View>
  );
}

function ShotResult({ view, game }: GameProps) {
  const { t } = useTranslation();
  const h = game.hunter!;
  const victim = view.players.find((p) => p.id === h.shot);
  const seat = game.players.find((p) => p.id === h.shot);
  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  }, []);
  if (!victim) return null;
  return (
    <Animated.View entering={FadeIn.duration(300)} pointerEvents="none" style={styles.overlay}>
      <Animated.View entering={ZoomIn.delay(100).duration(400)} style={styles.card}>
        <Avatar avatar={victim.avatar} nickname={victim.nickname} size={72} />
        <Text style={styles.cardTitle}>
          {t('game.hunter.result', { hunter: nameOf(view, h.id), name: victim.nickname })}
        </Text>
        {seat?.roleId && (
          <Text style={styles.cardSub}>
            {t('game.day.killedRole', { role: t(`game.roles.${seat.roleId}`) })}
          </Text>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  body: { flex: 1, flexDirection: 'row', gap: space.lg, minHeight: 0 },
  glyph: { alignItems: 'center', paddingVertical: space.sm },
  hint: {
    fontFamily: fonts.body,
    fontSize: type.xs + 1,
    lineHeight: 18,
    color: colors.text.secondary,
  },
  error: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: '#FF8A9B' },
  overlay: {
    position: 'absolute',
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,6,12,0.55)',
  },
  card: {
    minWidth: 320,
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: '#24120A',
    borderWidth: 1,
    borderColor: ACCENT,
  },
  cardTitle: {
    fontFamily: fonts.display,
    fontSize: type.lg + 2,
    color: colors.text.primary,
    textAlign: 'center',
  },
  cardSub: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: '#FDC08F' },
});
