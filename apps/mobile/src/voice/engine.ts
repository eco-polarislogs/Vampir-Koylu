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
  /** Yalnızca uygulamada (tarayıcı ses oturumunu kendisi yönetir). */
  native?: {
    AudioSession: typeof import('@livekit/react-native').AudioSession;
    AndroidAudioTypePresets: typeof import('@livekit/react-native').AndroidAudioTypePresets;
  };
};

const isWeb = Platform.OS === 'web';

let lk: LK | null | undefined;

/**
 * Uygulamada LiveKit yerel modülleri gerekir (development/yayın derlemesi; Expo Go'da kapalı).
 * Tarayıcıda livekit-client doğrudan WebRTC kullanır.
 */
function loadLiveKit(): LK | null {
  if (lk !== undefined) return lk;
  lk = null;
  if (isWeb) {
    if (typeof RTCPeerConnection === 'undefined') return lk;
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const client = require('livekit-client') as typeof import('livekit-client');
    lk = { Room: client.Room, RoomEvent: client.RoomEvent };
    installWebAudioUnlock();
    return lk;
  }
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
      native: {
        AudioSession: rn.AudioSession,
        AndroidAudioTypePresets: rn.AndroidAudioTypePresets,
      },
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
/** Web: kanal başına sayfaya eklenen <audio> öğeleri (karşı tarafın sesi). */
const webAudio: Record<VoiceChannel, Set<HTMLMediaElement>> = { main: new Set(), night: new Set() };

/**
 * Tarayıcılar kullanıcı dokunmadan ses çalmaz. Her dokunuşta bağlı odaların sesini açmayı
 * dener (zaten açıksa işlem yapmaz) — oyun sürekli dokunma gerektirdiği için hemen açılır.
 */
function installWebAudioUnlock() {
  if (typeof document === 'undefined') return;
  document.addEventListener(
    'pointerdown',
    () => {
      for (const room of Object.values(rooms)) {
        if (room && !room.canPlaybackAudio) void room.startAudio().catch(() => undefined);
      }
    },
    { passive: true },
  );
}

function clearWebAudio(channel: VoiceChannel) {
  for (const el of webAudio[channel]) el.remove();
  webAudio[channel].clear();
}

async function ensureMicPermission(): Promise<boolean> {
  const st = useVoice.getState();
  if (st.micPermission !== 'unknown') return st.micPermission === 'granted';
  // Tarayıcı izni mikrofon ilk açılırken kendisi sorar (reddedilirse applyMic yakalar).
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
  if (!L.native) return;
  const { AudioSession, AndroidAudioTypePresets } = L.native;
  await AudioSession.configureAudio({
    android: {
      // Masada oynanır: kulaklık/bluetooth yoksa hoparlör (ahize değil).
      preferredOutputList: ['bluetooth', 'headset', 'speaker'],
      audioTypeOptions: AndroidAudioTypePresets.communication,
    },
    ios: { defaultOutput: 'speaker' },
  });
  await AudioSession.startAudioSession();
  startVoiceService(i18n.t('voice.notifTitle'), i18n.t('voice.notifBody'));
}

function stopAudioIfIdle(L: LK) {
  if (!audioStarted || rooms.main || rooms.night) return;
  audioStarted = false;
  if (!L.native) return;
  void L.native.AudioSession.stopAudioSession();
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
    // Tarayıcıda kullanıcı mikrofon iznini reddetti: düğme "izin yok" gösterir.
    if (isWeb && e instanceof Error && e.name === 'NotAllowedError') {
      useVoice.setState({ micPermission: 'denied' });
      return;
    }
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
    .on(E.TrackSubscribed, (track) => {
      // Uygulamada ses yerel katmanda çalar; tarayıcıda <audio> öğesine bağlanmalı.
      if (!isWeb || track.kind !== 'audio') return;
      const el = track.attach();
      el.style.display = 'none';
      document.body.appendChild(el);
      webAudio[channel].add(el);
    })
    .on(E.TrackUnsubscribed, (track) => {
      if (!isWeb) return;
      for (const el of track.detach()) {
        el.remove();
        webAudio[channel].delete(el);
      }
    })
    .on(E.Disconnected, () => {
      if (isWeb) clearWebAudio(channel);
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
  // Sayfada daha önce dokunulduysa tarayıcı sesi hemen açar; yoksa ilk dokunuşta açılır.
  if (isWeb) void room.startAudio().catch(() => undefined);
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
  if (isWeb) clearWebAudio(channel);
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
