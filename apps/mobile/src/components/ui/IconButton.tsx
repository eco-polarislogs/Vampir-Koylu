import { Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, HIT, radius } from '../../theme/tokens';
import { Icon, type IconName } from './Icon';

export function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: HIT - 4,
    height: HIT - 4,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10,11,20,0.4)',
  },
  pressed: { backgroundColor: colors.bg.elevated },
});
