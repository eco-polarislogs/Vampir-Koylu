import type { PlayerId, Team } from '@gece-yarisi/shared';
import type { Ballot } from '../../core/voting';
import type { SpyEndReason, SpyLogRecord, SpyPhase, SpyState } from './types';

/**
 * Ajan modunda istemciye giden tek şey. Gizlilik kuralları:
 * - Mekân yalnızca sakinlere (ve oyun bitince herkese) gider — ajanın paketinde YOKTUR.
 * - Kimin ajan olduğu yalnızca yakalanınca ya da oyun bitince görünür; iki ajan birbirini bilmez.
 * - Başkasının mekân rolü oyun bitene kadar gizlidir.
 */
export interface SpyPlayerView {
  mode: 'SPY';
  phase: SpyPhase;
  phaseEndsAt: number | null;
  /** Suçlama oylaması sırasında duran sorgu süresinin kalanı (ms) — sayaçta "durdu" göstermek için */
  questioningRemainingMs: number | null;
  round: number;
  winner: Team | null;
  endReason: SpyEndReason | null;
  moderatorId: null;
  settings: { spyCount: 1 | 2 };
  players: {
    id: PlayerId;
    active: boolean;
    /** VV ekranlarıyla ortak bileşenler için: oyunda söz hakkı var mı */
    alive: boolean;
    caught: boolean;
    ready: boolean;
    roleId?: 'spy' | 'agent';
    team?: Team;
    locationRole?: string;
  }[];
  me: {
    id: PlayerId;
    kind: 'PLAYER' | 'SPECTATOR';
    alive: boolean;
    caught: boolean;
    roleId?: 'spy' | 'agent';
    team?: Team;
    /** Yalnızca sakinlerde (ya da oyun bitince) */
    locationId: string | null;
    locationRole: string | null;
    canGuess: boolean;
  };
  firstAsker: PlayerId;
  /** Oyun bitince herkese açılır */
  locationId: string | null;
  proposal: {
    id: string;
    proposedBy: PlayerId;
    required: number;
    approvals: number;
    rejections: number;
    expiresAt: number;
    myResponse: 'APPROVE' | 'REJECT' | null;
  } | null;
  proposalCooldownUntil: number;
  vote: {
    id: string;
    kind: 'ACCUSE' | 'FINAL';
    candidates: PlayerId[];
    canVote: boolean;
    myBallot: Ballot | null;
    votedCount: number;
    eligibleCount: number;
  } | null;
  log: SpyLogRecord[];
}

export function projectSpyView(s: SpyState, viewerId: PlayerId): SpyPlayerView {
  const mySeat = s.seats[viewerId];
  const over = s.phase === 'GAME_OVER';
  const iAmAgent = mySeat?.roleId === 'agent';
  const p = s.proposal;
  const v = s.vote;
  const inPlay = (id: PlayerId) => !!s.seats[id]?.active && !s.seats[id]!.caught;
  // "Tur" = kaç suçlama oylaması yapıldı (sonuç kartı/geçmiş başlıkları için)
  const round = s.log.filter((l) => l.type === 'VOTE_RESULT').length + 1;

  return {
    mode: 'SPY',
    phase: s.phase,
    phaseEndsAt: s.phaseEndsAt,
    questioningRemainingMs: s.questioningRemainingMs,
    round,
    winner: s.winner,
    endReason: s.endReason,
    moderatorId: null,
    settings: { spyCount: s.settings.spyCount },
    players: s.seatOrder.map((id) => {
      const seat = s.seats[id]!;
      const showRole = over || id === viewerId || seat.caught;
      return {
        id,
        active: seat.active,
        alive: inPlay(id),
        caught: seat.caught,
        ready: s.revealAcks.includes(id),
        ...(showRole ? { roleId: seat.roleId, team: seat.team } : {}),
        ...((over || id === viewerId) && seat.locationRole
          ? { locationRole: seat.locationRole }
          : {}),
      };
    }),
    me: {
      id: viewerId,
      kind: mySeat ? 'PLAYER' : 'SPECTATOR',
      alive: inPlay(viewerId),
      caught: mySeat?.caught ?? false,
      ...(mySeat ? { roleId: mySeat.roleId, team: mySeat.team } : {}),
      locationId: iAmAgent || over ? s.locationId : null,
      locationRole: mySeat?.locationRole ?? null,
      canGuess:
        mySeat?.roleId === 'spy' &&
        inPlay(viewerId) &&
        (s.phase === 'SPY_QUESTIONING' || s.phase === 'SPY_FINAL_VOTE'),
    },
    firstAsker: s.firstAsker,
    locationId: over ? s.locationId : null,
    proposal: p
      ? {
          id: p.id,
          proposedBy: p.proposedBy,
          required: p.required,
          approvals: p.approvals.length,
          rejections: p.rejections.length,
          expiresAt: p.expiresAt,
          myResponse: p.approvals.includes(viewerId)
            ? 'APPROVE'
            : p.rejections.includes(viewerId)
              ? 'REJECT'
              : null,
        }
      : null,
    proposalCooldownUntil: s.proposalCooldownUntil,
    vote: v
      ? {
          id: v.id,
          kind: v.kind,
          candidates: [...v.candidates],
          canVote: v.eligibleVoters.includes(viewerId) && !(viewerId in v.ballots),
          myBallot: v.ballots[viewerId] ?? null,
          votedCount: Object.keys(v.ballots).length,
          eligibleCount: v.eligibleVoters.length,
        }
      : null,
    // Ajan modunun tüm kayıtları herkese açıktır (oylar dökümü dahil); gizli bilgi kayıtta yok.
    log: [...s.log],
  };
}
