import { randomInt } from 'node:crypto';
import {
  CHAT_COOLDOWN_MS,
  CHAT_HISTORY,
  isRude,
  LIMITS,
  maskRude,
  REACTION_COOLDOWN_MS,
  reactionById,
  type AckResponse,
  type ChatData,
  type ChatHistory,
  type ChatMessage,
  type CreateRoomData,
  type Environment,
  type GameModeId,
  type ErrorCode,
  type Issue,
  type JoinRoomData,
  type PlayerId,
  type NearbyRoom,
  type ReactionMessage,
  type ReactPayload,
  type ReportPayload,
  type RoleId,
  type RoomCode,
  type RoomView,
  type SpySettingsPatchData,
  type UpdateSettingsData,
  type VVSettingsPatchData,
} from '@gece-yarisi/shared';
import {
  defaultVampireCount,
  games,
  SPY,
  VV,
  type GameAction,
  type GameSettings,
  type GameState,
  type GameView,
  type ModeSettings,
  type Rng,
  type SpyGameSettings,
} from '@gece-yarisi/game-engine';
import type { Clock } from '../clock';
import { generateRoomCode } from './codes';
import { canReadChat, chatChannel, isOut } from './chat';

export type Result<T = null> = AckResponse<T>;
export type AppRoomView = RoomView<GameView, GameSettings, SpyGameSettings>;

/** Yöneticinin dış dünyaya konuştuğu tek kanal — socket katmanı bunu uygular. */
export interface Transport {
  view(playerId: PlayerId, view: AppRoomView): void;
  closed(playerId: PlayerId, msg: { code: RoomCode; reason: 'KICKED' | 'LEFT' }): void;
  /** Hazır tepki: yalnızca görmeye hakkı olanlara gönderilir. */
  reaction?(playerId: PlayerId, msg: ReactionMessage): void;
  /** Yazışma mesajı: yalnızca görmeye hakkı olanlara gönderilir. */
  chat?(playerId: PlayerId, msg: ChatMessage): void;
  /** Yeniden bağlanan oyuncunun görebildiği son mesajlar. */
  chatHistory?(playerId: PlayerId, msg: ChatHistory): void;
}

interface Member {
  id: PlayerId;
  nickname: string;
  avatar: string;
  joinedAt: number;
  connected: boolean;
  /** Oyun sırasında ayrıldı; isim geçmişte çözülsün diye lobiye dönene kadar tutulur. */
  left: boolean;
  /** Son hazır tepkinin zamanı (bekleme süresi için) */
  reactedAt?: number;
  /** Son yazışma mesajının zamanı (bekleme süresi için) */
  chattedAt?: number;
  /** Sergi ekranı: oyunu başlatabilir ama oynamaz, oyuncu listesinde görünmez. */
  screen: boolean;
  /** Sergi: oyun sonunda "Bir daha" dedi */
  again: boolean;
  chatBlocked: boolean;
  cancelGrace?: () => void;
}

interface Room {
  code: RoomCode;
  hostId: PlayerId;
  members: Map<PlayerId, Member>;
  gameMode: GameModeId;
  environment: Environment;
  moderatorId: PlayerId | null;
  /** null = oyuncu sayısına göre otomatik */
  vampireCount: number | null;
  vv: GameSettings;
  spy: SpyGameSettings;
  game: GameState | null;
  cancelTimer?: () => void;
  createdAt: number;
  /** Son mesajlar ve gönderildikleri an görmeye hakkı olanlar. Yalnızca bellekte. */
  chat: { msg: ChatMessage; to: ReadonlySet<PlayerId> }[];
  chatSeq: number;
  /** Şikâyet edilen → edenler */
  reports: Map<PlayerId, Set<PlayerId>>;
  /** Sergi: sıradaki kendiliğinden adım (başlat / lobiye dön) */
  next: { at: number; players: number; cancel: () => void } | null;
  /** Sergi: kurucu özel rollere dokunmadıysa roller kalabalığa göre kendiliğinden seçilir */
  autoRoles: boolean;
}

export interface RoomManagerOptions {
  clock: Clock;
  transport: Transport;
  /** Verilmezse kriptografik rastgelelik (rol dağıtımı tahmin edilemesin). */
  rng?: Rng;
  graceMs?: number;
  /** Yalnızca geliştirme: host'a bu rolü ver (rol açıksa, bir başkasıyla takas edilir). */
  devHostRole?: RoleId;
  /** Şikâyet kaydı (sunucu günlüğü). */
  onReport?: (report: ChatReport) => void;
}

export interface ChatReport {
  code: RoomCode;
  target: { id: PlayerId; nickname: string };
  reason: ReportPayload['reason'];
  reports: number;
  blocked: boolean;
  /** Şikâyet edilenin, şikâyet edene ulaşmış son mesajları */
  messages: string[];
}

const cryptoRng: Rng = {
  next: () => randomInt(2 ** 48) / 2 ** 48,
  int: (max) => randomInt(max),
};

const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const err = (error: ErrorCode): Result<never> => ({ ok: false, error });

type GameIntent = (actor: PlayerId) => GameAction;

/**
 * Oda yaşam döngüsü: kur/katıl/ayrıl, ayarlar, başlatma, zamanlayıcılar, yeniden bağlanma,
 * host göçü. Socket'ten habersizdir; tüm çıktılar `Transport` üzerinden gider.
 */
export class RoomManager {
  private rooms = new Map<RoomCode, Room>();
  private playerRoom = new Map<PlayerId, RoomCode>();
  private readonly clock: Clock;
  private readonly transport: Transport;
  private readonly rng: Rng;
  private readonly graceMs: number;
  private readonly devHostRole?: RoleId;
  private readonly onReport?: RoomManagerOptions['onReport'];
  /** Oyuncu → ağ anahtarı (IP karması). Yalnızca "yakındaki odalar" için. */
  private readonly networkOf = new Map<PlayerId, string>();

  constructor(opts: RoomManagerOptions) {
    this.devHostRole = opts.devHostRole;
    this.onReport = opts.onReport;
    this.clock = opts.clock;
    this.transport = opts.transport;
    this.rng = opts.rng ?? cryptoRng;
    this.graceMs = opts.graceMs ?? LIMITS.reconnectGraceMs;
  }

  /* ───────────── sorgular ───────────── */

  get roomCount() {
    return this.rooms.size;
  }

  roomCodeOf(playerId: PlayerId): RoomCode | null {
    return this.playerRoom.get(playerId) ?? null;
  }

  /** Testler ve hata ayıklama için ham oyun durumu. */
  peekGame(code: RoomCode): GameState | null {
    return this.rooms.get(code)?.game ?? null;
  }

  viewFor(playerId: PlayerId): AppRoomView | null {
    const room = this.roomOf(playerId);
    return room ? this.buildView(room, playerId) : null;
  }

  /* ───────────── yakındaki odalar (aynı Wi-Fi) ───────────── */

  setNetwork(playerId: PlayerId, key: string | null) {
    if (key) this.networkOf.set(playerId, key);
    else this.networkOf.delete(playerId);
  }

  /** Kurucusu soranla aynı ağda olan, lobide bekleyen ve dolu olmayan odalar (en yeni önce). */
  nearby(playerId: PlayerId): Result<NearbyRoom[]> {
    const key = this.networkOf.get(playerId);
    if (!key) return ok([]);
    const list: (NearbyRoom & { at: number })[] = [];
    for (const room of this.rooms.values()) {
      if (room.game !== null || room.members.has(playerId)) continue;
      if (this.networkOf.get(room.hostId) !== key) continue;
      const active = playersOf(room);
      if (active.length >= LIMITS.maxPlayers) continue;
      const host = room.members.get(room.hostId)!;
      list.push({
        code: room.code,
        hostNickname: host.nickname,
        hostAvatar: host.avatar,
        players: active.length,
        gameMode: room.gameMode,
        at: room.createdAt,
      });
    }
    return ok(
      list
        .sort((a, b) => b.at - a.at)
        .slice(0, 8)
        .map(({ at: _at, ...r }) => r),
    );
  }

  /* ───────────── bağlantı ───────────── */

  /** Oyuncunun ilk soketi bağlandı (hello). Odadaysa koltuğuna geri oturur. */
  connected(playerId: PlayerId): RoomCode | null {
    const room = this.roomOf(playerId);
    if (!room) return null;
    const m = room.members.get(playerId)!;
    m.cancelGrace?.();
    m.cancelGrace = undefined;
    m.connected = true;
    this.broadcast(room);
    if (room.chat.length > 0) {
      const messages = room.chat.filter((c) => c.to.has(playerId)).map((c) => c.msg);
      this.transport.chatHistory?.(playerId, { code: room.code, messages });
    }
    return room.code;
  }

  /** Oyuncunun son soketi koptu. Süre içinde dönmezse odadan çıkarılır. */
  disconnected(playerId: PlayerId) {
    const room = this.roomOf(playerId);
    if (!room) return;
    const m = room.members.get(playerId)!;
    m.connected = false;
    m.cancelGrace?.();
    m.cancelGrace = this.clock.schedule(this.clock.now() + this.graceFor(room, m), () => {
      m.cancelGrace = undefined;
      if (!m.connected) this.removeMember(room, playerId, 'LEFT');
    });
    this.broadcast(room);
  }

  /** Sergide telefonunu cebine koyup giden, sıradakileri bekletmesin. */
  private graceFor(room: Room, m: Member) {
    if (!screenOf(room) || m.screen) return this.graceMs;
    return Math.min(this.graceMs, room.game ? LIMITS.showGraceGameMs : LIMITS.showGraceLobbyMs);
  }

  /* ───────────── oda ───────────── */

  create(playerId: PlayerId, p: CreateRoomData): Result<{ code: RoomCode }> {
    if (isRude(p.nickname)) return err('NICKNAME_BLOCKED');
    return this.open(playerId, p, false);
  }

  /** Sergi ekranı: oyuncusuz, yan yana, kısa süreli oda. Ekran yenilenirse aynı odaya döner. */
  createShow(playerId: PlayerId): Result<{ code: RoomCode }> {
    const mine = this.roomOf(playerId);
    if (mine?.members.get(playerId)?.screen) {
      this.connected(playerId);
      return ok({ code: mine.code });
    }
    return this.open(playerId, { nickname: 'Sergi', avatar: 'moon', environment: 'LOCAL' }, true);
  }

  private open(playerId: PlayerId, p: CreateRoomData, screen: boolean) {
    this.leave(playerId);
    const now = this.clock.now();
    const code = generateRoomCode(this.rng, (c) => this.rooms.has(c));
    const room: Room = {
      code,
      hostId: playerId,
      members: new Map(),
      gameMode: 'VAMPIRE_VILLAGE',
      environment: p.environment,
      moderatorId: null,
      vampireCount: null,
      vv: VV.defaultSettings(1, p.environment),
      spy: SPY.defaultSpySettings(),
      game: null,
      createdAt: now,
      chat: [],
      chatSeq: 0,
      reports: new Map(),
      next: null,
      autoRoles: screen,
    };
    if (screen) showDefaults(room);
    room.members.set(playerId, { ...newMember(playerId, p, now), screen });
    this.rooms.set(code, room);
    this.playerRoom.set(playerId, code);
    this.broadcast(room);
    return ok({ code });
  }

  join(playerId: PlayerId, p: JoinRoomData) {
    const room = this.rooms.get(p.code);
    if (!room) return err('ROOM_NOT_FOUND');
    if (isRude(p.nickname)) return err('NICKNAME_BLOCKED');
    const existing = room.members.get(playerId);

    if (existing && !existing.left) {
      // Aynı cihaz tekrar katılıyor: takma adı/avatarı güncelle, koltuk korunur.
      if (room.game === null) {
        if (nicknameTaken(room, p.nickname, playerId)) return err('NICKNAME_TAKEN');
        existing.nickname = p.nickname;
        existing.avatar = p.avatar;
      }
      this.connected(playerId);
      return ok({ code: room.code });
    }
    // Sergide oyun sürerken de katılınır: sıradaki oyunu bekler.
    if (room.game !== null && !screenOf(room)) return err('GAME_IN_PROGRESS');
    if (playersOf(room).length >= LIMITS.maxPlayers) return err('ROOM_FULL');
    if (nicknameTaken(room, p.nickname, playerId)) return err('NICKNAME_TAKEN');

    this.leave(playerId);
    room.members.set(playerId, newMember(playerId, p, this.clock.now()));
    // Sergide odaya ilk gelen kurucu olur: ayarları telefonundan değiştirir.
    if (room.members.get(room.hostId)?.screen) room.hostId = playerId;
    this.playerRoom.set(playerId, room.code);
    this.broadcast(room);
    return ok({ code: room.code });
  }

  leave(playerId: PlayerId): Result {
    const room = this.roomOf(playerId);
    if (!room) return err('NOT_IN_ROOM');
    this.removeMember(room, playerId, 'LEFT');
    return ok(null);
  }

  kick(actor: PlayerId, target: PlayerId): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    const m = room.members.get(target);
    if (!m || m.left || target === actor) return err('NOT_ALLOWED');
    // Lobide host atar; oyun sırasında yalnızca oyuncu-moderatör (host da oyuncu, hile olur).
    const allowed = room.game === null ? actor === room.hostId : actor === room.game.moderatorId;
    if (!allowed) return err(room.game === null ? 'NOT_HOST' : 'NOT_MODERATOR');
    this.removeMember(room, target, 'KICKED');
    return ok(null);
  }

  updateSettings(actor: PlayerId, patch: UpdateSettingsData): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    if (actor !== room.hostId) return err('NOT_HOST');
    if (room.game !== null) return err('GAME_IN_PROGRESS');
    // Büyük ekran yalnızca yan yana Vampir-Köylü'yü, moderatörsüz oynatır.
    const show = !!screenOf(room);
    if (show && (patch.gameMode ?? patch.environment ?? patch.moderatorId) !== undefined)
      return err('NOT_ALLOWED');

    const mode = patch.gameMode ?? room.gameMode;
    if (patch.moderatorId !== undefined && patch.moderatorId !== null) {
      const m = room.members.get(patch.moderatorId);
      // Ajan modunda oyuncu-moderatör yok: herkes oynar.
      if (!m || m.left || mode === 'SPY') return err('NOT_ALLOWED');
    }
    if (patch.gameMode !== undefined && patch.gameMode !== room.gameMode) {
      room.gameMode = patch.gameMode;
      if (patch.gameMode === 'SPY') room.moderatorId = null;
    }
    if (patch.environment !== undefined && patch.environment !== room.environment) {
      // Kurucu tartışma süresine dokunmadıysa yeni ortamın varsayılanına geçsin.
      if (room.vv.timers.discussionSec === VV.defaultDiscussionSec(room.environment))
        room.vv.timers.discussionSec = VV.defaultDiscussionSec(patch.environment);
      room.environment = patch.environment;
      // Sahte gece görevi yan yana modun gereği; ortam değişince varsayılana dön.
      room.vv.decoyNightTask = patch.environment === 'LOCAL';
    }
    if (patch.moderatorId !== undefined) room.moderatorId = patch.moderatorId;
    if (patch.vv) applyVVPatch(room, patch.vv);
    if (patch.spy) applySpyPatch(room, patch.spy);
    if (show) {
      if (patch.vv?.roles) room.autoRoles = false;
      this.holdNext(room, LIMITS.showEditMs);
    }
    this.broadcast(room);
    return ok(null);
  }

  start(actor: PlayerId): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    // Sergide hem kurucu hem de büyük ekran başlatabilir.
    if (actor !== room.hostId && !room.members.get(actor)!.screen) return err('NOT_HOST');
    if (room.game !== null) return err('GAME_IN_PROGRESS');
    if (this.startIssues(room).length > 0) return err('START_BLOCKED');
    this.begin(room);
    return ok(null);
  }

  private begin(room: Room) {
    clearNext(room);
    pickAutoRoles(room);
    room.game = games.setup(room.gameMode, rolePlayerIds(room), modeSettings(room), {
      rng: this.rng,
      now: this.clock.now(),
      moderatorId: room.moderatorId,
    });
    if (this.devHostRole && room.game.mode === 'VAMPIRE_VILLAGE') {
      const seats = room.game.seats;
      const holder = Object.keys(seats).find((id) => seats[id]!.roleId === this.devHostRole);
      const mine = seats[room.hostId];
      if (holder && mine && holder !== room.hostId) {
        [seats[room.hostId], seats[holder]] = [seats[holder]!, mine];
      }
    }
    this.afterGameChange(room);
  }

  returnToLobby(actor: PlayerId): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    // Sergide sonuç ekranı herkesindir: süresi dolunca kendiliğinden kapanır.
    if (actor !== room.hostId || screenOf(room)) return err('NOT_HOST');
    if (!room.game) return ok(null);
    if (room.game.phase !== 'GAME_OVER') return err('GAME_IN_PROGRESS');
    this.toLobby(room);
    return ok(null);
  }

  /** Sergi: "Bir daha oyna". Demeyenler sonuç ekranından sonra odadan çıkar. */
  again(actor: PlayerId): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    if (!screenOf(room) || room.game?.phase !== 'GAME_OVER') return err('WRONG_PHASE');
    room.members.get(actor)!.again = true;
    this.broadcast(room);
    return ok(null);
  }

  private toLobby(room: Room) {
    // TODO(persistence): maç özeti burada veritabanına yazılacak.
    room.cancelTimer?.();
    if (screenOf(room) && room.game) {
      const played = room.game.seats;
      for (const m of playersOf(room)) {
        if (played[m.id] && !m.again) {
          m.cancelGrace?.();
          m.left = true;
          this.playerRoom.delete(m.id);
          this.transport.closed(m.id, { code: room.code, reason: 'LEFT' });
        }
        m.again = false;
      }
    }
    room.game = null;
    for (const m of [...room.members.values()]) if (m.left) room.members.delete(m.id);
    if (room.moderatorId && !room.members.has(room.moderatorId)) room.moderatorId = null;
    if (!room.members.has(room.hostId)) {
      room.hostId = pickNewHost(room);
      // Yeni grup, yeni kurucu: önceki grubun ayarları onlara kalmasın.
      if (screenOf(room)) showDefaults(room);
    }
    this.broadcast(room);
  }

  /**
   * Sergi: sıradaki kendiliğinden adımı ayarlar. Lobide yeterli kişi varsa geri sayım başlar,
   * yeni gelen varsa ona da zaman tanınır; oyun bitince sonuç ekranından lobiye dönülür.
   */
  private planNext(room: Room) {
    const now = this.clock.now();
    const players = playersOf(room).length;
    const over = room.game?.phase === 'GAME_OVER';
    const ready = !room.game && this.startIssues(room).every((i) => i.code === 'PLAYERS_OFFLINE');
    if (!screenOf(room) || !(over || ready)) {
      room.next?.cancel();
      room.next = null;
      return;
    }
    let at = room.next?.at ?? now + (over ? LIMITS.showEndMs : LIMITS.showStartMs);
    if (!over && room.next && players > room.next.players)
      at = Math.max(at, now + LIMITS.showJoinMs);
    if (!over && players >= LIMITS.maxPlayers) at = Math.min(at, now + LIMITS.showJoinMs);
    if (room.next?.at === at) {
      room.next.players = players;
      return;
    }
    room.next?.cancel();
    room.next = { at, players, cancel: this.clock.schedule(at, () => this.runNext(room)) };
  }

  /** Kurucu ayar yaparken geri sayım bitip oyun yarıda başlamasın. */
  private holdNext(room: Room, ms: number) {
    const at = this.clock.now() + ms;
    if (!room.next || room.next.at >= at) return;
    room.next.cancel();
    room.next = { ...room.next, at, cancel: this.clock.schedule(at, () => this.runNext(room)) };
  }

  private runNext(room: Room) {
    room.next = null;
    if (room.game) return this.toLobby(room);
    // Telefonu kapanmış olanı bekleme.
    for (const m of playersOf(room)) if (!m.connected) this.removeMember(room, m.id, 'LEFT');
    if (this.startIssues(room).length > 0) return this.broadcast(room);
    this.begin(room);
  }

  /* ───────────── oyun ───────────── */

  act(actor: PlayerId, intent: GameIntent): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    if (!room.game) return err('WRONG_PHASE');
    const res = games.reduce(room.game, intent(actor), {
      rng: this.rng,
      now: this.clock.now(),
    });
    if (!res.ok) return err(res.error);
    room.game = res.state;
    this.afterGameChange(room);
    return ok(null);
  }

  /**
   * Hazır tepki. Konuşma kurallarıyla aynı mantık: gece (ve rol açılışında) kimse "konuşamaz",
   * hayaletlerin tepkisini yalnızca ölüler ve moderatör görür — ölen, bildiğini yaşayana sızdıramaz.
   */
  react(actor: PlayerId, p: ReactPayload): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    const game = room.game;
    if (!game || game.phase === 'NIGHT' || game.phase === 'ROLE_REVEAL') return err('WRONG_PHASE');

    if (reactionById(p.id).target) {
      const t = p.targetId;
      if (!t || t === actor || !game.seats[t] || isOut(game, t)) return err('INVALID_TARGET');
    }
    const m = room.members.get(actor)!;
    const now = this.clock.now();
    if (m.reactedAt !== undefined && now - m.reactedAt < REACTION_COOLDOWN_MS)
      return err('RATE_LIMITED');
    m.reactedAt = now;

    const msg: ReactionMessage = { from: actor, id: p.id };
    if (reactionById(p.id).target) msg.targetId = p.targetId;
    const ghost = isOut(game, actor);
    for (const other of activeMembers(room)) {
      if (ghost && other.screen) continue;
      if (ghost && !isOut(game, other.id) && other.id !== game.moderatorId) continue;
      this.transport.reaction?.(other.id, msg);
    }
    return ok(null);
  }

  /** Yazışma. Mesaj yalnızca gönderildiği an o kanalı okuyabilenlere gider ve onlarda kalır. */
  chat(actor: PlayerId, p: ChatData): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    if (room.environment !== 'ONLINE') return err('NOT_ALLOWED');
    if (chatChannel(room.environment, room.game, actor) !== p.channel) return err('WRONG_PHASE');
    const m = room.members.get(actor)!;
    if (m.chatBlocked) return err('NOT_ALLOWED');
    const now = this.clock.now();
    if (m.chattedAt !== undefined && now - m.chattedAt < CHAT_COOLDOWN_MS)
      return err('RATE_LIMITED');
    m.chattedAt = now;

    const msg: ChatMessage = {
      id: ++room.chatSeq,
      from: actor,
      nickname: m.nickname,
      channel: p.channel,
      text: maskRude(p.text),
    };
    const to = new Set(
      activeMembers(room)
        .map((o) => o.id)
        .filter((id) => canReadChat(p.channel, room.game, id)),
    );
    room.chat.push({ msg, to });
    if (room.chat.length > CHAT_HISTORY) room.chat.shift();
    for (const id of to) this.transport.chat?.(id, msg);
    return ok(null);
  }

  /** Şikâyet: günlüğe yazılır; odanın üçte biri (en az iki kişi) bildirirse yazması kapanır. */
  report(actor: PlayerId, p: ReportPayload): Result {
    const room = this.roomOf(actor);
    if (!room) return err('NOT_IN_ROOM');
    const target = room.members.get(p.playerId);
    if (!target || target.screen || p.playerId === actor) return err('INVALID_TARGET');
    const by = room.reports.get(target.id) ?? new Set<PlayerId>();
    // Aynı kişi aynı oyuncuyu bir kez bildirir.
    if (by.has(actor)) return ok(null);
    by.add(actor);
    room.reports.set(target.id, by);
    const needed = Math.max(2, Math.ceil(playersOf(room).length / 3));
    if (by.size >= needed) target.chatBlocked = true;
    this.onReport?.({
      code: room.code,
      target: { id: target.id, nickname: target.nickname },
      reason: p.reason,
      reports: by.size,
      blocked: target.chatBlocked,
      messages: room.chat
        .filter((c) => c.msg.from === target.id && c.to.has(actor))
        .slice(-5)
        .map((c) => c.msg.text),
    });
    this.broadcast(room);
    return ok(null);
  }

  /* ───────────── iç işler ───────────── */

  private roomOf(playerId: PlayerId): Room | undefined {
    const code = this.playerRoom.get(playerId);
    return code ? this.rooms.get(code) : undefined;
  }

  private removeMember(room: Room, playerId: PlayerId, reason: 'KICKED' | 'LEFT') {
    const m = room.members.get(playerId);
    if (!m || m.left) return;
    m.cancelGrace?.();
    this.playerRoom.delete(playerId);
    this.transport.closed(playerId, { code: room.code, reason });

    if (room.game) {
      m.left = true;
      m.connected = false;
      const res = games.reduce(
        room.game,
        { type: 'PLAYER_LEFT', playerId },
        { rng: this.rng, now: this.clock.now() },
      );
      if (res.ok) room.game = res.state;
    } else {
      room.members.delete(playerId);
      if (room.moderatorId === playerId) room.moderatorId = null;
    }

    if (activeMembers(room).length === 0) return this.destroy(room);
    if (room.hostId === playerId) {
      room.hostId = pickNewHost(room);
      if (!room.game && room.members.get(room.hostId)!.screen) showDefaults(room);
    }
    if (room.game) this.afterGameChange(room);
    else this.broadcast(room);
  }

  private destroy(room: Room) {
    room.cancelTimer?.();
    room.next?.cancel();
    for (const m of room.members.values()) {
      m.cancelGrace?.();
      if (this.playerRoom.get(m.id) === room.code) this.playerRoom.delete(m.id);
    }
    this.rooms.delete(room.code);
  }

  /** Oyun durumu değişti: zamanlayıcıyı yeniden kur ve herkese görünüm gönder. */
  private afterGameChange(room: Room) {
    room.cancelTimer?.();
    room.cancelTimer = undefined;
    const game = room.game;
    if (game) {
      const at = games.nextDeadline(game);
      if (at !== null) {
        room.cancelTimer = this.clock.schedule(at, () => {
          room.cancelTimer = undefined;
          if (room.game !== game) return;
          // Zamanlayıcı bu vade için tetiklendi; saat birkaç ms geride kalsa bile vadeyi geçmiş say.
          const now = Math.max(this.clock.now(), at);
          room.game = games.onTimer(game, { rng: this.rng, now });
          this.afterGameChange(room);
        });
      }
    }
    this.broadcast(room);
  }

  private broadcast(room: Room) {
    if (!room.game) pickAutoRoles(room);
    this.planNext(room);
    for (const m of room.members.values()) {
      if (!m.left) this.transport.view(m.id, this.buildView(room, m.id));
    }
  }

  private startIssues(room: Room): Issue[] {
    const issues: Issue[] = games.validate(
      room.gameMode,
      modeSettings(room),
      rolePlayerIds(room),
      room.moderatorId,
    );
    const offline = playersOf(room).filter((m) => !m.connected);
    if (offline.length > 0)
      issues.push({ code: 'PLAYERS_OFFLINE', params: { count: offline.length } });
    return issues;
  }

  private buildView(room: Room, viewerId: PlayerId): AppRoomView {
    const viewer = room.members.get(viewerId);
    return {
      code: room.code,
      me: viewerId,
      hostId: room.hostId,
      status: room.game ? 'IN_GAME' : 'LOBBY',
      players: [...room.members.values()]
        .filter((m) => !m.screen)
        .map((m) => ({
          id: m.id,
          nickname: m.nickname,
          avatar: m.avatar,
          connected: m.connected,
          isHost: m.id === room.hostId,
          left: m.left,
        })),
      settings: {
        gameMode: room.game ? room.game.mode : room.gameMode,
        environment: room.environment,
        moderatorId: room.game ? room.game.moderatorId : room.moderatorId,
        vampireCountAuto: room.vampireCount === null,
        vv: room.game?.mode === 'VAMPIRE_VILLAGE' ? room.game.settings : effectiveSettings(room),
        spy: room.game?.mode === 'SPY' ? room.game.settings : room.spy,
      },
      startIssues: room.game ? [] : this.startIssues(room),
      game: room.game ? games.view(room.game, viewerId) : null,
      chat: chatChannel(room.environment, room.game, viewerId),
      chatBlocked: !!viewer?.chatBlocked,
      show: screenOf(room)
        ? {
            isScreen: !!viewer?.screen,
            nextAt: room.next?.at ?? null,
            waiting: !!room.game && !viewer?.screen && !room.game.seats[viewerId],
            again: !!viewer?.again,
          }
        : null,
      serverTime: this.clock.now(),
    };
  }
}

/* ───────────── saf yardımcılar ───────────── */

function newMember(
  id: PlayerId,
  p: Pick<CreateRoomData, 'nickname' | 'avatar'>,
  now: number,
): Member {
  return {
    id,
    nickname: p.nickname,
    avatar: p.avatar,
    joinedAt: now,
    connected: true,
    left: false,
    screen: false,
    again: false,
    chatBlocked: false,
  };
}

/** Sergide oyunlar kısa: gelen geçen beklemesin. */
const SHOW_TIMERS = { revealSec: 15, nightSec: 20, discussionSec: 75, votingSec: 20 };

/** Sergi odasının başlangıç ayarları */
function showDefaults(room: Room) {
  room.vv = VV.defaultSettings(1, room.environment);
  Object.assign(room.vv.timers, SHOW_TIMERS);
  room.vampireCount = null;
  room.autoRoles = true;
}

/** Sergi: kalabalıklaştıkça oyun renklensin. */
function pickAutoRoles(room: Room) {
  if (!room.autoRoles) return;
  const n = rolePlayerIds(room).length;
  Object.assign(room.vv.roles, { doctor: n >= 6, seer: n >= 8 });
}

/** Odadaki herkes (varsa sergi ekranı dahil). */
const activeMembers = (room: Room) => [...room.members.values()].filter((m) => !m.left);

/** Gerçek oyuncular. */
const playersOf = (room: Room) => activeMembers(room).filter((m) => !m.screen);

/** Bekleyen kendiliğinden adımı (sergi) iptal eder. */
function clearNext(room: Room) {
  room.next?.cancel();
  room.next = null;
}

const screenOf = (room: Room) => activeMembers(room).find((m) => m.screen);

const rolePlayerIds = (room: Room) =>
  playersOf(room)
    .filter((m) => m.id !== room.moderatorId)
    .map((m) => m.id);

function effectiveSettings(room: Room): GameSettings {
  return {
    ...room.vv,
    timers: { ...room.vv.timers },
    roles: { ...room.vv.roles },
    vampireCount: room.vampireCount ?? defaultVampireCount(rolePlayerIds(room).length),
  };
}

function modeSettings(room: Room): ModeSettings {
  return { vv: effectiveSettings(room), spy: { ...room.spy, timers: { ...room.spy.timers } } };
}

function nicknameTaken(room: Room, nickname: string, self: PlayerId) {
  const key = nickname.toLocaleLowerCase('tr');
  return activeMembers(room).some(
    (m) => m.id !== self && m.nickname.toLocaleLowerCase('tr') === key,
  );
}

/** Host göçü: en eski bağlı oyuncu; kimse bağlı değilse en eski oyuncu; o da yoksa sergi ekranı. */
function pickNewHost(room: Room): PlayerId {
  const players = playersOf(room).sort((a, b) => a.joinedAt - b.joinedAt);
  const candidates = players.length > 0 ? players : activeMembers(room);
  return (candidates.find((m) => m.connected) ?? candidates[0])!.id;
}

function applyVVPatch(room: Room, patch: VVSettingsPatchData) {
  if (patch.vampireCount !== undefined) room.vampireCount = patch.vampireCount;
  if (patch.timers) Object.assign(room.vv.timers, patch.timers);
  if (patch.roles) Object.assign(room.vv.roles, patch.roles);
  if (patch.tieRule !== undefined) room.vv.tieRule = patch.tieRule;
  if (patch.revealRoleOnDeath !== undefined) room.vv.revealRoleOnDeath = patch.revealRoleOnDeath;
  if (patch.decoyNightTask !== undefined) room.vv.decoyNightTask = patch.decoyNightTask;
  if (patch.openBallots !== undefined) room.vv.openBallots = patch.openBallots;
}

function applySpyPatch(room: Room, patch: SpySettingsPatchData) {
  if (patch.spyCount !== undefined) room.spy.spyCount = patch.spyCount;
  if (patch.timers) Object.assign(room.spy.timers, patch.timers);
}
