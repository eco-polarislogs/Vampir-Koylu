import {
  AudioFrame,
  AudioSource,
  LocalAudioTrack,
  Room,
  RoomEvent,
  TrackPublishOptions,
  TrackSource,
  type LocalTrackPublication,
} from '@livekit/rtc-node';
import type { VoiceChannel } from '@gece-yarisi/shared';
import type { AppRoomView } from '../rooms/room-manager';
import type { Bot } from './bot';

/**
 * Test botuna "ses": online odada sesli kanala bağlanır ve mikrofon yayını açar. Varsayılan
 * yayın SESSİZDİR (yalnızca kanal/izin mantığını sınamak için). `freq` verilirse aralıklarla
 * o perdede ton çalar — telefonda kulakla denemek için; yüksek ses çıkar, dikkat.
 */
const RATE = 48_000;
const CHUNK = RATE / 10; // 100 ms

interface Conn {
  room: Room;
  source: AudioSource;
  track: LocalAudioTrack;
  pub: LocalTrackPublication | null;
  stop: () => void;
}

export class VoiceBot {
  private conns: Partial<Record<VoiceChannel, Conn>> = {};
  private wanted: Record<VoiceChannel, boolean> = { main: false, night: false };
  /** Oyun durumuna göre bu kanalda konuşabilmeli mi (sunucu politikasının aynısı). */
  private allowed: Record<VoiceChannel, boolean> = { main: false, night: false };

  constructor(
    private readonly bot: Bot,
    private readonly freq: number | null,
    private readonly log: (msg: string) => void,
  ) {
    bot.socket.on('room:view', (v) => this.onView(v));
    bot.socket.on('room:closed', () => this.onView(null));
  }

  private onView(view: AppRoomView | null) {
    const online = view?.settings.environment === 'ONLINE';
    const g = view?.game;
    const vampire =
      !!g && g.mode === 'VAMPIRE_VILLAGE' && g.phase !== 'GAME_OVER' && g.me.team === 'VAMPIRES';
    const alive = !g || g.mode === 'SPY' || g.phase === 'GAME_OVER' || g.me.alive !== false;
    const night = !!g && g.mode === 'VAMPIRE_VILLAGE' && g.phase === 'NIGHT';
    this.setAllowed('main', alive && !night);
    this.setAllowed('night', vampire && alive && night);
    this.want('main', online);
    this.want('night', online && vampire);
  }

  /**
   * Sunucu izni geri alınca yayını kaldırır ama Node SDK bunu yerel listeye yansıtmaz.
   * Bu yüzden izin geri geldiğinde (faz değişimi) yayını yerelde kapatıp yeniden açarız.
   */
  private setAllowed(ch: VoiceChannel, on: boolean) {
    if (this.allowed[ch] === on) return;
    this.allowed[ch] = on;
    const c = this.conns[ch];
    if (!c) return;
    if (!on) {
      this.log(`🔇 ${this.tag(ch)} susturuldu`);
      return;
    }
    // Sunucunun izin güncellemesi LiveKit'e ulaşsın diye kısa bekle, sonra yeniden yayınla.
    setTimeout(() => {
      const pubs = [...c.room.localParticipant!.trackPublications.keys()];
      void Promise.all(pubs.map((sid) => c.room.localParticipant!.unpublishTrack(sid, false).catch(() => {})))
        .then(() => (c.pub = null));
    }, 600);
  }

  private want(ch: VoiceChannel, on: boolean) {
    if (this.wanted[ch] === on) return;
    this.wanted[ch] = on;
    if (on) void this.connect(ch);
    else this.drop(ch);
  }

  private tag(ch: VoiceChannel) {
    return `${this.bot.nickname}[${ch === 'main' ? 'ana' : 'gece'}]`;
  }

  private async connect(ch: VoiceChannel) {
    const res = await this.bot.raw('voice:ticket', { channel: ch });
    if (!res.ok) return this.log(`⚠ ${this.tag(ch)} bilet yok: ${res.error}`);
    const { url, token } = res.data as { url: string; token: string };
    const room = new Room();
    room
      .on(RoomEvent.TrackSubscribed, (_t, _p, who) => {
        this.log(`👂 ${this.tag(ch)} ${who.name || who.identity} sesini duyuyor`);
      });
    try {
      await room.connect(url, token, { autoSubscribe: true, dynacast: false });
    } catch (e) {
      return this.log(`⚠ ${this.tag(ch)} bağlanamadı: ${String(e)}`);
    }
    if (!this.wanted[ch]) return void room.disconnect();
    void this.bot.raw('voice:joined', { channel: ch });

    const source = new AudioSource(RATE, 1);
    const track = LocalAudioTrack.createAudioTrack('mic', source);
    let running = true;
    const conn: Conn = { room, source, track, pub: null, stop: () => (running = false) };
    this.conns[ch] = conn;
    this.log(`🔌 ${this.tag(ch)} bağlandı`);

    // Ses üreteci: 1,2 sn ton + 2 sn sessizlik, sonsuza dek (captureFrame kuyrukla tempo tutar).
    void (async () => {
      let n = 0;
      while (running) {
        const data = new Int16Array(CHUNK);
        const speaking = this.freq !== null && n % 32 < 12;
        if (speaking) {
          for (let i = 0; i < CHUNK; i++) {
            const t = (n * CHUNK + i) / RATE;
            data[i] = Math.round(Math.sin(2 * Math.PI * this.freq! * t) * 6000);
          }
        }
        n++;
        try {
          await source.captureFrame(new AudioFrame(data, RATE, 1, CHUNK));
        } catch {
          await new Promise((r) => setTimeout(r, 100));
        }
      }
    })();

    // Yayın denetimi: izin varsa yayınla; sunucu kaldırırsa izin dönünce yeniden dener.
    void (async () => {
      while (running) {
        if (!conn.pub && this.allowed[ch]) {
          try {
            const opts = new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE });
            conn.pub = await Promise.race([
              room.localParticipant!.publishTrack(track, opts),
              new Promise<never>((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 3000)),
            ]);
            this.log(`🎙 ${this.tag(ch)} konuşabiliyor`);
          } catch {
            /* izin yok: sessiz bekle */
          }
        }
        await new Promise((r) => setTimeout(r, 700));
      }
    })();
  }

  private drop(ch: VoiceChannel) {
    const c = this.conns[ch];
    if (!c) return;
    delete this.conns[ch];
    c.stop();
    void c.room.disconnect();
    this.log(`⏏ ${this.tag(ch)} ayrıldı`);
  }

  close() {
    this.want('main', false);
    this.want('night', false);
  }
}
