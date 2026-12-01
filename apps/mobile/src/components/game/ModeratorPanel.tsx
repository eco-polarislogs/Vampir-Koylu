import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { VV } from '@gece-yarisi/game-engine';
import { errorText } from '../../i18n/errors';
import { api, type ApiResult } from '../../net/api';
import { colors, fonts, HIT, radius, space } from '../../theme/tokens';
import { Button } from '../ui/Button';
import { type GameProps, nameOf, seatPlayers } from './context';
import { SidePanel } from './SidePanel';

/** "İlerlet" komutunun faza göre anlamı. Tartışmada "Oylamayı aç" ayrı buton olduğu için yok. */
const ADVANCE_LABEL: Partial<Record<VV.VVPlayerView['phase'], string>> = {
  ROLE_REVEAL: 'game.mod.toNight',
  NIGHT: 'game.mod.toMorning',
  DAY_ANNOUNCE: 'game.mod.toDiscussion',
  VOTING: 'game.mod.endVote',
  VOTE_RESULT: 'game.mod.toNight',
  HUNTER_SHOT: 'game.mod.skipShot',
};

async function run(p: Promise<ApiResult>) {
  const res = await p;
  if (!res.ok) Alert.alert(errorText(res.error));
}

/** Faz komutları: ilerlet / oylamayı aç / duraklat-sürdür / +30 sn. Rol açılışında da kullanılır. */
export function ModeratorControls({ game }: Pick<GameProps, 'game'>) {
  const { t } = useTranslation();
  const advance = ADVANCE_LABEL[game.phase];
  const paused = game.pausedRemainingMs !== null;
  const timed = game.phaseEndsAt !== null;
  return (
    <>
      {game.phase === 'DAY_DISCUSSION' && (
        <Button
          label={t('game.mod.openVote')}
          accent={colors.day.accent}
          onPress={() => void run(api.modOpenVote())}
        />
      )}
      {advance && <Button label={t(advance)} onPress={() => void run(api.modAdvance())} />}
      {timed && (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label={paused ? t('game.mod.resume') : t('game.mod.pause')}
              variant="secondary"
              onPress={() => void run(paused ? api.modResume() : api.modPause())}
            />
          </View>
          <View style={styles.extend}>
            <Button
              label={t('game.mod.extend')}
              variant="secondary"
              onPress={() => void run(api.modExtend(30))}
            />
          </View>
        </View>
      )}
    </>
  );
}

/** Oyuncu-moderatörün paneli: canlı gece seçimleri / oylar, oyuncu atma ve faz komutları. */
export function ModeratorPanel({ view, game }: GameProps) {
  const { t } = useTranslation();
  const [kicking, setKicking] = useState(false);
  const mod = game.moderator;
  const entries =
    game.phase === 'NIGHT'
      ? Object.entries(mod?.nightVotes ?? {})
      : Object.entries(mod?.ballots ?? {});
  // Gece: doktorun koruması ve gözcünün baktığı kişi de moderatöre görünür.
  const roleLines =
    game.phase === 'NIGHT'
      ? [
          ...Object.entries(mod?.protects ?? {}).map(([from, to]) => ({
            key: `p${from}`,
            label: t('game.mod.protects', { name: nameOf(view, from) }),
            to,
          })),
          ...Object.entries(mod?.inspections ?? {}).map(([from, to]) => ({
            key: `i${from}`,
            label: t('game.mod.inspects', { name: nameOf(view, from) }),
            to,
          })),
        ]
      : [];
  const kickable = seatPlayers(view, game).filter((p) => !p.left);

  function confirmKick(id: string, name: string) {
    Alert.alert(t('game.mod.kickTitle', { name }), t('game.mod.kickBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('game.mod.kick'),
        style: 'destructive',
        onPress: () => {
          setKicking(false);
          void run(api.kick(id));
        },
      },
    ]);
  }

  return (
    <SidePanel
      title={t('game.mod.panel')}
      border="rgba(124,92,255,0.5)"
      footer={kicking ? undefined : <ModeratorControls game={game} />}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {kicking ? (
          <>
            <Text style={styles.sub}>{t('game.mod.kickPick')}</Text>
            {kickable.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={t('game.mod.kickTitle', { name: p.nickname })}
                onPress={() => confirmKick(p.id, p.nickname)}
                style={({ pressed }) => [styles.kickRow, pressed && styles.kickPressed]}
              >
                <Text style={styles.from}>{p.nickname}</Text>
                {!p.connected && <Text style={styles.offline}>{t('game.mod.offline')}</Text>}
              </Pressable>
            ))}
          </>
        ) : (
          <>
            {entries.length > 0 && (
              <Text style={styles.sub}>
                {game.phase === 'NIGHT' ? t('game.mod.nightVotes') : t('game.mod.ballots')}
              </Text>
            )}
            {entries.map(([from, to]) => (
              <View key={from} style={styles.line}>
                <Text style={styles.from}>{nameOf(view, from)}</Text>
                <Text style={styles.to}>
                  {to === 'SKIP' ? t('game.voting.skip') : nameOf(view, to)}
                </Text>
              </View>
            ))}
            {roleLines.map((l) => (
              <View key={l.key} style={styles.line}>
                <Text style={styles.from}>{l.label}</Text>
                <Text style={styles.to}>{nameOf(view, l.to)}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        onPress={() => setKicking((k) => !k)}
        style={styles.kickToggle}
        hitSlop={8}
      >
        <Text style={styles.kickToggleText}>
          {kicking ? t('common.cancel') : t('game.mod.kickOpen')}
        </Text>
      </Pressable>
    </SidePanel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  // +30 sn dar ve sabit: ana komut kalan genişliği alır.
  extend: { width: 92 },
  scroll: { gap: 4 },
  sub: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.text.muted },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  from: { fontFamily: fonts.body, fontSize: 13, color: colors.text.primary },
  to: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.night.glow },
  kickRow: {
    minHeight: HIT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    borderRadius: radius.md - 4,
    borderWidth: 1,
    borderColor: 'rgba(200,16,46,0.35)',
  },
  kickPressed: { backgroundColor: 'rgba(200,16,46,0.15)' },
  offline: { fontFamily: fonts.body, fontSize: 11, color: colors.text.muted },
  kickToggle: { alignSelf: 'flex-start', paddingVertical: 2 },
  kickToggleText: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    color: '#FF8A9B',
    textDecorationLine: 'underline',
  },
});
