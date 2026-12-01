import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '../../net/api';
import { colors, fonts, space, type } from '../../theme/tokens';
import { Button } from '../ui/Button';
import { type GameProps, nameOf } from './context';
import { ModeratorControls } from './ModeratorPanel';
import { RoleCard } from './RoleCard';

/** ROLE_REVEAL: basılı tutunca dönen kart + hazır sayacı + "Gördüm, hazırım". */
export function RevealScreen({ view, game }: GameProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const me = game.me;
  const ready = game.players.filter((p) => p.ready).length;
  const total = game.players.length;
  const iAmReady = game.players.find((p) => p.id === me.id)?.ready ?? false;

  if (me.kind === 'MODERATOR') {
    return (
      <View style={styles.root}>
        <View style={styles.text}>
          <Text style={styles.caption}>{t('game.reveal.caption')}</Text>
          <Text style={styles.title}>{t('game.reveal.moderatorTitle')}</Text>
          <Text style={styles.body}>{t('game.reveal.moderatorBody')}</Text>
          <Progress ready={ready} total={total} />
          <View style={styles.modControls}>
            <ModeratorControls game={game} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.cardCol}>
        <RoleCard roleId={me.roleId} allies={me.allies.map((id) => nameOf(view, id))} />
      </View>
      <View style={styles.text}>
        <Text style={styles.caption}>{t('game.reveal.caption')}</Text>
        <Text style={styles.title}>{t('game.reveal.title')}</Text>
        <Text style={styles.body}>{t('game.reveal.body')}</Text>
        <Progress ready={ready} total={total} />
        <Button
          label={iAmReady ? t('game.reveal.acked') : t('game.reveal.ack')}
          disabled={iAmReady || busy}
          onPress={async () => {
            setBusy(true);
            await api.ackReveal();
            setBusy(false);
          }}
        />
      </View>
    </View>
  );
}

function Progress({ ready, total }: { ready: number; total: number }) {
  const { t } = useTranslation();
  return (
    <View style={styles.progressRow}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(ready / Math.max(1, total)) * 100}%` }]} />
      </View>
      <Text style={styles.progressText}>{t('game.reveal.ready', { ready, total })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxxl,
    paddingHorizontal: space.xxl,
  },
  cardCol: { width: 240, alignItems: 'center' },
  text: { flex: 1, gap: space.md },
  caption: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.5,
    color: colors.text.secondary,
  },
  title: { fontFamily: fonts.display, fontSize: type.xl, color: colors.text.primary },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.text.secondary },
  modControls: { maxWidth: 320, gap: space.sm },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border.subtle,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.night.accent },
  progressText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.text.secondary,
    fontVariant: ['tabular-nums'],
  },
});
