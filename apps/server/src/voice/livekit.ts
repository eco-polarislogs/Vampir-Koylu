import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import type { VoiceBackend } from './voice-service';

export interface LiveKitConfig {
  /** İstemcilerin bağlandığı adres, ör. wss://proje.livekit.cloud */
  url: string;
  /** Sunucunun API çağrıları için adres; verilmezse url'den türetilir (wss→https). */
  apiUrl?: string;
  apiKey: string;
  apiSecret: string;
}

/** Ortam değişkenlerinden LiveKit ayarı; eksikse ses kapalıdır (oyun yine çalışır). */
export function liveKitConfigFromEnv(env: NodeJS.ProcessEnv): LiveKitConfig | null {
  const { LIVEKIT_URL, LIVEKIT_API_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) return null;
  return {
    url: LIVEKIT_URL,
    apiUrl: LIVEKIT_API_URL,
    apiKey: LIVEKIT_API_KEY,
    apiSecret: LIVEKIT_API_SECRET,
  };
}

export function liveKitBackend(cfg: LiveKitConfig): VoiceBackend {
  const apiUrl = cfg.apiUrl ?? cfg.url.replace(/^ws/, 'http');
  const rooms = new RoomServiceClient(apiUrl, cfg.apiKey, cfg.apiSecret);
  return {
    url: cfg.url,
    async token(room, identity, name, grant) {
      const at = new AccessToken(cfg.apiKey, cfg.apiSecret, { identity, name, ttl: '6h' });
      at.addGrant({
        room,
        roomJoin: true,
        canPublish: grant.canPublish,
        canSubscribe: grant.canSubscribe,
        canPublishData: false,
        // Yalnızca mikrofon: kamera/ekran paylaşımı yok.
        canPublishSources: grant.canPublish ? [TrackSource.MICROPHONE] : [],
        canUpdateOwnMetadata: false,
      });
      return at.toJwt();
    },
    async setPermission(room, identity, grant) {
      await rooms.updateParticipant(room, identity, undefined, {
        canPublish: grant.canPublish,
        canSubscribe: grant.canSubscribe,
        canPublishData: false,
        canPublishSources: grant.canPublish ? [TrackSource.MICROPHONE] : [],
      });
    },
    async remove(room, identity) {
      await rooms.removeParticipant(room, identity);
    },
    async deleteRoom(room) {
      await rooms.deleteRoom(room);
    },
  };
}
