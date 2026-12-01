import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '../../net/api';
import { colors, fonts, space, type } from '../../theme/tokens';
import { RoleCard } from '../game/RoleCard';
import type { SpyProps } from '../game/context';
import { Button } from '../ui/Button';
import { SpyCardFront, spyTone } from './SpyCardFront';

/** Ajan ROLE_REVEAL: basılı tut → mekân + rol (ya da "Ajan"), hazır sayacı, "Gördüm". */
export function SpyRevealScreen({ game }: SpyProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const me = game.me;
  const ready = game.players.filter((p) => p.ready).length;
  const total = game.players.filter((p) => p.active).length;
  const iAmReady = game.players.find((p) => p.id === me.id)?.ready ?? false;

  return (
    <View style={styles.root}>
      <View style={styles.cardCol}>
        <RoleCard
          roleId={undefined}
          allies={[]}
          tone={spyTone}
          hint={me.roleId === 'spy' ? t('spy.spyRole') : t('spy.location')}
          front={
            <SpyCardFront
              roleId={me.roleId}
              locationId={me.locationId}
              locationRole={me.locationRole}
            />
          }
        />
      </View>
      <View style={styles.text}>
        <Text style={styles.caption}>{t('game.reveal.caption')}</Text>
        <Text style={styles.title}>{t('spy.reveal.title')}</Text>
        <Text style={styles.body}>{t('spy.reveal.body')}</Text>
        <View style={styles.progressRow}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(ready / Math.max(1, total)) * 100}%` }]} />
          </View>
          <Text style={styles.progressText}>{t('game.reveal.ready', { ready, total })}</Text>
        </View>
        <Button
          label={iAmReady ? t('game.reveal.acked') : t('game.reveal.ack')}
          accent={colors.spy.accent}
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
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border.subtle,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.spy.accent },
  progressText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.text.secondary,
    fontVariant: ['tabular-nums'],
  },
});
