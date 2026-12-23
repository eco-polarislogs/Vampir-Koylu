import { z } from 'zod';
import { LIMITS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from './constants';
import type { ChatChannel, ChatHistory, ChatMessage, ChatPayload, ReportPayload } from './chat';
import { REACTION_IDS, type ReactionId } from './reactions';
import type { EngineError, Environment, GameModeId, PlayerId, RoomCode } from './domain';

/**
 * Socket.io olay sözleşmesi. Her istemci → sunucu yükü (payload) bir Zod şemasına sahiptir;
 * sunucu gelen her mesajı doğrular, istemci aynı şemayı form doğrulamasında kullanabilir.
 */

/* ───────────────────────── sistem ───────────────────────── */

export const HelloPayload = z.object({
  protocolVersion: z.number().int(),
  /**
   * Cihazda saklanan GİZLİ oturum anahtarı. Herkese görünen `playerId` bundan türetilir;
   * böylece başkasının id'sini bilen biri onun koltuğunu (ve rolünü) ele geçiremez.
   */
  sessionToken: z.string().uuid().optional(),
});
export type HelloPayload = z.infer<typeof HelloPayload>;

export interface HelloResult {
  playerId: PlayerId;
  sessionToken: string;
  serverTime: number;
  /** Oyuncu hâlâ bir odadaysa (yeniden bağlanma) o odanın kodu; görünüm ayrıca gelir. */
  roomCode: RoomCode | null;
}

/* ───────────────────────── oda ───────────────────────── */

export const NicknameSchema = z.string().trim().min(LIMITS.nicknameMin).max(LIMITS.nicknameMax);
export const AvatarSchema = z.string().regex(/^[a-z0-9_-]{1,24}$/);
export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH)
  .refine((c) => [...c].every((ch) => ROOM_CODE_ALPHABET.includes(ch)));
export const EnvironmentSchema = z.enum(['LOCAL', 'ONLINE']);
const PlayerIdSchema = z.string().min(1).max(64);

export const CreateRoomPayload = z.object({
  nickname: NicknameSchema,
  avatar: AvatarSchema,
  environment: EnvironmentSchema.default('LOCAL'),
});
export type CreateRoomPayload = z.input<typeof CreateRoomPayload>;
/** Sunucuda doğrulanmış (varsayılanları doldurulmuş) hali */
export type CreateRoomData = z.output<typeof CreateRoomPayload>;

export const JoinRoomPayload = z.object({
  code: RoomCodeSchema,
  nickname: NicknameSchema,
  avatar: AvatarSchema,
});
export type JoinRoomPayload = z.input<typeof JoinRoomPayload>;
export type JoinRoomData = z.output<typeof JoinRoomPayload>;

const timer = z.number().int().min(3).max(900);
export const VVSettingsPatch = z
  .object({
    /** null = oyuncu sayısına göre otomatik */
    vampireCount: z.number().int().min(1).max(8).nullable(),
    timers: z
      .object({
        revealSec: timer,
        nightSec: timer,
        announceSec: timer,
        discussionSec: timer,
        votingSec: timer,
        voteResultSec: timer,
        proposalSec: timer,
        proposalCooldownSec: timer,
        hunterSec: timer,
      })
      .partial()
      .strict(),
    /** Özel roller (Doktor, Gözcü, Avcı, Soytarı) açık/kapalı */
    roles: z
      .object({
        doctor: z.boolean(),
        seer: z.boolean(),
        hunter: z.boolean(),
        jester: z.boolean(),
      })
      .partial()
      .strict(),
    tieRule: z.enum(['NO_ELIMINATION', 'REVOTE_TIED']),
    revealRoleOnDeath: z.boolean(),
    decoyNightTask: z.boolean(),
    openBallots: z.boolean(),
  })
  .partial()
  .strict();

export const SpySettingsPatch = z
  .object({
    spyCount: z.union([z.literal(1), z.literal(2)]),
    timers: z
      .object({
        revealSec: timer,
        questioningSec: timer,
        votingSec: timer,
        finalVoteSec: timer,
        voteResultSec: timer,
        proposalSec: timer,
        proposalCooldownSec: timer,
      })
      .partial()
      .strict(),
  })
  .partial()
  .strict();
export type SpySettingsPatchData = z.output<typeof SpySettingsPatch>;

export const UpdateSettingsPayload = z
  .object({
    gameMode: z.enum(['VAMPIRE_VILLAGE', 'SPY']),
    environment: EnvironmentSchema,
    /** null = sistem moderatörü */
    moderatorId: PlayerIdSchema.nullable(),
    vv: VVSettingsPatch,
    spy: SpySettingsPatch,
  })
  .partial()
  .strict();
export type UpdateSettingsPayload = z.input<typeof UpdateSettingsPayload>;
export type UpdateSettingsData = z.output<typeof UpdateSettingsPayload>;
export type VVSettingsPatchData = z.output<typeof VVSettingsPatch>;

export const KickPayload = z.object({ playerId: PlayerIdSchema });

/* ───────────────────────── oyun ───────────────────────── */

export const TargetPayload = z.object({ targetId: PlayerIdSchema });
export const BallotPayload = z.object({ targetId: z.union([z.literal('SKIP'), PlayerIdSchema]) });
export const RespondProposalPayload = z.object({ approve: z.boolean() });
export const GuessLocationPayload = z.object({ locationId: z.string().min(1).max(40) });
export const ExtendPayload = z.object({ seconds: z.number().int().min(1).max(300) });

export const ReactPayload = z.object({
  id: z.enum(REACTION_IDS),
  targetId: PlayerIdSchema.optional(),
});
export type ReactPayload = z.infer<typeof ReactPayload>;

/** Bir oyuncunun gönderdiği hazır tepki. */
export interface ReactionMessage {
  from: PlayerId;
  id: ReactionId;
  targetId?: PlayerId;
}

/* ───────────────────────── görünüm ───────────────────────── */

export interface Issue {
  code: string;
  params?: Record<string, string | number>;
}

export interface RoomPlayer {
  id: PlayerId;
  nickname: string;
  avatar: string;
  connected: boolean;
  isHost: boolean;
  /** Oyun sırasında ayrıldı — isim geçmişte görünsün diye listede kalır. */
  left: boolean;
}

/**
 * Bir oyuncuya gönderilen oda durumu. `G` oyun görünümü, `S` Vampir-Köylü ayarları, `SP` Ajan ayarları —
 * tipler motor paketinde tanımlı (shared motora bağımlı olamaz), uygulamalar somutlaştırır.
 */
export interface RoomView<G = unknown, S = unknown, SP = unknown> {
  code: RoomCode;
  me: PlayerId;
  hostId: PlayerId;
  status: 'LOBBY' | 'IN_GAME';
  players: RoomPlayer[];
  settings: {
    gameMode: GameModeId;
    environment: Environment;
    moderatorId: PlayerId | null;
    vampireCountAuto: boolean;
    vv: S;
    spy: SP;
  };
  /** Boş değilse host oyunu başlatamaz; istemci nedenleri gösterir. */
  startIssues: Issue[];
  game: G | null;
  /** Bu oyuncu şu an hangi kanala yazabilir; null = yazamaz. Yan yana odada hep null. */
  chat: ChatChannel | null;
  /** Şikâyetler üzerine bu odada yazması kapatıldı. */
  chatBlocked: boolean;
  /** Sergi ekranının yönettiği oda; değilse null. */
  show: ShowView | null;
  serverTime: number;
}

/** Sergi modu: odayı büyük ekran kurar, oyunlar kendiliğinden başlar ve art arda sürer. */
export interface ShowView {
  /** Bu cihaz büyük ekranın kendisi mi */
  isScreen: boolean;
  /** Sıradaki kendiliğinden adım: lobide oyunun başlaması, oyun sonunda lobiye dönüş */
  nextAt: number | null;
  /** Oyun sürerken katıldı: sıradaki oyunu bekliyor */
  waiting: boolean;
  /** Oyun sonunda "Bir daha" dedi */
  again: boolean;
}

/* ───────────────────────── sözleşme ───────────────────────── */

export type ErrorCode =
  | 'INVALID_PAYLOAD'
  | 'PROTOCOL_MISMATCH'
  | 'NOT_IDENTIFIED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'NOT_IN_ROOM'
  | 'NOT_HOST'
  | 'NOT_ALLOWED'
  | 'NICKNAME_TAKEN'
  | 'GAME_IN_PROGRESS'
  | 'START_BLOCKED'
  | 'RATE_LIMITED'
  /** Takma ad uygunsuz */
  | 'NICKNAME_BLOCKED'
  | 'INTERNAL'
  | EngineError;

/** Aynı ağdaki (Wi-Fi) lobide bekleyen oda — "Yakındaki odalar" listesi. */
export interface NearbyRoom {
  code: RoomCode;
  hostNickname: string;
  hostAvatar: string;
  players: number;
  gameMode: GameModeId;
}

export type AckResponse<T> = { ok: true; data: T } | { ok: false; error: ErrorCode };
export type Ack<T> = (res: AckResponse<T>) => void;

type Cmd<P> = (payload: P, ack: Ack<null>) => void;
type Bare = (ack: Ack<null>) => void;

export interface ClientToServerEvents {
  'system:hello': (payload: HelloPayload, ack: Ack<HelloResult>) => void;
  /** İstemci saat farkını (clock offset) ölçmek için — sayaçlar sunucu saatine göre çalışır. */
  'system:ping': (clientTime: number, ack: Ack<{ clientTime: number; serverTime: number }>) => void;

  'room:create': (payload: CreateRoomPayload, ack: Ack<{ code: RoomCode }>) => void;
  /** Sergi: büyük ekran oyuncu olmadan oda kurar (zaten kurduysa aynı odaya döner). */
  'show:create': (ack: Ack<{ code: RoomCode }>) => void;
  /** Sergi: oyun sonunda "Bir daha oyna". */
  'show:again': Bare;
  'room:join': (payload: JoinRoomPayload, ack: Ack<{ code: RoomCode }>) => void;
  'room:leave': Bare;
  /** Aynı Wi-Fi'daki, lobide bekleyen odalar (kod yazmadan katılmak için). */
  'room:nearby': (ack: Ack<NearbyRoom[]>) => void;
  'room:updateSettings': Cmd<UpdateSettingsPayload>;
  'room:kick': Cmd<{ playerId: PlayerId }>;
  'room:start': Bare;
  /** Oyun bittikten sonra host: aynı lobiye dön ("Tekrar Oyna"). */
  'room:returnToLobby': Bare;

  'game:ackReveal': Bare;
  'game:nightAction': Cmd<{ targetId: PlayerId }>;
  'game:proposeVote': Bare;
  'game:respondProposal': Cmd<{ approve: boolean }>;
  'game:castVote': Cmd<{ targetId: PlayerId | 'SKIP' }>;
  /** Avcı: ölünce son atış. */
  'game:hunterShoot': Cmd<{ targetId: PlayerId }>;

  /** Hazır tepki ("Bence Ali!", 😂…). Gece kapalı; hayaletlerinkini yalnızca hayaletler görür. */
  'game:react': Cmd<ReactPayload>;

  /** Online odada yazışma. Kanal o an geçerli değilse WRONG_PHASE. */
  'chat:send': Cmd<ChatPayload>;
  /** Oyuncuyu yazdıkları yüzünden bildir. Yeterli kişi bildirirse o odada yazması kapanır. */
  'chat:report': Cmd<ReportPayload>;

  'mod:advance': Bare;
  'mod:openVote': Bare;
  'mod:extend': Cmd<{ seconds: number }>;
  /** Moderatör: fazın sayacını dondur / kaldığı yerden sürdür. */
  'mod:pause': Bare;
  'mod:resume': Bare;

  /** Ajan: mekânı tahmin et (tek hak; doğruysa ajan, yanlışsa sakinler kazanır). */
  'spy:guessLocation': Cmd<{ locationId: string }>;
}

export interface ServerToClientEvents<G = unknown, S = unknown, SP = unknown> {
  'system:notice': (msg: { code: string }) => void;
  /** Tam oda görünümü — her değişiklikte yeniden gönderilir (≤16 oyuncu için birkaç KB). */
  'room:view': (view: RoomView<G, S, SP>) => void;
  'game:reaction': (msg: ReactionMessage) => void;
  'chat:message': (msg: ChatMessage) => void;
  /** Yeniden bağlanana: görmeye hakkı olduğu son mesajlar. */
  'chat:history': (msg: ChatHistory) => void;
  /** Bu cihaz artık odada değil (atıldı / oda kapandı). */
  'room:closed': (msg: { code: RoomCode; reason: 'KICKED' | 'LEFT' }) => void;
}
