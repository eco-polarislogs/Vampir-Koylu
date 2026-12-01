import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import type { VoiceChannel } from '@gece-yarisi/shared';
import type { Room as LKRoom } from 'livekit-client';
import { startVoiceService, stopVoiceService } from '../../modules/voice-service';
import i18n from '../i18n';
import { api } from '../net/api';
import { setChannel, useVoice } from './store';

/**
 * Online sesli oda (LiveKit). İki kanal:
 *  - main: herkes; izinleri sunucu faza göre değiştirir (gece herkes susar).
 *  - night: yalnızca vampirler; gece konuşurlar.
 * İzinler SUNUCUDA uygulanır — istemci sadece izin verilince mikrofonu açar.
 */

type LK = {
  Room: typeof import('livekit-client').Room;
  RoomEvent: typeof import('livekit-client').RoomEvent;
  AudioSession: typeof import('@livekit/react-native').AudioSession;
  AndroidAudioTypePresets: typeof import('@livekit/react-native').AndroidAudioTypePresets;
};

let lk: LK | null | undefined;

/** LiveKit yerel modülleri yalnızca development build'de var; Expo Go'da sessizce kapalı. */
function loadLiveKit(): LK | null {
  if (lk !== undefined) return lk;
  lk = null;
  if (!NativeModules.LKRNWebRTCModule) return lk;
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const rn = require('@livekit/react-native') as typeof import('@livekit/react-native');
    const client = require('livekit-client') as typeof import('livekit-client');
    /* eslint-enable @typescript-eslint/no-require-imports */
    rn.registerGlobals();
    lk = {
      Room: client.Room,
      RoomEvent: client.RoomEvent,
      AudioSession: rn.AudioSession,
      AndroidAudioTypePresets: rn.AndroidAudioTypePresets,
    };
  } catch (e) {
    console.warn('[voice] LiveKit yüklenemedi', e);
  }
  return lk;
}

export function initVoice() {
  useVoice.setState({ supported: loadLiveKit() !== null });
}

const rooms: Partial<Record<VoiceChannel, LKRoom>> = {};
/** Kanal başına "bağlı olmalı mı" — yarışları önlemek için her istek bir nesil numarası taşır. */
const wanted: Record<VoiceChannel, boolean> = { main: false, night: false };
const generation: Record<VoiceChannel, number> = { main: 0, night: 0 };
const retryTimer: Partial<Record<VoiceChannel, ReturnType<typeof setTimeout>>> = {};
let audioStarted = false;

async function ensureMicPermission(): Promise<boolean> {
  const st = useVoice.getState();
  if (st.micPermission !== 'unknown') return st.micPermission === 'granted';
  if (Platform.OS !== 'android') {
    useVoice.setState({ micPermission: 'granted' });
    return true;
  }
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: i18n.t('voice.permTitle'),
    message: i18n.t('voice.permBody'),
    buttonPositive: i18n.t('common.ok'),
  });
  // Bildirim izni (Android 13+): ön plan hizmeti bildirimi görünsün. Reddedilse de ses çalışır.
  if (Number(Platform.Version) >= 33) {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(
      () => undefined,
    );
  }
  const granted = res === PermissionsAndroid.RESULTS.GRANTED;
  useVoice.setState({ micPermission: granted ? 'granted' : 'denied' });
  return granted;
}

async function startAudio(L: LK) {
  if (audioStarted) return;
  audioStarted = true;
  await L.AudioSession.configureAudio({
    android: {
      // Masada oynanır: kulaklık/bluetooth yoksa hoparlör (ahize değil).
      preferredOutputList: ['bluetooth', 'headset', 'speaker'],
      audioTypeOptions: L.AndroidAudioTypePresets.communication,
    },
    ios: { defaultOutput: 'speaker' },
  });
  await L.AudioSession.startAudioSession();
  startVoiceService(i18n.t('voice.notifTitle'), i18n.t('voice.notifBody'));
}

function stopAudioIfIdle(L: LK) {
  if (!audioStarted || rooms.main || rooms.night) return;
  audioStarted = false;
  void L.AudioSession.stopAudioSession();
  stopVoiceService();
}

/** Mikrofonu sunucu izni + kullanıcı tercihi + cihaz iznine göre aç/kapat. */
async function applyMic(channel: VoiceChannel) {
  const room = rooms[channel];
  if (!room) return;
  const st = useVoice.getState();
  const allowed = room.localParticipant.permissions?.canPublish ?? false;
  setChannel('canTalk', channel, allowed);
  const on = allowed && st.micWanted && st.micPermission === 'granted';
  if (room.localParticipant.isMicrophoneEnabled === on) return;
  try {
    await room.localParticipant.setMicrophoneEnabled(on);
  } catch (e) {
    // İzin tam o anda geri alındıysa yayın reddedilir: sonraki izin değişiminde yeniden denenir.
    console.warn(`[voice:${channel}] mikrofon`, e);
  }
}

async function connect(channel: VoiceChannel) {
  const L = loadLiveKit();
  if (!L) return;
  const gen = ++generation[channel];
  setChannel('status', channel, 'connecting');

  const ticket = await api.voiceTicket(channel);
  if (gen !== generation[channel] || !wanted[channel]) return;
  if (!ticket.ok) {
    if (ticket.error === 'VOICE_DISABLED') {
      useVoice.setState({ serverDisabled: true });
      setChannel('status', channel, 'idle');
      return;
    }
    return fail(channel, gen);
  }

  await ensureMicPermission();
  await startAudio(L);
  const room = new L.Room({ adaptiveStream: false, dynacast: false });
  const E = L.RoomEvent;
  room
    .on(E.ParticipantPermissionsChanged, (_prev, p) => {
      if (p === room.localParticipant) void applyMic(channel);
    })
    .on(E.ActiveSpeakersChanged, (speakers) => {
      setChannel(
        'speaking',
        channel,
        speakers.map((s) => s.identity),
      );
    })
    .on(E.Disconnected, () => {
      if (rooms[channel] !== room) return;
      delete rooms[channel];
      setChannel('speaking', channel, []);
      setChannel('canTalk', channel, false);
      // Beklenmedik kopma (ağ, sunucu yeniden başladı): istenmeye devam ediyorsa yeniden bağlan.
      if (wanted[channel]) fail(channel, generation[channel]);
      else setChannel('status', channel, 'idle');
      stopAudioIfIdle(L);
    });

  try {
    await room.connect(ticket.data.url, ticket.data.token, { autoSubscribe: true });
  } catch (e) {
    console.warn(`[voice:${channel}] bağlanamadı`, e);
    if (gen === generation[channel]) fail(channel, gen);
    stopAudioIfIdle(L);
    return;
  }
  if (gen !== generation[channel] || !wanted[channel]) {
    void room.disconnect();
    return;
  }
  rooms[channel] = room;
  setChannel('status', channel, 'connected');
  // Bilet ile bağlantı arasında faz değişmiş olabilir: sunucu güncel izni yeniden uygular.
  void api.voiceJoined(channel);
  await applyMic(channel);
}

function fail(channel: VoiceChannel, gen: number) {
  setChannel('status', channel, 'error');
  clearTimeout(retryTimer[channel]);
  retryTimer[channel] = setTimeout(() => {
    if (wanted[channel] && gen === generation[channel] && !rooms[channel]) void connect(channel);
  }, 4000);
}

function disconnect(channel: VoiceChannel) {
  generation[channel]++;
  clearTimeout(retryTimer[channel]);
  const room = rooms[channel];
  delete rooms[channel];
  setChannel('status', channel, 'idle');
  setChannel('speaking', channel, []);
  setChannel('canTalk', channel, false);
  if (room) void room.disconnect();
  const L = loadLiveKit();
  if (L) stopAudioIfIdle(L);
}

/** İstenen kanallar (ekran durumu değiştikçe çağrılır); engine farkı uygular. */
export function setVoiceChannels(next: Record<VoiceChannel, boolean>) {
  if (!useVoice.getState().supported) return;
  for (const ch of ['main', 'night'] as const) {
    if (next[ch] === wanted[ch]) continue;
    wanted[ch] = next[ch];
    if (next[ch]) void connect(ch);
    else disconnect(ch);
  }
}

/** Kullanıcının sessize alma düğmesi. */
export async function toggleMic() {
  const st = useVoice.getState();
  if (st.micPermission === 'denied') return false;
  useVoice.setState({ micWanted: !st.micWanted });
  if (!st.micWanted) await ensureMicPermission();
  await Promise.all([applyMic('main'), applyMic('night')]);
  return true;
}
