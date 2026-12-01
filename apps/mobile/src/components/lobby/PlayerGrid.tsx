import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { LIMITS, type RoomPlayer } from '@gece-yarisi/shared';
import { errorText } from '../../i18n/errors';
import { api } from '../../net/api';
import type { AppRoomView } from '../../store/room';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { SpeakingRing } from '../../voice/SpeakingRing';
import { Avatar } from '../Avatar';
import { Icon } from '../ui/Icon';
import { Surface } from '../ui/Surface';

/** Lobideki oyuncular, iki sütun. Kurucu bir oyuncuya uzun basarak onu atabilir. */
export function PlayerGrid({ view }: { view: AppRoomView }) {
  const { t } = useTranslation();
  const players = view.players.filter((p) => !p.left);
  const amHost = view.hostId === view.me;
  // İki sütun: kart genişliği ölçülen kapsayıcıdan hesaplanır (wrap + yüzde genişlik Yoga'da taşıyor).
  const [gridWidth, setGridWidth] = useState(0);
  const cell =
    gridWidth > 0 ? { width: Math.floor((gridWidth - space.sm) / 2) } : styles.cellFallback;

  function confirmKick(p: RoomPlayer) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(t('lobby.kickTitle', { name: p.nickname }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('lobby.kick'),
        style: 'destructive',
        onPress: async () => {
          const res = await api.kick(p.id);
          if (!res.ok) Alert.alert(errorText(res.error));
        },
      },
    ]);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.caption}>{t('lobby.players')}</Text>
        <Text style={styles.count}>
          {t('lobby.playerCount', {
            count: players.length,
            max: LIMITS.maxPlayers,
            min: LIMITS.minPlayers,
          })}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
      >
        {players.map((p) => {
          const isMe = p.id === view.me;
          const isMod = view.settings.moderatorId === p.id;
          const canKick = amHost && !isMe && view.status === 'LOBBY';
          const status = p.connected ? t('lobby.connected') : t('lobby.disconnected');
          return (
            <Pressable
              key={p.id}
              disabled={!canKick}
              onLongPress={() => confirmKick(p)}
              accessibilityLabel={[
                p.nickname,
                isMe ? t('common.you') : null,
                p.isHost ? t('lobby.host') : null,
                isMod ? t('lobby.moderator') : null,
                status,
              ]
                .filter(Boolean)
                .join(', ')}
              accessibilityHint={canKick ? t('lobby.kick') : undefined}
              style={({ pressed }) => [cell, pressed && styles.pressed]}
            >
              <Surface
                style={styles.row}
                radius={radius.md}
                tint={isMe ? 'rgba(124,92,255,0.22)' : undefined}
                border={isMe ? 'rgba(185,166,255,0.45)' : undefined}
              >
                <SpeakingRing id={p.id} size={40}>
                  <Avatar avatar={p.avatar} nickname={p.nickname} size={40} dimmed={!p.connected} />
                </SpeakingRing>
                <View style={styles.nameCol}>
                  <Text style={styles.name} numberOfLines={1}>
                    {p.nickname}
                  </Text>
                  {isMod && <Text style={styles.role}>{t('lobby.moderator')}</Text>}
                </View>
                {p.isHost && <Icon name="crown" size={14} color={colors.day.accent} />}
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: p.connected ? colors.success : colors.text.muted },
                    p.connected && styles.dotGlow,
                  ]}
                />
              </Surface>
            </Pressable>
          );
        })}
        {players.length < LIMITS.maxPlayers && (
          <View style={[styles.row, cell, styles.placeholder]}>
            <Text style={styles.waiting}>{t('lobby.waiting')}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: space.sm + 2, minWidth: 0 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: space.md,
  },
  caption: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.5,
    color: colors.text.secondary,
  },
  count: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.text.secondary,
    fontVariant: ['tabular-nums'],
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingBottom: space.lg },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.sm,
  },
  cellFallback: { width: '48%' },
  pressed: { opacity: 0.8 },
  nameCol: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.text.primary },
  role: { fontFamily: fonts.body, fontSize: 11, color: colors.night.glow },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotGlow: { shadowColor: colors.success, shadowOpacity: 0.9, shadowRadius: 6, elevation: 3 },
  placeholder: {
    minHeight: 56,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    justifyContent: 'center',
    borderStyle: 'dashed',
    borderColor: colors.border.strong,
    backgroundColor: 'transparent',
  },
  waiting: { fontFamily: fonts.body, fontSize: 13, color: colors.text.secondary },
});
