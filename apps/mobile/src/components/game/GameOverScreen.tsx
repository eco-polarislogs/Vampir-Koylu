import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '../../net/api';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { Button } from '../ui/Button';
import { type GameProps, nameOf, seatPlayers } from './context';
import { Bats, Confetti } from './cinema';
import { Embers } from './effects';
import { ChatButton } from '../../chat/ChatButton';
import { ChatOverlay } from '../../chat/ChatPanel';
import { ReactionBubble, ReactionButton } from './Reactions';

/** GAME_OVER: kazanan, açılan roller, kısa istatistik, Tekrar Oyna / Ana Menü. */
export function GameOverScreen({ view, game }: GameProps) {
  const { t } = useTranslation();
  const vampiresWon = game.winner === 'VAMPIRES';
  const jesterWon = game.winner === 'JESTER';
  const accent = vampiresWon ? '#FF6B81' : jesterWon ? '#F25CC3' : colors.day.accent;
  const players = seatPlayers(view, game);
  // Kalabalık oda: kartlar yatık ve küçük, 16 kişi + istatistikler küçük telefona sığsın.
  const dense = players.length > 8;
  const amHost = view.hostId === view.me;

  // İstatistikler log'dan: ilk ölen, toplamda en çok oy alan.
  const firstDeath = game.log.find(
    (l) => l.type === 'NIGHT_KILL' || (l.type === 'VOTE_RESULT' && l.eliminated),
  );
  const firstId =
    firstDeath?.type === 'NIGHT_KILL'
      ? firstDeath.victim
      : firstDeath?.type === 'VOTE_RESULT'
        ? firstDeath.eliminated
        : null;
  const votes: Record<string, number> = {};
  for (const l of game.log) {
    if (l.type !== 'VOTE_RESULT') continue;
    for (const [id, c] of Object.entries(l.counts)) votes[id] = (votes[id] ?? 0) + c;
  }
  const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  const survivors = players.filter((p) => p.alive).length;

  return (
    <View style={styles.root}>
      <Embers color={vampiresWon ? '#FF6B81' : jesterWon ? '#FFB3E6' : colors.day.glow} />
      {vampiresWon && <Bats count={7} delay={2600} spread={5000} color="#1B0710" />}
      {jesterWon && <Confetti delay={2200} />}
      <View style={styles.left}>
        <Text style={[styles.caption, { color: accent }]}>
          {t('game.over.rounds', { count: game.round })}
        </Text>
        <Text style={[styles.title, { textShadowColor: accent }]} accessibilityRole="header">
          {game.winner ? t(`game.over.${game.winner}`) : ''}
        </Text>
        <Text style={styles.body}>
          {t(
            `game.over.${vampiresWon ? 'vampiresBody' : jesterWon ? 'jesterBody' : 'villageBody'}`,
          )}
        </Text>
        <View style={styles.buttons}>
          <View style={styles.flex}>
            {view.show ? (
              <Button
                label={t(view.show.again ? 'show.againDone' : 'show.again')}
                accent={accent}
                disabled={view.show.again}
                onPress={() => void api.showAgain()}
              />
            ) : amHost ? (
              <Button
                label={t('game.over.playAgain')}
                accent={accent}
                onPress={() => void api.returnToLobby()}
              />
            ) : (
              <Text style={styles.wait}>{t('game.over.waitingHost')}</Text>
            )}
          </View>
          <Button
            label={t('game.over.menu')}
            variant="secondary"
            onPress={() => void api.leaveRoom()}
          />
        </View>
        <View style={styles.talk}>
          <ChatButton />
          <ReactionButton />
        </View>
      </View>

      <View style={styles.right}>
        <Text style={styles.section}>{t('game.over.roles')}</Text>
        <View style={[styles.grid, dense && { gap: 5 }]}>
          {players.map((p) => {
            const vamp = p.roleId === 'vampire';
            const jester = p.roleId === 'jester';
            return (
              <View
                key={p.id}
                style={[
                  styles.card,
                  vamp && styles.cardVamp,
                  jester && styles.cardJester,
                  dense && styles.cardDense,
                ]}
              >
                <Avatar
                  avatar={p.avatar}
                  nickname={p.nickname}
                  size={dense ? 24 : 30}
                  dimmed={!p.alive}
                />
                <View style={dense ? styles.textDense : styles.textCol}>
                  <Text
                    style={[
                      styles.name,
                      dense && styles.nameDense,
                      dense && !p.alive && styles.nameDead,
                    ]}
                    numberOfLines={1}
                  >
                    {p.nickname}
                  </Text>
                  <Text
                    style={[
                      styles.role,
                      { color: vamp ? '#FF8A9B' : jester ? '#FFB3E6' : colors.day.glow },
                    ]}
                    numberOfLines={1}
                  >
                    {p.roleId ? t(`game.roles.${p.roleId}`) : ''}
                    {p.alive || dense ? '' : ` · ${t('game.over.died')}`}
                  </Text>
                </View>
                <ReactionBubble id={p.id} compact />
              </View>
            );
          })}
        </View>
        <View style={styles.stats}>
          <Stat label={t('game.over.firstDeath')} value={firstId ? nameOf(view, firstId) : '—'} />
          <Stat
            label={t('game.over.mostVoted')}
            value={top ? `${nameOf(view, top[0])} · ${top[1]}` : '—'}
          />
          <Stat label={t('game.over.survivors')} value={String(survivors)} highlight={accent} />
        </View>
        <ChatOverlay />
      </View>
    </View>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: string }) {
  return (
    <View style={[styles.stat, highlight && { borderColor: highlight }]}>
      <Text style={[styles.statLabel, highlight && { color: highlight }]}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  talk: { flexDirection: 'row', gap: space.sm },
  root: { flex: 1, flexDirection: 'row', gap: space.xl, alignItems: 'center' },
  left: { width: 290, gap: space.md },
  flex: { flex: 1 },
  caption: { fontFamily: fonts.bodySemi, fontSize: type.xs, letterSpacing: 2 },
  title: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    color: colors.text.primary,
    textShadowRadius: 24,
  },
  body: { fontFamily: fonts.body, fontSize: type.sm, lineHeight: 21, color: '#D9CBB0' },
  buttons: { flexDirection: 'row', gap: space.sm, alignItems: 'center', marginTop: space.sm },
  wait: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.secondary },
  right: { flex: 1, gap: space.sm, alignSelf: 'stretch', justifyContent: 'center' },
  section: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.text.secondary,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  card: {
    width: '23%',
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.sm,
    paddingHorizontal: 4,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.6)',
  },
  cardVamp: { borderColor: 'rgba(200,16,46,0.6)', backgroundColor: 'rgba(110,10,26,0.35)' },
  cardDense: {
    width: '31.5%',
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  textCol: { alignItems: 'center', maxWidth: '100%' },
  textDense: { flex: 1, minWidth: 0 },
  nameDense: { fontSize: 11 },
  nameDead: { textDecorationLine: 'line-through', color: colors.text.secondary },
  cardJester: { borderColor: 'rgba(242,92,195,0.65)', backgroundColor: 'rgba(90,18,80,0.4)' },
  name: { fontFamily: fonts.bodySemi, fontSize: type.xs, color: colors.text.primary },
  role: { fontFamily: fonts.bodySemi, fontSize: 10 },
  stats: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  stat: {
    flex: 1,
    padding: space.sm + 2,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.7)',
  },
  statLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 10,
    letterSpacing: 1,
    color: colors.text.secondary,
  },
  statValue: {
    fontFamily: fonts.bodySemi,
    fontSize: type.sm,
    color: colors.text.primary,
    marginTop: 2,
  },
});
