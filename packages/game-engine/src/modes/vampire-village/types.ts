import type { PlayerId, RoleId, Team } from '@gece-yarisi/shared';
import type { Ballot } from '../../core/voting';

export type VVPhase =
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'DAY_ANNOUNCE'
  | 'DAY_DISCUSSION'
  | 'VOTING'
  | 'VOTE_RESULT'
  /** Avcı öldü: son atışını yapıyor */
  | 'HUNTER_SHOT'
  | 'GAME_OVER';

export interface VVTimers {
  revealSec: number;
  nightSec: number;
  announceSec: number;
  discussionSec: number;
  votingSec: number;
  voteResultSec: number;
  /** "Oylama açılsın mı?" önerisinin cevap süresi */
  proposalSec: number;
  /** Başarısız öneriden sonra yeni öneri yasağı */
  proposalCooldownSec: number;
  /** Avcının son atış süresi */
  hunterSec: number;
}

/** Açık olan özel roller (her biri bir köylünün yerine geçer). */
export interface VVRoleToggles {
  doctor: boolean;
  seer: boolean;
  hunter: boolean;
  jester: boolean;
}

export interface VVSettings {
  vampireCount: number;
  roles: VVRoleToggles;
  timers: VVTimers;
  tieRule: 'NO_ELIMINATION' | 'REVOTE_TIED';
  revealRoleOnDeath: boolean;
  /**
   * Yan yana mod: köylüler de gece sahte görev yapar ve gece ancak HERKES dokununca biter —
   * aksi halde gecenin erken bitmesi ya da kimin telefona dokunduğu vampirleri ele verir.
   */
  decoyNightTask: boolean;
  /** true: oylama sırasında canlı oy dağılımı herkese görünür; false: sonuçta açıklanır. */
  openBallots: boolean;
}

export interface Seat {
  roleId: RoleId;
  team: Team;
  alive: boolean;
  diedAtRound?: number;
  deathCause?: 'NIGHT_KILL' | 'VOTED_OUT' | 'HUNTER_SHOT' | 'LEFT';
}

export interface VoteProposal {
  id: string;
  proposedBy: PlayerId;
  approvals: PlayerId[];
  rejections: PlayerId[];
  required: number;
  expiresAt: number;
}

export interface VoteSession {
  id: string;
  /** 0 = ilk oylama, 1 = eşitlik sonrası tekrar */
  attempt: number;
  eligibleVoters: PlayerId[];
  candidates: PlayerId[];
  ballots: Record<PlayerId, Ballot>;
}

export type LogVisibility = 'PUBLIC' | 'MODERATOR' | { team: Team } | { player: PlayerId };

export type GameLogEntry =
  | { type: 'PHASE'; phase: VVPhase }
  | { type: 'NIGHT_KILL'; victim: PlayerId; roleId?: RoleId }
  | { type: 'NO_KILL' }
  | { type: 'PROTECTED'; target: PlayerId }
  | { type: 'INSPECT'; seer: PlayerId; target: PlayerId; team: Team }
  | { type: 'HUNTER_SHOT'; hunter: PlayerId; victim: PlayerId | null; roleId?: RoleId }
  | { type: 'VAMPIRE_CHOICE'; votes: Record<PlayerId, PlayerId>; target: PlayerId | null }
  | { type: 'PROPOSAL'; by: PlayerId; outcome: 'ACCEPTED' | 'REJECTED' | 'EXPIRED' }
  | {
      type: 'VOTE_RESULT';
      counts: Record<PlayerId, number>;
      skips: number;
      eliminated: PlayerId | null;
      roleId?: RoleId;
      outcome: 'ELIMINATED' | 'TIE' | 'SKIPPED' | 'REVOTE';
    }
  | { type: 'BALLOTS'; ballots: Record<PlayerId, Ballot> }
  | { type: 'PLAYER_LEFT'; playerId: PlayerId; roleId?: RoleId }
  | { type: 'GAME_END'; winner: Team };

export type LogRecord = GameLogEntry & {
  seq: number;
  round: number;
  at: number;
  visibility: LogVisibility;
};

export interface VVState {
  mode: 'VAMPIRE_VILLAGE';
  settings: VVSettings;
  phase: VVPhase;
  /** null = süresiz (oyuncu moderatör ilerletir) */
  phaseEndsAt: number | null;
  /** Moderatör süreyi duraklattıysa duraklatma anı; faz değişince sıfırlanır. */
  pausedAt: number | null;
  /** 1. gece → round 1; her yeni gece +1 */
  round: number;
  moderatorId: PlayerId | null;
  /** Oyuna katılan oyuncular, sabit sıra (moderatör hariç) */
  seatOrder: PlayerId[];
  seats: Record<PlayerId, Seat>;
  revealAcks: PlayerId[];
  /** Vampir → hedef */
  nightVotes: Record<PlayerId, PlayerId>;
  /** Köylülerin sahte görevi (yan yana modda gece kimin dokunduğu belli olmasın diye) */
  decoyMarks: Record<PlayerId, PlayerId>;
  /** Doktor → bu gece koruduğu kişi */
  protects: Record<PlayerId, PlayerId>;
  /** Doktor → önceki gece koruduğu kişi (üst üste korunamaz) */
  lastProtects: Record<PlayerId, PlayerId>;
  /** Gözcü → bu gece baktığı kişi (seçim kilitlenir) */
  inspections: Record<PlayerId, PlayerId>;
  /** Gözcü → baktığı kişi vampir mi (VAMPIRES) değil mi (VILLAGE); yalnızca gözcüye görünür */
  inspectResults: Record<PlayerId, Record<PlayerId, Team>>;
  /** Öldü, son atışı DAY_ANNOUNCE / VOTE_RESULT bitince başlayacak avcı */
  pendingHunter: PlayerId | null;
  /** HUNTER_SHOT fazındaki avcı; `after`: atıştan sonra akış nereden devam eder */
  hunter: { id: PlayerId; after: 'DAY_ANNOUNCE' | 'VOTE_RESULT'; shot: PlayerId | null } | null;
  lastNightVictim: PlayerId | null;
  proposal: VoteProposal | null;
  proposalCooldownUntil: number;
  vote: VoteSession | null;
  winner: Team | null;
  log: LogRecord[];
  /** Kimlik üretimi için sayaç (öneri/oylama id'leri) */
  nextId: number;
}

export type VVAction =
  | { type: 'ACK_REVEAL'; actor: PlayerId }
  | { type: 'NIGHT_ACTION'; actor: PlayerId; targetId: PlayerId }
  | { type: 'PROPOSE_VOTE'; actor: PlayerId }
  | { type: 'RESPOND_PROPOSAL'; actor: PlayerId; approve: boolean }
  | { type: 'CAST_VOTE'; actor: PlayerId; targetId: Ballot }
  | { type: 'HUNTER_SHOOT'; actor: PlayerId; targetId: PlayerId }
  | { type: 'MOD_ADVANCE'; actor: PlayerId }
  | { type: 'MOD_OPEN_VOTE'; actor: PlayerId }
  | { type: 'MOD_EXTEND'; actor: PlayerId; seconds: number }
  | { type: 'MOD_PAUSE'; actor: PlayerId }
  | { type: 'MOD_RESUME'; actor: PlayerId }
  | { type: 'PLAYER_LEFT'; playerId: PlayerId };
