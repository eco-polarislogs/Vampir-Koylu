import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SPY } from '@gece-yarisi/game-engine';
import { api } from '../../net/api';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { ChatButton } from '../../chat/ChatButton';
import { ChatOverlay } from '../../chat/ChatPanel';
import { Avatar } from '../Avatar';
import { seatPlayers, type SpyProps } from '../game/context';
import { Embers } from '../game/effects';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';

/** Ajan GAME_OVER: kazanan + neden, mekân açıklanır, herkesin rolü, Tekrar Oyna / Ana Menü. */
export function SpyGameOverScreen({ view, game }: SpyProps) {
  const { t } = useTranslation();
  const spyWon = game.winner === 'SPY';
  const accent = spyWon ? colors.spy.accent : colors.day.accent;
  const players = seatPlayers(view, game);
  const amHost = view.hostId === view.me;
  const location = game.locationId ? SPY.locationById(game.locationId) : undefined;

  return (
    <View style={styles.root}>
      <Embers color={spyWon ? colors.spy.glow : colors.day.glow} />
      <View style={styles.left}>
        <Chip tone="spy" label={t('spy.over.location', { name: location?.name ?? '?' })} />
        <Text style={[styles.title, { textShadowColor: accent }]} accessibilityRole="header">
          {game.winner ? t(`spy.over.${game.winner}`) : ''}
        </Text>
        <Text style={styles.body}>
          {game.endReason ? t(`spy.over.reasons.${game.endReason}`) : ''}
        </Text>
        <View style={styles.buttons}>
          <View style={styles.flex}>
            {amHost ? (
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
        <ChatButton />
      </View>
      <View style={styles.right}>
        <Text style={styles.section}>{t('game.over.roles')}</Text>
        <View style={styles.grid}>
          {players.map((p) => {
            const isSpy = p.roleId === 'spy';
            return (
              <View key={p.id} style={[styles.card, isSpy && styles.cardSpy]}>
                <Avatar avatar={p.avatar} nickname={p.nickname} size={30} />
                <Text style={styles.name} numberOfLines={1}>
                  {p.nickname}
                </Text>
                <Text
                  style={[styles.role, { color: isSpy ? colors.spy.glow : colors.day.glow }]}
                  numberOfLines={1}
                >
                  {isSpy ? t('spy.spyRole') : (p.locationRole ?? '')}
                </Text>
              </View>
            );
          })}
        </View>
        <ChatOverlay />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', gap: space.xl, alignItems: 'center' },
  left: { width: 290, gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  title: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    color: colors.text.primary,
    textShadowRadius: 24,
  },
  body: { fontFamily: fonts.body, fontSize: type.sm, lineHeight: 21, color: '#CDEFEA' },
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
  cardSpy: { borderColor: colors.spy.accent, backgroundColor: 'rgba(11,59,56,0.55)' },
  name: { fontFamily: fonts.bodySemi, fontSize: type.xs, color: colors.text.primary },
  role: { fontFamily: fonts.bodySemi, fontSize: 10 },
});
