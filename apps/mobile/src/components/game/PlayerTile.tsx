import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, fonts, radius, space } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import type { GamePlayer } from './context';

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
  const avatar = Math.max(26, Math.min(48, size.height * 0.42));
  const compact = size.height < 80;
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
        styles.tile,
        selected && { borderColor: accent, backgroundColor: 'rgba(124,92,255,0.18)' },
        state === 'me' && styles.me,
        dim && styles.dim,
        pressed && styles.pressed,
        compact && styles.compact,
      ]}
    >
      <View style={selected ? [styles.ring, { borderColor: accent }] : styles.ringOff}>
        <Avatar
          avatar={player.avatar}
          nickname={player.nickname}
          size={avatar}
          dimmed={!player.alive}
        />
      </View>
      <View style={compact ? styles.textCompact : styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {player.nickname}
        </Text>
        {tag ? (
          <Text style={[styles.tag, selected && { color: colors.night.glow }]} numberOfLines={1}>
            {tag}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flex: 1, justifyContent: 'center' },
  inner: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, alignContent: 'center' },
  tile: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(20,22,38,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  compact: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: space.sm,
    gap: space.sm,
  },
  me: { borderColor: colors.border.strong },
  dim: { opacity: 0.38 },
  pressed: { backgroundColor: colors.bg.elevated },
  ring: { borderWidth: 2, borderRadius: 999, padding: 2 },
  ringOff: { borderWidth: 2, borderColor: 'transparent', borderRadius: 999, padding: 2 },
  text: { alignItems: 'center', maxWidth: '100%' },
  textCompact: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.text.primary },
  tag: { fontFamily: fonts.bodySemi, fontSize: 10, color: colors.text.secondary },
});
