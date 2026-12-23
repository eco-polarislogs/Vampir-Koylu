import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  BallotPayload,
  BRAND,
  CreateRoomPayload,
  ExtendPayload,
  GuessLocationPayload,
  HelloPayload,
  JoinRoomPayload,
  KickPayload,
  PROTOCOL_VERSION,
  ReactPayload,
  RespondProposalPayload,
  TargetPayload,
  UpdateSettingsPayload,
  VoiceChannelPayload,
  type AckResponse,
  type ClientToServerEvents,
  type PlayerId,
  type RoleId,
  type ServerToClientEvents,
} from '@gece-yarisi/shared';
import type { GameSettings, GameView, Rng, SpyGameSettings } from '@gece-yarisi/game-engine';
import { realClock, type Clock } from './clock';
import { newSessionToken, playerIdFromToken } from './identity';
import { networkKey } from './network';
import { createStaticSite } from './static-site';
import { createRateLimiter, type RateLimitOptions } from './rate-limit';
import { RoomManager, type Result } from './rooms/room-manager';
import type { VoiceService } from './voice/voice-service';

interface SocketData {
  playerId?: PlayerId;
}

type S2C = ServerToClientEvents<GameView, GameSettings, SpyGameSettings>;
export type GameIO = Server<ClientToServerEvents, S2C, never, SocketData>;
type GameSocket = Socket<ClientToServerEvents, S2C, never, SocketData>;

export interface GameServerOptions {
  clock?: Clock;
  rng?: Rng;
  graceMs?: number;
  /** Soket başına olay sınırı; verilmezse kapalı (testler hızlı oynar). */
  rateLimit?: RateLimitOptions;
  /** Fly.io gibi bir vekilin arkasındaysa istemci IP'si başlıktan okunur (Fly-Client-IP). */
  trustProxy?: boolean;
  /** Socket.io CORS origin'i; verilmezse '*' (mobil istemcinin origin'i yoktur). */
  corsOrigin?: string | string[];
  /** Yalnızca geliştirme: Vampir-Köylü'de host bu rolü alır (telefonda rol ekranı denemek için). */
  devHostRole?: RoleId;
  /** Online sesli oda (LiveKit); verilmezse ses kapalı, oyun yine çalışır. */
  voice?: VoiceService;
  /** Oyunun web sürümü + APK klasörü (expo export -p web çıktısı); yoksa yalnızca API. */
  webDir?: string;
}

/** Zod şemasının burada ihtiyaç duyulan kısmı (sunucu zod'a doğrudan bağımlı olmasın). */
interface Schema<P> {
  safeParse(input: unknown): { success: true; data: P } | { success: false };
}

const channel = (playerId: PlayerId) => `p:${playerId}`;

/**
 * HTTP + Socket.io sunucusunu oluşturur ama dinlemeye başlamaz.
 * Testler aynı fabrikayı rastgele bir portta, elle ilerletilen saatle çalıştırır.
 */
/** Mağaza kaydının istediği gizlilik politikası, sunucunun kendisinden yayınlanır. */
const PRIVACY_HTML = readFileSync(new URL('../public/gizlilik.html', import.meta.url), 'utf8');

export function createGameServer(opts: GameServerOptions = {}) {
  const clock = opts.clock ?? realClock;

  const site = createStaticSite(opts.webDir);

  const httpServer = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          app: BRAND.slug,
          protocol: PROTOCOL_VERSION,
          rooms: manager.roomCount,
        }),
      );
      return;
    }
    if (req.url === '/gizlilik' || req.url === '/privacy') {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=3600',
      });
      res.end(PRIVACY_HTML);
      return;
    }
    if (site.handle(req, res)) return;
    res.writeHead(404).end();
  });

  const io: GameIO = new Server(httpServer, {
    // Mobil istemcinin tarayıcı origin'i yok; web önizlemesi için varsayılan açık.
    cors: { origin: opts.corsOrigin ?? '*' },
    // Tüm istemci mesajları birkaç yüz bayt: büyük paketleri baştan reddet.
    maxHttpBufferSize: 16 * 1024,
  });

  const manager = new RoomManager({
    clock,
    rng: opts.rng,
    graceMs: opts.graceMs,
    devHostRole: opts.devHostRole,
    transport: {
      // Kişiye özel kanal: aynı oyuncunun birden fazla soketi (yeniden bağlanma anı) hepsi alır.
      view: (playerId, view) => io.to(channel(playerId)).emit('room:view', view),
      closed: (playerId, msg) => io.to(channel(playerId)).emit('room:closed', msg),
      reaction: (playerId, msg) => io.to(channel(playerId)).emit('game:reaction', msg),
      voice: (code, plan) => opts.voice?.sync(code, plan),
    },
  });

  /** Oyuncu başına açık soket sayısı — son soket kapanınca "bağlantı koptu" sayılır. */
  const sockets = new Map<PlayerId, number>();
  const attach = (id: PlayerId) => {
    const n = (sockets.get(id) ?? 0) + 1;
    sockets.set(id, n);
    return n === 1;
  };
  const detach = (id: PlayerId) => {
    const n = (sockets.get(id) ?? 1) - 1;
    if (n <= 0) sockets.delete(id);
    else sockets.set(id, n);
    return n <= 0;
  };

  io.on('connection', (socket: GameSocket) => {
    const net = networkKey(socket.handshake.address, socket.handshake.headers, !!opts.trustProxy);
    const allow = opts.rateLimit ? createRateLimiter(opts.rateLimit) : () => true;
    // Sınırı aşan istemci: ack'li olaylara RATE_LIMITED döner, ack'siz olaylar düşer.
    socket.use(([, ...args], next) => {
      if (allow()) return next();
      const ack = args[args.length - 1];
      if (typeof ack === 'function')
        (ack as (r: AckResponse<null>) => void)({ ok: false, error: 'RATE_LIMITED' });
    });

    socket.on('system:hello', (raw, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = HelloPayload.safeParse(raw);
      if (!parsed.success) return ack({ ok: false, error: 'INVALID_PAYLOAD' });
      if (parsed.data.protocolVersion !== PROTOCOL_VERSION) {
        return ack({ ok: false, error: 'PROTOCOL_MISMATCH' });
      }
      const sessionToken = parsed.data.sessionToken ?? newSessionToken();
      const playerId = playerIdFromToken(sessionToken);

      const previous = socket.data.playerId;
      if (previous !== playerId) {
        if (previous) {
          void socket.leave(channel(previous));
          if (detach(previous)) manager.disconnected(previous);
        }
        socket.data.playerId = playerId;
        void socket.join(channel(playerId));
        attach(playerId);
      }
      manager.setNetwork(playerId, net);
      // Ack önce: istemci kimliğini öğrensin, ardından (varsa) oda görünümü gelsin.
      const roomCode = manager.roomCodeOf(playerId);
      ack({ ok: true, data: { playerId, sessionToken, serverTime: clock.now(), roomCode } });
      if (roomCode) manager.connected(playerId);
    });

    socket.on('system:ping', (clientTime, ack) => {
      if (typeof ack !== 'function') return;
      if (typeof clientTime !== 'number') return ack({ ok: false, error: 'INVALID_PAYLOAD' });
      ack({ ok: true, data: { clientTime, serverTime: clock.now() } });
    });

    /** Kimlik + şema doğrulamasını yapan ortak sarmalayıcı. Hiçbir işleyici istisna sızdırmaz. */
    function on<P, T>(
      event: keyof ClientToServerEvents,
      schema: Schema<P> | null,
      run: (playerId: PlayerId, payload: P) => Result<T>,
    ) {
      socket.on(event, (...args: unknown[]) => {
        const ack = args[args.length - 1];
        if (typeof ack !== 'function') return;
        const reply = ack as (r: AckResponse<T>) => void;
        const playerId = socket.data.playerId;
        if (!playerId) return reply({ ok: false, error: 'NOT_IDENTIFIED' });
        let payload = undefined as P;
        if (schema) {
          const parsed = schema.safeParse(args[0]);
          if (!parsed.success) return reply({ ok: false, error: 'INVALID_PAYLOAD' });
          payload = parsed.data;
        }
        try {
          reply(run(playerId, payload));
        } catch (e) {
          console.error(`[${event}]`, e);
          reply({ ok: false, error: 'INTERNAL' });
        }
      });
    }

    on('room:create', CreateRoomPayload, (id, p) => manager.create(id, p));
    on('room:nearby', null, (id) => manager.nearby(id));
    on('room:join', JoinRoomPayload, (id, p) => manager.join(id, p));
    on('room:leave', null, (id) => manager.leave(id));
    on('room:updateSettings', UpdateSettingsPayload, (id, p) => manager.updateSettings(id, p));
    on('room:kick', KickPayload, (id, p) => manager.kick(id, p.playerId));
    on('room:start', null, (id) => manager.start(id));
    on('room:returnToLobby', null, (id) => manager.returnToLobby(id));

    on('game:ackReveal', null, (id) => manager.act(id, (actor) => ({ type: 'ACK_REVEAL', actor })));
    on('game:nightAction', TargetPayload, (id, p) =>
      manager.act(id, (actor) => ({ type: 'NIGHT_ACTION', actor, targetId: p.targetId })),
    );
    on('game:proposeVote', null, (id) =>
      manager.act(id, (actor) => ({ type: 'PROPOSE_VOTE', actor })),
    );
    on('game:respondProposal', RespondProposalPayload, (id, p) =>
      manager.act(id, (actor) => ({ type: 'RESPOND_PROPOSAL', actor, approve: p.approve })),
    );
    on('game:hunterShoot', TargetPayload, (id, p) =>
      manager.act(id, (actor) => ({ type: 'HUNTER_SHOOT', actor, targetId: p.targetId })),
    );
    on('game:castVote', BallotPayload, (id, p) =>
      manager.act(id, (actor) => ({ type: 'CAST_VOTE', actor, targetId: p.targetId })),
    );
    on('game:react', ReactPayload, (id, p) => manager.react(id, p));
    on('mod:advance', null, (id) => manager.act(id, (actor) => ({ type: 'MOD_ADVANCE', actor })));
    on('mod:openVote', null, (id) =>
      manager.act(id, (actor) => ({ type: 'MOD_OPEN_VOTE', actor })),
    );
    on('mod:extend', ExtendPayload, (id, p) =>
      manager.act(id, (actor) => ({ type: 'MOD_EXTEND', actor, seconds: p.seconds })),
    );
    on('mod:pause', null, (id) => manager.act(id, (actor) => ({ type: 'MOD_PAUSE', actor })));
    on('mod:resume', null, (id) => manager.act(id, (actor) => ({ type: 'MOD_RESUME', actor })));

    on('spy:guessLocation', GuessLocationPayload, (id, p) =>
      manager.act(id, (actor) => ({ type: 'GUESS_LOCATION', actor, locationId: p.locationId })),
    );

    socket.on('voice:ticket', (raw, ack) => {
      if (typeof ack !== 'function') return;
      const playerId = socket.data.playerId;
      if (!playerId) return ack({ ok: false, error: 'NOT_IDENTIFIED' });
      const parsed = VoiceChannelPayload.safeParse(raw);
      if (!parsed.success) return ack({ ok: false, error: 'INVALID_PAYLOAD' });
      const voice = opts.voice;
      if (!voice) return ack({ ok: false, error: 'VOICE_DISABLED' });
      const who = manager.voiceIdentity(playerId);
      if (!who.ok) return ack(who);
      voice
        .token(who.data.code, parsed.data.channel, playerId, who.data.nickname)
        .then((token) =>
          ack(
            token
              ? { ok: true, data: { url: voice.url, token } }
              : { ok: false, error: 'NOT_ALLOWED' },
          ),
        )
        .catch((e: unknown) => {
          console.error('[voice:ticket]', e);
          ack({ ok: false, error: 'INTERNAL' });
        });
    });

    on('voice:joined', VoiceChannelPayload, (id, p) => {
      const who = manager.voiceIdentity(id);
      if (!who.ok) return who;
      opts.voice?.reapply(who.data.code, p.channel, id);
      return { ok: true, data: null };
    });

    socket.on('disconnect', () => {
      const playerId = socket.data.playerId;
      if (playerId && detach(playerId)) {
        manager.disconnected(playerId);
        // Odada değilse ağ anahtarına artık gerek yok (bellek birikmesin).
        if (!manager.roomCodeOf(playerId)) manager.setNetwork(playerId, null);
      }
    });
  });

  return { httpServer, io, manager };
}
