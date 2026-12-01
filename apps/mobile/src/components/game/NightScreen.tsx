import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '../../net/api';
import { colors, fonts, space, type } from '../../theme/tokens';
import { Chip } from '../ui/Chip';
import { type GameProps, nameOf, seatPlayers } from './context';
import { ModeratorPanel } from './ModeratorPanel';
import { PhaseHeader } from './PhaseHeader';
import { PlayerTile, TileGrid, type TileState } from './PlayerTile';
import { SidePanel } from './SidePanel';

/**
 * NIGHT. Yan yana modda vampir ve köylü ekranı BİREBİR aynı görünür (renk, düzen, dokunma);
 * yalnızca küçük panel metni farklıdır — yandaki kişi ekrana bakarak rolü çıkaramasın.
 * Rengi rol belirten vurgular yalnızca Online modda gösterilir.
 */
export function NightScreen({ view, game }: GameProps) {
  const { t } = useTranslation();
  const me = game.me;
  const local = view.settings.environment === 'LOCAL';
  const isVampire = me.team === 'VAMPIRES';
  const isMod = me.kind === 'MODERATOR';
  const isDoctor = me.roleId === 'doctor';
  const isSeer = me.roleId === 'seer';
  const realAction = isVampire || isDoctor || isSeer;
  const canAct = me.kind === 'PLAYER' && me.alive && (realAction || game.settings.decoyNightTask);
  const myTarget = game.night?.myTarget ?? null;
  const blocked = game.night?.blocked ?? null;
  const seen = me.inspections ?? {};
  // Gözcünün bakışı kilitlenir: bu gece bir kez.
  const seerLocked = isSeer && myTarget !== null;
  const allyTargets = game.night?.allyTargets ?? {};
  const players = seatPlayers(view, game);
  const accent = colors.night.glow;

  const stateOf = (id: string, alive: boolean): TileState => {
    if (!alive) return 'dead';
    if (id === myTarget) return 'selected';
    if (id === me.id && !isDoctor) return 'me';
    if (isDoctor && id === blocked) return 'disabled';
    if (!local && isVampire && me.allies.includes(id)) return 'ally';
    return 'idle';
  };
  const tagOf = (id: string, alive: boolean): string | undefined => {
    if (!alive) return t('game.night.dead');
    if (isSeer && seen[id]) {
      return seen[id] === 'VAMPIRES' ? t('game.night.isVampire') : t('game.night.notVampire');
    }
    if (id === myTarget) {
      if (isVampire) return t('game.night.target');
      if (isDoctor) return t('game.night.protected');
      return t('game.night.marked');
    }
    if (isDoctor && id === blocked) return t('game.night.protectedLast');
    if (id === me.id) return t('game.night.you');
    if (!local && isVampire && me.allies.includes(id)) return t('game.night.ally');
    if (isMod) return t(`game.roles.${players.find((p) => p.id === id)?.roleId ?? 'villager'}`);
    return undefined;
  };
  const selectable = (id: string, alive: boolean) =>
    canAct &&
    alive &&
    !seerLocked &&
    (isDoctor ? id !== blocked : id !== me.id) &&
    !(isVampire && me.allies.includes(id));

  let hint = t('game.night.sleepHint');
  if (isVampire && me.alive) hint = t('game.night.vampireHint');
  else if (isDoctor && me.alive) hint = t('game.night.doctorHint');
  else if (isSeer && me.alive) hint = t('game.night.seerHint');
  else if (canAct) hint = t('game.night.decoyHint');
  else if (me.kind === 'PLAYER' && !me.alive) hint = t('game.night.ghostHint');

  return (
    <View style={styles.root}>
      <PhaseHeader
        icon="moon"
        title={t('game.night.title', { round: game.round })}
        subtitle={t('game.night.subtitle')}
        accent={accent}
        endsAt={game.phaseEndsAt}
        pausedMs={game.pausedRemainingMs}
        totalMs={view.settings.vv.timers.nightSec * 1000}
        right={
          !local && isVampire ? <Chip tone="blood" label={t('game.night.youAreVampire')} /> : null
        }
      />
      <View style={styles.body}>
        <TileGrid
          items={players}
          render={(p, size) => (
            <PlayerTile
              player={p}
              size={size}
              state={stateOf(p.id, p.alive)}
              tag={tagOf(p.id, p.alive)}
              onPress={selectable(p.id, p.alive) ? () => void api.nightAction(p.id) : undefined}
            />
          )}
        />
        {isMod ? (
          <ModeratorPanel view={view} game={game} />
        ) : (
          <SidePanel title={t('game.night.panel')}>
            <Text style={styles.hint}>{hint}</Text>
            {isVampire && me.alive && me.allies.length > 0 && (
              <View style={styles.allyList}>
                <Text style={styles.allyTitle}>{t('game.night.allyPicks')}</Text>
                {me.allies.map((id) => (
                  <View key={id} style={styles.allyRow}>
                    <Text style={styles.allyName}>{nameOf(view, id)}</Text>
                    <Text style={styles.allyPick}>
                      {allyTargets[id] ? nameOf(view, allyTargets[id]) : t('game.night.noPick')}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {isSeer && myTarget && seen[myTarget] && (
              <Text style={styles.result}>
                {t(
                  seen[myTarget] === 'VAMPIRES' ? 'game.night.seerVampire' : 'game.night.seerClean',
                  {
                    name: nameOf(view, myTarget),
                  },
                )}
              </Text>
            )}
            {canAct && (
              <Text style={styles.status}>
                {!myTarget
                  ? t('game.night.pick')
                  : isSeer
                    ? t('game.night.seerLocked')
                    : t('game.night.saved')}
              </Text>
            )}
          </SidePanel>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md },
  body: { flex: 1, flexDirection: 'row', gap: space.lg, minHeight: 0 },
  hint: {
    fontFamily: fonts.body,
    fontSize: type.xs + 1,
    lineHeight: 18,
    color: colors.text.secondary,
  },
  status: {
    marginTop: 'auto',
    fontFamily: fonts.bodyMedium,
    fontSize: type.xs,
    color: colors.night.glow,
  },
  result: {
    fontFamily: fonts.bodySemi,
    fontSize: type.sm,
    lineHeight: 20,
    color: colors.text.primary,
  },
  allyList: { gap: 6 },
  allyTitle: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.text.muted },
  allyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  allyName: { fontFamily: fonts.body, fontSize: 13, color: colors.text.primary },
  allyPick: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.night.glow },
});
