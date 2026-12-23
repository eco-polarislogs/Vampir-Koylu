import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { alpha } from '../../theme/color';
import { colors, fonts, radius, space } from '../../theme/tokens';
import { ChatOverlay } from '../../chat/ChatPanel';
import { Avatar } from '../Avatar';
import { Surface } from '../ui/Surface';
import type { GamePlayer } from './context';
import { ReactionBubble } from './Reactions';

const GAP = space.sm;

/**
 * Oyuncu ızgarası: kapsayıcıyı ölçer, oyuncu sayısına göre sütun/satır ve kart boyutunu seçer
 * (8'e kadar 4 sütun, daha fazlasında 6). Yatay telefonda ~270 dp'lik alana 16 kişi sığar.
 */
export function TileGrid<T>({
  items,
  render,
}: {
  items: T[];
  render: (item: T, size: { width: number; height: number }) => ReactNode;
}) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const cols = items.length <= 8 ? 4 : 6;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const width = Math.floor((box.width - GAP * (cols - 1)) / cols);
  const height = Math.min(118, Math.floor((box.height - GAP * (rows - 1)) / rows));

  return (
    <View
      style={styles.grid}
      onLayout={(e) =>
        setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
      }
    >
      {box.width > 0 && (
        <View style={styles.inner}>
          {items.map((item, i) => (
            <View key={i} style={{ width, height }}>
              {render(item, { width, height })}
            </View>
          ))}
        </View>
      )}
      <ChatOverlay />
    </View>
  );
}

export type TileState = 'idle' | 'selected' | 'ally' | 'dead' | 'me' | 'disabled';

/** Hedef/oyuncu kartı. `onPress` yoksa salt gösterim. */
export function PlayerTile({
  player,
  size,
  state = 'idle',
  tag,
  accent = colors.night.accent,
  onPress,
}: {
  player: GamePlayer;
  size: { width: number; height: number };
  state?: TileState;
  tag?: string;
  accent?: string;
  onPress?: () => void;
}) {
  const selected = state === 'selected';
  const dim = state === 'dead' || state === 'disabled';
  const compact = size.height < 80;
  const avatar = compact
    ? Math.max(28, size.height - 18)
    : Math.max(30, Math.min(64, size.height * 0.52, size.width - 12));
  const tint = selected
    ? alpha(accent, 0.3)
    : state === 'ally'
      ? 'rgba(200,16,46,0.22)'
      : state === 'me'
        ? 'rgba(124,92,255,0.16)'
        : undefined;
  const border = selected
    ? accent
    : state === 'ally'
      ? 'rgba(255,138,155,0.4)'
      : state === 'me'
        ? 'rgba(185,166,255,0.35)'
        : undefined;
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected, disabled: !onPress }}
      accessibilityLabel={[player.nickname, tag].filter(Boolean).join(', ')}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.hit,
        dim && styles.dim,
        pressed && styles.pressed,
        selected && { shadowColor: accent, ...styles.glow },
      ]}
    >
      <Surface
        style={[styles.tile, compact && styles.compact]}
        radius={radius.md}
        tint={tint}
        border={border}
      >
        <Avatar
          avatar={player.avatar}
          nickname={player.nickname}
          size={avatar}
          dimmed={!player.alive}
          ring={selected ? accent : undefined}
        />
        <View style={compact ? styles.textCompact : styles.text}>
          <Text style={[styles.name, size.width < 70 && styles.nameSmall]} numberOfLines={1}>
            {player.nickname}
          </Text>
          {tag ? (
            <Text style={[styles.tag, selected && { color: accent }]} numberOfLines={1}>
              {tag}
            </Text>
          ) : null}
        </View>
        <ReactionBubble id={player.id} compact={compact} />
      </Surface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // zIndex: klavye açıkken yazışma, yandaki panelin de üstünü kaplar.
  grid: { flex: 1, justifyContent: 'center', zIndex: 1 },
  inner: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, alignContent: 'center' },
  hit: { flex: 1, borderRadius: radius.md },
  glow: {
    shadowOpacity: 0.7,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 2,
  },
  compact: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: space.sm,
    gap: space.sm,
  },
  dim: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.97 }] },
  text: { alignItems: 'center', maxWidth: '100%' },
  textCompact: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text.primary },
  // Küçük telefonda kalabalık oda: isim kesilmesin.
  nameSmall: { fontSize: 11 },
  tag: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    color: colors.text.secondary,
  },
});
