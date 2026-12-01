import type { PlayerId, RoomCode, VoiceChannel } from '@gece-yarisi/shared';
import { sameGrant, type VoiceGrant, type VoicePlan } from './policy';

/** Ses sağlayıcısının (LiveKit) ihtiyaç duyduğumuz kısmı — testlerde sahtesi kullanılır. */
export interface VoiceBackend {
  /** İstemcinin bağlanacağı ws(s) adresi */
  readonly url: string;
  token(room: string, identity: PlayerId, name: string, grant: VoiceGrant): Promise<string>;
  setPermission(room: string, identity: PlayerId, grant: VoiceGrant): Promise<void>;
  remove(room: string, identity: PlayerId): Promise<void>;
  deleteRoom(room: string): Promise<void>;
}

export const voiceRoomName = (code: RoomCode, channel: VoiceChannel) =>
  channel === 'main' ? `gy-${code}` : `gy-${code}-night`;

const CHANNELS: VoiceChannel[] = ['main', 'night'];

/**
 * Odaların ses planını LiveKit'e uygular. Son uygulanan planı tutar, yalnızca değişen
 * izinleri gönderir. Ağ hataları oyunu asla durdurmaz (ses ikincil; oyun her koşulda sürer).
 */
export class VoiceService {
  private applied = new Map<RoomCode, VoicePlan>();

  constructor(
    private readonly backend: VoiceBackend,
    private readonly log: (msg: string, e?: unknown) => void = () => {},
  ) {}

  get url() {
    return this.backend.url;
  }

  /** Oda değişti: planı uygula. `plan` null ise oda kapandı / artık sesli değil. */
  sync(code: RoomCode, plan: VoicePlan | null) {
    const prev = this.applied.get(code);
    if (!plan) {
      if (!prev) return;
      this.applied.delete(code);
      for (const ch of CHANNELS) this.run(this.backend.deleteRoom(voiceRoomName(code, ch)));
      return;
    }
    this.applied.set(code, plan);
    for (const ch of CHANNELS) {
      const room = voiceRoomName(code, ch);
      const before = prev?.[ch] ?? {};
      const after = plan[ch];
      for (const [id, grant] of Object.entries(after)) {
        if (!sameGrant(before[id], grant)) this.run(this.backend.setPermission(room, id, grant));
      }
      for (const id of Object.keys(before)) {
        if (!(id in after)) this.run(this.backend.remove(room, id));
      }
    }
  }

  /**
   * İstemci bağlandığını bildirdi: o an geçerli izni zorla yeniden uygula. Token verildiği an ile
   * odaya girdiği an arasında faz değişmiş olabilir (o sırada katılımcı yoktu, güncelleme düştü).
   */
  reapply(code: RoomCode, channel: VoiceChannel, id: PlayerId) {
    const grant = this.applied.get(code)?.[channel][id];
    if (grant) this.run(this.backend.setPermission(voiceRoomName(code, channel), id, grant));
  }

  grantOf(code: RoomCode, channel: VoiceChannel, id: PlayerId): VoiceGrant | undefined {
    return this.applied.get(code)?.[channel][id];
  }

  async token(code: RoomCode, channel: VoiceChannel, id: PlayerId, name: string) {
    const grant = this.grantOf(code, channel, id);
    if (!grant) return null;
    return this.backend.token(voiceRoomName(code, channel), id, name, grant);
  }

  private run(p: Promise<unknown>) {
    // Katılımcı henüz bağlanmamışsa LiveKit "not found" döner: beklenen durum, sessizce geç.
    p.catch((e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/not.?found|does not exist/i.test(msg)) this.log('[voice] LiveKit isteği başarısız', e);
    });
  }
}
