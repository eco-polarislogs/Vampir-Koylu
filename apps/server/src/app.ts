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
  RespondProposalPayload,
  TargetPayload,
  UpdateSettingsPayload,
  type AckResponse,
  type ClientToServerEvents,
  type PlayerId,
  type RoleId,
  type ServerToClientEvents,
} from '@gece-yarisi/shared';
import type { GameSettings, GameView, Rng, SpyGameSettings } from '@gece-yarisi/game-engine';
import { realClock, type Clock } from './clock';
import { newSessionToken, playerIdFromToken } from './identity';
import { RoomManager, type Result } from './rooms/room-manager';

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
  /** Yalnızca geliştirme: Vampir-Köylü'de host bu rolü alır (telefonda rol ekranı denemek için). */
  devHostRole?: RoleId;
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
export function createGameServer(opts: GameServerOptions = {}) {
  const clock = opts.clock ?? realClock;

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
    res.writeHead(404).end();
  });

  const io: GameIO = new Server(httpServer, {
    // Mobil istemcinin tarayıcı origin'i yok; web önizlemesi için şimdilik açık.
    cors: { origin: '*' },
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

    socket.on('disconnect', () => {
      const playerId = socket.data.playerId;
      if (playerId && detach(playerId)) manager.disconnected(playerId);
    });
  });

  return { httpServer, io, manager };
}
