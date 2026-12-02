import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { useRoom } from '../store/room';
import { colors, HIT, radius } from '../theme/tokens';
import { Icon } from '../components/ui/Icon';
import { toggleMic } from './engine';
import { useIsSpeaking, useVoice } from './store';

/**
 * Online odada mikrofon düğmesi. Durumlar: bağlanıyor · açık (konuşurken yeşil) ·
 * kullanıcı kapattı (kırmızı) · oyun susturdu (gece/hayalet: soluk, kilitli).
 */
export function VoiceButton() {
  const { t } = useTranslation();
  const view = useRoom((s) => s.view);
  const supported = useVoice((s) => s.supported && !s.serverDisabled);
  const status = useVoice((s) => s.status.main);
  const canTalk = useVoice((s) => s.canTalk.main || s.canTalk.night);
  const micWanted = useVoice((s) => s.micWanted);
  const denied = useVoice((s) => s.micPermission === 'denied');
  const speaking = useIsSpeaking(view?.me ?? '');

  if (!supported || view?.settings.environment !== 'ONLINE') return null;

  const connecting = status === 'connecting' || status === 'error';
  const muted = !micWanted || denied;
  const silenced = !canTalk;
  const label = connecting
    ? t('voice.connecting')
    : denied
      ? t('voice.denied')
      : silenced
        ? t('voice.silenced')
        : muted
          ? t('voice.unmute')
          : t('voice.mute');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync();
        if (denied) return Alert.alert(t('voice.denied'), t('voice.deniedBody'));
        if (silenced && !connecting)
          return Alert.alert(t('voice.silenced'), t('voice.silencedBody'));
        void toggleMic();
      }}
      style={({ pressed }) => [
        styles.btn,
        !connecting && !silenced && !muted && styles.live,
        speaking && !muted && !silenced && styles.speaking,
        muted && !silenced && styles.muted,
        silenced && styles.silenced,
        pressed && styles.pressed,
      ]}
    >
      {connecting ? (
        <ActivityIndicator size="small" color={colors.text.secondary} />
      ) : (
        <View style={silenced ? styles.dim : undefined}>
          <Icon
            name={muted || silenced ? 'micOff' : 'mic'}
            color={muted && !silenced ? '#FF8A9B' : speaking ? '#34D399' : colors.text.primary}
          />
        </View>
      )}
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
  live: { borderColor: 'rgba(52,211,153,0.45)' },
  speaking: { borderColor: '#34D399', backgroundColor: 'rgba(20,80,60,0.55)' },
  muted: { borderColor: 'rgba(255,138,155,0.55)', backgroundColor: 'rgba(110,10,26,0.45)' },
  silenced: { backgroundColor: 'rgba(10,11,20,0.25)' },
  dim: { opacity: 0.45 },
  pressed: { backgroundColor: colors.bg.elevated },
});
