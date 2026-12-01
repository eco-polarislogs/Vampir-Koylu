import type { PlayerId, Team } from '@gece-yarisi/shared';
import type { Ballot } from '../../core/voting';

export type SpyPhase =
  | 'ROLE_REVEAL'
  | 'SPY_QUESTIONING'
  /** Sorgu sırasında kabul edilen öneriyle açılan suçlama oylaması (sorgu sayacı durur) */
  | 'VOTING'
  /** Sorgu süresi bitince zorunlu son oylama */
  | 'SPY_FINAL_VOTE'
  | 'VOTE_RESULT'
  | 'GAME_OVER';

export interface SpyTimers {
  revealSec: number;
  questioningSec: number;
  votingSec: number;
  finalVoteSec: number;
  voteResultSec: number;
  proposalSec: number;
  proposalCooldownSec: number;
}

export interface SpySettings {
  spyCount: 1 | 2;
  timers: SpyTimers;
}

export interface SpySeat {
  roleId: 'spy' | 'agent';
  team: 'SPY' | 'AGENTS';
  /** Sakinin mekândaki rolü ("Cerrah"); ajanda null */
  locationRole: string | null;
  /** Suçlama oylamasıyla yakalanan ajan: oyunda kalır ama oy veremez/tahmin edemez */
  caught: boolean;
  /** Oyundan ayrıldıysa false */
  active: boolean;
}

export interface SpyVoteSession {
  id: string;
  kind: 'ACCUSE' | 'FINAL';
  eligibleVoters: PlayerId[];
  candidates: PlayerId[];
  ballots: Record<PlayerId, Ballot>;
}

export type SpyEndReason =
  | 'SPY_CAUGHT'
  | 'WRONG_ACCUSATION'
  | 'GUESS_CORRECT'
  | 'GUESS_WRONG'
  | 'FINAL_VOTE_CAUGHT'
  | 'FINAL_VOTE_MISSED'
  | 'SPY_LEFT'
  | 'TOO_FEW_PLAYERS';

export type SpyLogEntry =
  | { type: 'PHASE'; phase: SpyPhase }
  | { type: 'PROPOSAL'; by: PlayerId; outcome: 'ACCEPTED' | 'REJECTED' | 'EXPIRED' }
  | {
      type: 'VOTE_RESULT';
      kind: 'ACCUSE' | 'FINAL';
      counts: Record<PlayerId, number>;
      skips: number;
      accused: PlayerId | null;
      /** Yalnızca suçlanan biri varsa: ajan mıydı? */
      wasSpy?: boolean;
      outcome: 'CAUGHT' | 'WRONG' | 'NO_MAJORITY';
    }
  | { type: 'SPY_GUESS'; spy: PlayerId; locationId: string; correct: boolean }
  | { type: 'PLAYER_LEFT'; playerId: PlayerId }
  | { type: 'GAME_END'; winner: Team; reason: SpyEndReason };

export type SpyLogRecord = SpyLogEntry & { seq: number; at: number };

export interface SpyProposal {
  id: string;
  proposedBy: PlayerId;
  approvals: PlayerId[];
  rejections: PlayerId[];
  required: number;
  expiresAt: number;
}

export interface SpyState {
  mode: 'SPY';
  settings: SpySettings;
  phase: SpyPhase;
  phaseEndsAt: number | null;
  /** Suçlama oylaması sürerken durdurulan sorgu süresinin kalanı (ms) */
  questioningRemainingMs: number | null;
  /** Ajan modunda oyuncu-moderatör yok; sunucu tek tip okuyabilsin diye alan var */
  moderatorId: null;
  seatOrder: PlayerId[];
  seats: Record<PlayerId, SpySeat>;
  locationId: string;
  /** İlk soruyu soran oyuncu (rastgele) */
  firstAsker: PlayerId;
  revealAcks: PlayerId[];
  proposal: SpyProposal | null;
  proposalCooldownUntil: number;
  vote: SpyVoteSession | null;
  /** Oylama sonucu gösterilirken bekleyen bitiş (sonuç ekranından sonra oyun biter) */
  pendingEnd: { winner: Team; reason: SpyEndReason } | null;
  winner: Team | null;
  endReason: SpyEndReason | null;
  log: SpyLogRecord[];
  nextId: number;
}

export type SpyAction =
  | { type: 'ACK_REVEAL'; actor: PlayerId }
  | { type: 'PROPOSE_VOTE'; actor: PlayerId }
  | { type: 'RESPOND_PROPOSAL'; actor: PlayerId; approve: boolean }
  | { type: 'CAST_VOTE'; actor: PlayerId; targetId: Ballot }
  | { type: 'GUESS_LOCATION'; actor: PlayerId; locationId: string }
  | { type: 'PLAYER_LEFT'; playerId: PlayerId };
