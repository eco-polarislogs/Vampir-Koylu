import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { PlayerId } from '@gece-yarisi/shared';
import { useIsSpeaking } from './store';

const GREEN = '#34D399';

/** Konuşan oyuncunun avatarının etrafında atan yeşil halka. Avatarı sarar. */
export function SpeakingRing({
  id,
  size,
  children,
}: {
  id: PlayerId;
  size: number;
  children: React.ReactNode;
}) {
  const speaking = useIsSpeaking(id);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (speaking) {
      pulse.value = withRepeat(withTiming(1, { duration: 520 }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 180 });
    }
  }, [speaking, pulse]);
  const ring = useAnimatedStyle(() => ({
    opacity: speaking ? 0.55 + 0.45 * pulse.value : pulse.value,
    transform: [{ scale: 1.04 + 0.08 * pulse.value }],
  }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          { width: size, height: size, borderRadius: size / 2, shadowColor: GREEN },
          ring,
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: GREEN,
    shadowOpacity: 0.9,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});
