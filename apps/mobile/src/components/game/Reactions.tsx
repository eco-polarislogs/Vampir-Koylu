import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { reactionById, REACTIONS, type PlayerId, type ReactionId } from '@gece-yarisi/shared';
import type { GameView } from '@gece-yarisi/game-engine';
import { api } from '../../net/api';
import { closeReactions, useReactions } from '../../store/reactions';
import { useRoom, type AppRoomView } from '../../store/room';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { IconButton } from '../ui/IconButton';
import { nameOf, seatPlayers } from './context';

/** Gece ve rol açılışında tepki yok (sunucu da reddeder). */
const allowed = (game: GameView | null | undefined) =>
  !!game && game.phase !== 'NIGHT' && game.phase !== 'ROLE_REVEAL';

/** Tepsiyi açan düğme (faz başlığında). */
export function ReactionButton() {
  const { t } = useTranslation();
  const can = useRoom((s) => allowed(s.view?.game));
  if (!can) return null;
  return (
    <IconButton
      icon="smile"
      label={t('react.open')}
      onPress={() => useReactions.setState((s) => ({ open: !s.open, picking: null }))}
    />
  );
}

/**
 * Tepki tepsisi: bir dokunuşla gönder; "Bence o!" gibi hedeflilerde ardından oyuncu seçilir.
 * Oyunu kapatmaz: arkaya dokununca kapanır.
 */
export function ReactionTray({ view, game }: { view: AppRoomView; game: GameView }) {
  const { t } = useTranslation();
  const open = useReactions((s) => s.open);
  const picking = useReactions((s) => s.picking);
  const can = allowed(game);

  // Gece çökünce açık tepsi ekranda kalmasın.
  useEffect(() => {
    if (!can) closeReactions();
  }, [can]);
  useEffect(() => () => useReactions.setState({ open: false, picking: null, live: {} }), []);

  if (!open || !can) return null;
  const targets = seatPlayers(view, game).filter(
    (p) => p.id !== view.me && (p.alive || game.phase === 'GAME_OVER') && !p.left,
  );
  const ghost = game.phase !== 'GAME_OVER' && !game.me.alive && game.me.kind === 'PLAYER';

  function send(id: ReactionId, targetId?: PlayerId) {
    void Haptics.selectionAsync();
    closeReactions();
    void api.react({ id, targetId });
  }

  return (
    <View style={styles.layer}>
      <Pressable
        style={styles.scrim}
        onPress={closeReactions}
        accessibilityLabel={t('common.back')}
      />
      <Animated.View
        entering={ZoomIn.duration(180)}
        exiting={FadeOut.duration(120)}
        style={styles.tray}
      >
        <Text style={styles.trayTitle}>
          {picking
            ? t('react.pick', { label: t(`react.label.${picking}`) })
            : ghost
              ? t('react.ghost')
              : t('react.title')}
        </Text>
        <View style={styles.grid}>
          {picking
            ? targets.map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={p.nickname}
                  onPress={() => send(picking, p.id)}
                  style={({ pressed }) => [styles.target, pressed && styles.pressed]}
                >
                  <Avatar avatar={p.avatar} nickname={p.nickname} size={34} />
                  <Text style={styles.itemText} numberOfLines={1}>
                    {p.nickname}
                  </Text>
                </Pressable>
              ))
            : REACTIONS.map((r) => (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={t(`react.label.${r.id}`)}
                  onPress={() => (r.target ? useReactions.setState({ picking: r.id }) : send(r.id))}
                  style={({ pressed }) => [
                    styles.item,
                    r.target && styles.itemTarget,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.emoji}>{r.emoji}</Text>
                  <Text style={styles.itemText} numberOfLines={2}>
                    {t(`react.label.${r.id}`)}
                  </Text>
                </Pressable>
              ))}
        </View>
      </Animated.View>
    </View>
  );
}

/** Oyuncu kartının üstünde beliren konuşma balonu. Kapsayıcı `position: relative` olmalı. */
export function ReactionBubble({ id, compact = false }: { id: PlayerId; compact?: boolean }) {
  const { t } = useTranslation();
  const r = useReactions((s) => s.live[id]);
  const view = useRoom((s) => s.view);
  if (!r || !view) return null;
  // Oyun sonunda balon, açıklanan rolü örter; mesaj zaten yazışmada.
  if ('text' in r && view.game?.phase === 'GAME_OVER') return null;
  const text =
    'text' in r
      ? r.text
      : t(`react.say.${r.reaction.id}`, { name: nameOf(view, r.reaction.targetId) });
  return (
    <Animated.View
      key={r.key}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${nameOf(view, id)}: ${text}`}
      entering={ZoomIn.duration(220)}
      exiting={FadeOut.duration(220)}
      style={[styles.bubble, compact ? styles.bubbleCompact : styles.bubbleTile]}
    >
      {'reaction' in r && (
        <Text style={compact ? styles.bubbleEmojiSm : styles.bubbleEmoji}>
          {reactionById(r.reaction.id).emoji}
        </Text>
      )}
      <Text
        style={[styles.bubbleText, compact && styles.bubbleTextSm]}
        numberOfLines={'text' in r && !compact ? 3 : 2}
        adjustsFontSizeToFit={'reaction' in r}
      >
        {text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 20 },
  scrim: {
    position: 'absolute',
    top: -60,
    bottom: -60,
    left: -120,
    right: -120,
    backgroundColor: 'rgba(5,6,12,0.45)',
  },
  tray: {
    position: 'absolute',
    top: 56,
    left: 0,
    width: 486,
    maxWidth: '100%',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.bg.surface,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 16,
  },
  trayTitle: { fontFamily: fonts.bodySemi, fontSize: type.xs, color: colors.text.secondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  item: {
    width: '31.8%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.bg.elevated,
  },
  itemTarget: { borderColor: 'rgba(185,166,255,0.5)' },
  target: {
    width: '23.4%',
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.bg.elevated,
  },
  pressed: { borderColor: colors.night.glow, transform: [{ scale: 0.97 }] },
  emoji: { fontSize: 20 },
  itemText: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text.primary },
  bubble: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md - 2,
    backgroundColor: '#FBFAFF',
    zIndex: 5,
    elevation: 6,
  },
  bubbleTile: {
    left: 2,
    right: 2,
    bottom: 3,
    minHeight: 46,
    paddingHorizontal: 3,
    paddingVertical: 4,
  },
  bubbleCompact: {
    top: 3,
    bottom: 3,
    right: 3,
    left: 48,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 6,
  },
  bubbleEmoji: { fontSize: 17, lineHeight: 21 },
  bubbleEmojiSm: { fontSize: 14 },
  bubbleText: {
    fontFamily: fonts.bodySemi,
    fontSize: 11.5,
    lineHeight: 14,
    color: '#1B1830',
    textAlign: 'center',
  },
  bubbleTextSm: { flexShrink: 1, textAlign: 'left' },
});
