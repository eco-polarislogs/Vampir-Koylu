import { create } from 'zustand';
import type { PlayerId, VoiceChannel } from '@gece-yarisi/shared';

export type ChannelStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface VoiceState {
  /** Bu kurulumda ses var mı? (Expo Go'da / sunucuda LiveKit yoksa false) */
  supported: boolean;
  /** Sunucu "ses kapalı" dedi (LIVEKIT_* tanımlı değil) */
  serverDisabled: boolean;
  status: Record<VoiceChannel, ChannelStatus>;
  /** Sunucunun verdiği konuşma izni (kanal başına) */
  canTalk: Record<VoiceChannel, boolean>;
  /** Kullanıcının kendi mikrofon tercihi (sessize alma düğmesi) */
  micWanted: boolean;
  micPermission: 'unknown' | 'granted' | 'denied';
  /** Şu an konuşanlar (kanal başına; gece kanalını yalnızca vampirler görür) */
  speaking: Record<VoiceChannel, PlayerId[]>;
}

export const useVoice = create<VoiceState>(() => ({
  supported: false,
  serverDisabled: false,
  status: { main: 'idle', night: 'idle' },
  canTalk: { main: false, night: false },
  micWanted: true,
  micPermission: 'unknown',
  speaking: { main: [], night: [] },
}));

export const setChannel = <K extends 'status' | 'canTalk' | 'speaking'>(
  key: K,
  channel: VoiceChannel,
  value: VoiceState[K][VoiceChannel],
) => useVoice.setState((s) => ({ [key]: { ...s[key], [channel]: value } }) as Partial<VoiceState>);

/** Bu oyuncu şu an konuşuyor mu (herhangi bir kanalda)? */
export const useIsSpeaking = (id: PlayerId) =>
  useVoice((s) => s.speaking.main.includes(id) || s.speaking.night.includes(id));
