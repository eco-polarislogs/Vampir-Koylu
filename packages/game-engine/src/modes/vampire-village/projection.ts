import type { PlayerId, RoleId, Team } from '@gece-yarisi/shared';
import { clone } from '../../core/clone';
import type { Ballot } from '../../core/voting';
import { tally } from '../../core/voting';
import type { LogRecord, Seat, VVPhase, VVState } from './types';

/**
 * İstemciye giden TEK şey budur. Burada olmayan bilgi o telefona hiç ulaşmaz.
 * Kural: başkasının rolü yalnızca (a) moderatöre, (b) oyun bittiğinde,
 * (c) vampirin müttefiklerine, (d) ölüm sonrası açıklama açıksa ölünce görünür.
 */
export interface VVPlayerView {
  mode: 'VAMPIRE_VILLAGE';
  phase: VVPhase;
  phaseEndsAt: number | null;
  round: number;
  winner: Team | null;
  settings: Pick<
    VVState['settings'],
    'tieRule' | 'revealRoleOnDeath' | 'decoyNightTask' | 'openBallots'
  >;
  moderatorId: PlayerId | null;
  /** Moderatör süreyi duraklattıysa kalan süre (ms); sayaç bu değerde donar. */
  pausedRemainingMs: number | null;
  players: {
    id: PlayerId;
    alive: boolean;
    roleId?: RoleId;
    team?: Team;
    /** Rol açılışı ekranında hazır mı (herkese görünür — gizli bilgi değil) */
    ready: boolean;
  }[];
  me: {
    id: PlayerId;
    kind: 'PLAYER' | 'MODERATOR' | 'SPECTATOR';
    alive: boolean;
    roleId?: RoleId;
    team?: Team;
    allies: PlayerId[];
    /** Yalnızca gözcüye: baktığı herkesin takımı */
    inspections: Record<PlayerId, Team> | null;
  };
  lastNightVictim: PlayerId | null;
  night: {
    myTarget: PlayerId | null;
    /** Yalnızca vampirlere: müttefiklerin canlı seçimleri */
    allyTargets: Record<PlayerId, PlayerId> | null;
    /** Yalnızca doktora: dün gece korunan, bu gece seçilemeyen kişi */
    blocked: PlayerId | null;
  } | null;
  /** HUNTER_SHOT fazında: avcı kim, kimi vurdu, bu telefon atış yapabilir mi */
  hunter: { id: PlayerId; shot: PlayerId | null; canShoot: boolean } | null;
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
    attempt: number;
    candidates: PlayerId[];
    canVote: boolean;
    myBallot: Ballot | null;
    votedCount: number;
    eligibleCount: number;
    /** openBallots ya da moderatör ise canlı dağılım; değilse null */
    liveCounts: Record<PlayerId, number> | null;
  } | null;
  log: LogRecord[];
  /** Yalnızca oyuncu-moderatöre */
  moderator: {
    seats: Record<PlayerId, Seat>;
    nightVotes: Record<PlayerId, PlayerId>;
    protects: Record<PlayerId, PlayerId>;
    inspections: Record<PlayerId, PlayerId>;
    ballots: Record<PlayerId, Ballot> | null;
  } | null;
}

function myNightTarget(s: VVState, id: PlayerId): PlayerId | null {
  switch (s.seats[id]?.roleId) {
    case 'vampire':
      return s.nightVotes[id] ?? null;
    case 'doctor':
      return s.protects[id] ?? null;
    case 'seer':
      return s.inspections[id] ?? null;
    default:
      return s.decoyMarks[id] ?? null;
  }
}

export function projectView(s: VVState, viewerId: PlayerId): VVPlayerView {
  const isMod = s.moderatorId === viewerId;
  const mySeat = s.seats[viewerId];
  const kind = isMod ? 'MODERATOR' : mySeat ? 'PLAYER' : 'SPECTATOR';
  const over = s.phase === 'GAME_OVER';
  const iAmVampire = mySeat?.team === 'VAMPIRES';

  const canSeeRole = (id: PlayerId): boolean => {
    const seat = s.seats[id]!;
    if (isMod || over || id === viewerId) return true;
    if (iAmVampire && seat.team === 'VAMPIRES') return true;
    return !seat.alive && s.settings.revealRoleOnDeath;
  };

  const allies = iAmVampire
    ? s.seatOrder.filter((id) => id !== viewerId && s.seats[id]!.team === 'VAMPIRES')
    : [];

  const canSeeLog = (r: LogRecord) => {
    if (isMod || r.visibility === 'PUBLIC') return true;
    if (r.visibility === 'MODERATOR') return false;
    if ('player' in r.visibility) return r.visibility.player === viewerId;
    return mySeat?.team === r.visibility.team;
  };

  const p = s.proposal;
  const v = s.vote;
  const showLive = !!v && (isMod || s.settings.openBallots);

  return {
    mode: 'VAMPIRE_VILLAGE',
    phase: s.phase,
    phaseEndsAt: s.phaseEndsAt,
    round: s.round,
    winner: s.winner,
    settings: {
      tieRule: s.settings.tieRule,
      revealRoleOnDeath: s.settings.revealRoleOnDeath,
      decoyNightTask: s.settings.decoyNightTask,
      openBallots: s.settings.openBallots,
    },
    moderatorId: s.moderatorId,
    pausedRemainingMs:
      s.pausedAt !== null && s.phaseEndsAt !== null
        ? Math.max(0, s.phaseEndsAt - s.pausedAt)
        : null,
    players: s.seatOrder.map((id) => {
      const seat = s.seats[id]!;
      const visible = canSeeRole(id);
      return {
        id,
        alive: seat.alive,
        ready: s.revealAcks.includes(id),
        ...(visible ? { roleId: seat.roleId, team: seat.team } : {}),
      };
    }),
    me: {
      id: viewerId,
      kind,
      alive: mySeat?.alive ?? false,
      ...(mySeat ? { roleId: mySeat.roleId, team: mySeat.team } : {}),
      allies,
      inspections: mySeat?.roleId === 'seer' ? { ...(s.inspectResults[viewerId] ?? {}) } : null,
    },
    lastNightVictim: s.phase === 'NIGHT' ? null : s.lastNightVictim,
    night:
      s.phase === 'NIGHT' && mySeat
        ? {
            myTarget: myNightTarget(s, viewerId),
            allyTargets: iAmVampire
              ? Object.fromEntries(Object.entries(s.nightVotes).filter(([id]) => id !== viewerId))
              : null,
            blocked: mySeat.roleId === 'doctor' ? (s.lastProtects[viewerId] ?? null) : null,
          }
        : null,
    hunter:
      s.phase === 'HUNTER_SHOT' && s.hunter
        ? {
            id: s.hunter.id,
            shot: s.hunter.shot,
            canShoot: s.hunter.id === viewerId && s.hunter.shot === null,
          }
        : null,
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
          attempt: v.attempt,
          candidates: [...v.candidates],
          canVote: v.eligibleVoters.includes(viewerId) && !(viewerId in v.ballots),
          myBallot: v.ballots[viewerId] ?? null,
          votedCount: Object.keys(v.ballots).length,
          eligibleCount: v.eligibleVoters.length,
          liveCounts: showLive ? tally(v.ballots, v.candidates).counts : null,
        }
      : null,
    log: s.log.filter(canSeeLog),
    moderator: isMod
      ? {
          seats: clone(s.seats),
          nightVotes: { ...s.nightVotes },
          protects: { ...s.protects },
          inspections: { ...s.inspections },
          ballots: v ? { ...v.ballots } : null,
        }
      : null,
  };
}
