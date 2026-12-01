import { StyleSheet, Text, View } from 'react-native';
import { avatarColor } from '../theme/avatars';
import { colors, fonts } from '../theme/tokens';

/** Renkli daire + takma adın baş harfi. */
export function Avatar({
  avatar,
  nickname,
  size = 34,
  dimmed,
}: {
  avatar: string;
  nickname: string;
  size?: number;
  dimmed?: boolean;
}) {
  const initial = nickname.trim().charAt(0).toLocaleUpperCase('tr') || '?';
  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(avatar) },
        dimmed && styles.dimmed,
      ]}
    >
      <Text style={[styles.initial, { fontSize: size * 0.44 }]}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.4 },
  initial: { fontFamily: fonts.bodySemi, color: colors.bg.base },
});
