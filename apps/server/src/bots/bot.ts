import { io as connect, type Socket } from 'socket.io-client';
import {
  PROTOCOL_VERSION,
  type AckResponse,
  type ClientToServerEvents,
  type CreateRoomPayload,
  type PlayerId,
  type ServerToClientEvents,
  type UpdateSettingsPayload,
} from '@gece-yarisi/shared';
import {
  createRng,
  type GameSettings,
  type GameView,
  type Rng,
  type SpyGameSettings,
  type SPY,
} from '@gece-yarisi/game-engine';
import type { AppRoomView } from '../rooms/room-manager';

type BotSocket = Socket<
  ServerToClientEvents<GameView, GameSettings, SpyGameSettings>,
  ClientToServerEvents
>;

/** Botun bir sonraki hamlesi: olay adı + yük. `key` aynı hamleyi tekrar denememek için. */
export type BotMove =
  | { key: string; event: 'game:ackReveal' | 'game:proposeVote' }
  | { key: string; event: 'game:nightAction'; payload: { targetId: PlayerId } }
  | { key: string; event: 'game:respondProposal'; payload: { approve: boolean } }
  | { key: string; event: 'game:castVote'; payload: { targetId: PlayerId | 'SKIP' } }
  | { key: string; event: 'game:hunterShoot'; payload: { targetId: PlayerId } };

/**
 * Saf karar fonksiyonu: görünüme bakıp ne yapılacağına karar verir.
 * Strateji bilinçli olarak basit — amaç kuralları değil sunucuyu uçtan uca sınamak.
 */
export function decide(
  view: AppRoomView,
  rng: Rng,
  spare: readonly string[] = [],
  passive = false,
  hunt: readonly string[] = [],
): BotMove | null {
  const g = view.game;
  if (!g || g.me.kind !== 'PLAYER') return null;
  // Pasif bot: yalnızca hazır olur ve gece hamlesi yapar; öneri/oy vermez (süreleri elle sınamak için).
  if (passive && !['ROLE_REVEAL', 'NIGHT', 'HUNTER_SHOT'].includes(g.phase)) return null;
  if (g.mode === 'SPY') return decideSpy(view, g, rng);
  const me = g.me;
  const tag = `${g.round}:${g.phase}`;
  const others = g.players.filter((p) => p.alive && p.id !== me.id).map((p) => p.id);
  const choose = (ids: PlayerId[]) => (ids.length ? ids[rng.int(ids.length)]! : null);

  switch (g.phase) {
    case 'ROLE_REVEAL':
      return g.players.find((p) => p.id === me.id)?.ready
        ? null
        : { key: tag, event: 'game:ackReveal' };

    case 'HUNTER_SHOT': {
      if (!g.hunter?.canShoot) return null;
      const spared = new Set(
        view.players.filter((p) => spare.includes(p.nickname)).map((p) => p.id),
      );
      const pool = others.filter((id) => !spared.has(id));
      const targetId = choose(pool.length ? pool : others);
      return targetId ? { key: tag, event: 'game:hunterShoot', payload: { targetId } } : null;
    }

    case 'NIGHT': {
      if (!me.alive || !g.night || g.night.myTarget) return null;
      if (me.roleId === 'doctor') {
        const pool = [me.id, ...others].filter((id) => id !== g.night!.blocked);
        const targetId = choose(pool);
        return targetId ? { key: tag, event: 'game:nightAction', payload: { targetId } } : null;
      }
      if (me.roleId === 'seer') {
        const unseen = others.filter((id) => !(id in (me.inspections ?? {})));
        const targetId = choose(unseen.length ? unseen : others);
        return targetId ? { key: tag, event: 'game:nightAction', payload: { targetId } } : null;
      }
      if (me.team === 'VAMPIRES') {
        // Müttefik bir hedef seçtiyse ona katıl — vampirler hızla anlaşır.
        const allied = Object.values(g.night.allyTargets ?? {}).find(
          (id) => !spare.includes(view.players.find((p) => p.id === id)?.nickname ?? ''),
        );
        // spare: test sırasında belirli oyuncuları (ör. telefondaki insan) gece hedef alma.
        const spared = new Set(
          view.players.filter((p) => spare.includes(p.nickname)).map((p) => p.id),
        );
        const all = others.filter((id) => !me.allies.includes(id));
        const prey = all.some((id) => !spared.has(id)) ? all.filter((id) => !spared.has(id)) : all;
        // hunt: test için belirli oyuncuyu (ör. telefondaki avcıyı) hedef al.
        const hunted = all.find((id) =>
          hunt.includes(view.players.find((p) => p.id === id)?.nickname ?? ''),
        );
        const targetId = hunted ?? allied ?? choose(prey);
        return targetId ? { key: tag, event: 'game:nightAction', payload: { targetId } } : null;
      }
      if (!g.settings.decoyNightTask) return null;
      const targetId = choose(others);
      return targetId ? { key: tag, event: 'game:nightAction', payload: { targetId } } : null;
    }

    case 'DAY_DISCUSSION': {
      if (!me.alive) return null;
      const p = g.proposal;
      if (p) {
        return p.myResponse
          ? null
          : { key: `${tag}:${p.id}`, event: 'game:respondProposal', payload: { approve: true } };
      }
      // Yalnızca yaşayan ilk oyuncu önerir; diğerleri onaylar.
      const firstAlive = g.players.find((pl) => pl.alive)?.id;
      if (firstAlive !== me.id || view.serverTime < g.proposalCooldownUntil) return null;
      return { key: `${tag}:propose:${g.proposalCooldownUntil}`, event: 'game:proposeVote' };
    }

    case 'VOTING': {
      const v = g.vote;
      if (!v || !v.canVote) return null;
      const pool = v.candidates.filter((id) => id !== me.id && !me.allies.includes(id));
      const targetId = choose(pool) ?? 'SKIP';
      return { key: `${tag}:${v.id}`, event: 'game:castVote', payload: { targetId } };
    }

    default:
      return null;
  }
}

/**
 * Ajan modu: hazır ol, (yaşayan ilk oyuncuysan) öneri yap, önerileri onayla, rastgele oy ver.
 * Ajan botu mekân TAHMİN ETMEZ — telefonda insanla oynarken oyunu bot bitirmesin.
 */
function decideSpy(view: AppRoomView, g: SPY.SpyPlayerView, rng: Rng): BotMove | null {
  const me = g.me;
  const tag = `${g.round}:${g.phase}`;
  const choose = (ids: PlayerId[]) => (ids.length ? ids[rng.int(ids.length)]! : null);
  switch (g.phase) {
    case 'ROLE_REVEAL':
      return g.players.find((p) => p.id === me.id)?.ready
        ? null
        : { key: tag, event: 'game:ackReveal' };
    case 'SPY_QUESTIONING': {
      if (!me.alive) return null;
      const p = g.proposal;
      if (p) {
        return p.myResponse
          ? null
          : { key: `${tag}:${p.id}`, event: 'game:respondProposal', payload: { approve: true } };
      }
      const firstAlive = g.players.find((pl) => pl.alive)?.id;
      if (firstAlive !== me.id || view.serverTime < g.proposalCooldownUntil) return null;
      return { key: `${tag}:propose:${g.proposalCooldownUntil}`, event: 'game:proposeVote' };
    }
    case 'VOTING':
    case 'SPY_FINAL_VOTE': {
      const v = g.vote;
      if (!v || !v.canVote) return null;
      const targetId = choose(v.candidates.filter((id) => id !== me.id)) ?? 'SKIP';
      return { key: `${tag}:${v.id}`, event: 'game:castVote', payload: { targetId } };
    }
    default:
      return null;
  }
}

export interface BotOptions {
  url: string;
  nickname: string;
  avatar?: string;
  seed?: number;
  /** false: bot oyunda kendiliğinden hamle yapmaz (testte elle sürmek için). */
  autoplay?: boolean;
  onView?: (view: AppRoomView) => void;
  /** Gece hedef alınmayacak takma adlar (telefonla elle test için). */
  spare?: string[];
  /** true: öneri yapmaz, oy vermez — moderatör/süre testleri için. */
  passive?: boolean;
  /** Vampir botların gece öncelikle hedef alacağı takma adlar (test için). */
  hunt?: string[];
}

/** Gerçek bir istemci gibi bağlanan sahte oyuncu. */
export class Bot {
  readonly socket: BotSocket;
  readonly nickname: string;
  playerId: PlayerId = '';
  sessionToken = '';
  /** Yeniden bağlanınca hello'nun dönen oda kodu (test için). */
  lastHello: { roomCode: string | null } | null = null;
  view: AppRoomView | null = null;
  /** Son ağ etkinliğinin (gerçek) zamanı — testler "sakinleşti mi" diye bakar. */
  lastActivity = Date.now();
  pending = 0;
  readonly errors: { event: string; error: string }[] = [];

  private readonly rng: Rng;
  private readonly tried = new Set<string>();
  private readonly opts: BotOptions;

  private constructor(opts: BotOptions) {
    this.opts = opts;
    this.nickname = opts.nickname;
    this.rng = createRng(opts.seed ?? 1);
    this.socket = connect(opts.url, { transports: ['websocket'], forceNew: true });
    this.socket.on('room:view', (view) => {
      // Lobiye dönüldüyse (Tekrar Oyna) yeni oyunda aynı hamle anahtarları tekrar geçerli.
      if (!view.game) this.tried.clear();
      this.view = view;
      this.lastActivity = Date.now();
      opts.onView?.(view);
      if (opts.autoplay !== false) this.think();
    });
    // Gerçek istemci gibi: yeniden bağlanınca aynı anahtarla kendini tanıt.
    this.socket.on('connect', () => {
      if (!this.sessionToken) return;
      void this.call('system:hello', {
        protocolVersion: PROTOCOL_VERSION,
        sessionToken: this.sessionToken,
      }).then((r) => (this.lastHello = r));
    });
    this.socket.on('room:closed', () => {
      this.view = null;
      this.lastActivity = Date.now();
    });
  }

  static async connect(opts: BotOptions): Promise<Bot> {
    const bot = new Bot(opts);
    await new Promise<void>((resolve, reject) => {
      bot.socket.once('connect', () => resolve());
      bot.socket.once('connect_error', reject);
    });
    const res = await bot.call('system:hello', { protocolVersion: PROTOCOL_VERSION });
    bot.playerId = res.playerId;
    bot.sessionToken = res.sessionToken;
    bot.lastHello = res;
    return bot;
  }

  get avatar() {
    return this.opts.avatar ?? 'bat';
  }

  async create(environment: CreateRoomPayload['environment'] = 'LOCAL') {
    const res = await this.call('room:create', {
      nickname: this.nickname,
      avatar: this.avatar,
      environment,
    });
    return res.code;
  }

  async join(code: string) {
    await this.call('room:join', { code, nickname: this.nickname, avatar: this.avatar });
  }

  updateSettings(patch: UpdateSettingsPayload) {
    return this.call('room:updateSettings', patch);
  }

  start() {
    return this.call('room:start');
  }

  /** Yazabildiği kanala bir mesaj gönderir (reddedilirse sessizce geçer). */
  async say(text: string) {
    const channel = this.view?.chat;
    if (channel) await this.raw('chat:send', { channel, text });
  }

  close() {
    this.socket.close();
  }

  /** Ack'li olay gönderir; hata dönerse fırlatır. */
  async call<E extends keyof ClientToServerEvents>(
    event: E,
    ...args: unknown[]
  ): Promise<AckData<E>> {
    const res = await this.raw(event, ...args);
    if (!res.ok) throw new Error(`${this.nickname} ${event}: ${res.error}`);
    return res.data as AckData<E>;
  }

  /** Ack'li olay gönderir, yanıtı olduğu gibi döner. */
  async raw(event: keyof ClientToServerEvents, ...args: unknown[]): Promise<AckResponse<unknown>> {
    this.pending++;
    try {
      const s = this.socket.timeout(5_000);
      const emit = s.emitWithAck as (ev: string, ...a: unknown[]) => Promise<AckResponse<unknown>>;
      return await emit.apply(s, [event, ...args]);
    } finally {
      this.pending--;
      this.lastActivity = Date.now();
    }
  }

  private think() {
    if (!this.view || this.pending > 0) return;
    // Sergi: botlar hep bir daha oynar.
    if (this.view.show && this.view.game?.phase === 'GAME_OVER' && !this.view.show.again) {
      void this.raw('show:again');
      return;
    }
    const move = decide(this.view, this.rng, this.opts.spare, this.opts.passive, this.opts.hunt);
    if (!move || this.tried.has(move.key)) return;
    this.tried.add(move.key);
    const args = 'payload' in move ? [move.payload] : [];
    void this.raw(move.event, ...args).then((res) => {
      if (!res.ok) this.errors.push({ event: move.event, error: res.error });
      // Ack beklerken gelen görünümler kaçırılmış olabilir: son görünümle tekrar düşün.
      this.think();
    });
  }
}

type AckData<E extends keyof ClientToServerEvents> =
  Parameters<ClientToServerEvents[E]> extends [...unknown[], infer A]
    ? A extends (res: AckResponse<infer T>) => void
      ? T
      : never
    : never;
