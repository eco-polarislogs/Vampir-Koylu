import type { PlayerId, Team } from '@gece-yarisi/shared';
import { clone } from '../../core/clone';
import { pick, shuffle } from '../../core/rng';
import type { EngineContext, EngineError, GameMode, ReduceResult } from '../../core/types';
import { majorityOf, SKIP, tally } from '../../core/voting';
import { agent, spy } from '../../roles';
import { LOCATIONS, locationById } from './locations.tr';
import { validateSpySettings } from './settings';
import type {
  SpyAction,
  SpyEndReason,
  SpyLogEntry,
  SpyPhase,
  SpySeat,
  SpySettings,
  SpyState,
} from './types';

/* ───────────────────────── yardımcılar ───────────────────────── */

const isIn = (s: SpyState, id: PlayerId) => s.seats[id]?.active === true;
/** Oyunda söz hakkı olanlar: ayrılmamış ve yakalanmamış */
const inPlay = (s: SpyState) => s.seatOrder.filter((id) => isIn(s, id) && !s.seats[id]!.caught);
const liveSpies = (s: SpyState) => inPlay(s).filter((id) => s.seats[id]!.roleId === 'spy');
const liveAgents = (s: SpyState) => inPlay(s).filter((id) => s.seats[id]!.roleId === 'agent');

function log(s: SpyState, entry: SpyLogEntry, now: number) {
  s.log.push({ ...entry, seq: s.log.length, at: now });
}

const newId = (s: SpyState, prefix: string) => `${prefix}${s.nextId++}`;

function durationMs(s: SpyState, phase: SpyPhase): number | null {
  const t = s.settings.timers;
  switch (phase) {
    case 'ROLE_REVEAL':
      return t.revealSec * 1000;
    case 'SPY_QUESTIONING':
      return t.questioningSec * 1000;
    case 'VOTING':
      return t.votingSec * 1000;
    case 'SPY_FINAL_VOTE':
      return t.finalVoteSec * 1000;
    case 'VOTE_RESULT':
      return t.voteResultSec * 1000;
    case 'GAME_OVER':
      return null;
  }
}

function enter(s: SpyState, phase: SpyPhase, now: number, durationOverride?: number) {
  s.phase = phase;
  const d = durationOverride ?? durationMs(s, phase);
  s.phaseEndsAt = d === null ? null : now + d;
  log(s, { type: 'PHASE', phase }, now);
}

function finish(s: SpyState, winner: Team, reason: SpyEndReason, now: number) {
  s.winner = winner;
  s.endReason = reason;
  s.proposal = null;
  s.vote = null;
  s.pendingEnd = null;
  s.questioningRemainingMs = null;
  enter(s, 'GAME_OVER', now);
  log(s, { type: 'GAME_END', winner, reason }, now);
}

/* ───────────────────────── faz geçişleri ───────────────────────── */

/** Sorguya (yeniden) başla: oylama için durdurulan süre kaldığı yerden devam eder. */
function resumeQuestioning(s: SpyState, now: number) {
  const remaining = s.questioningRemainingMs;
  s.questioningRemainingMs = null;
  s.proposalCooldownUntil = 0;
  if (remaining !== null && remaining <= 0) return openVote(s, 'FINAL', now);
  enter(s, 'SPY_QUESTIONING', now, remaining ?? undefined);
}

function openVote(s: SpyState, kind: 'ACCUSE' | 'FINAL', now: number) {
  if (kind === 'ACCUSE' && s.phase === 'SPY_QUESTIONING' && s.phaseEndsAt !== null) {
    s.questioningRemainingMs = Math.max(0, s.phaseEndsAt - now);
  }
  if (kind === 'FINAL') s.questioningRemainingMs = 0;
  const voters = inPlay(s);
  s.proposal = null;
  s.vote = { id: newId(s, 'v'), kind, eligibleVoters: voters, candidates: voters, ballots: {} };
  enter(s, kind === 'ACCUSE' ? 'VOTING' : 'SPY_FINAL_VOTE', now);
}

const voteComplete = (s: SpyState) =>
  !!s.vote && s.vote.eligibleVoters.every((id) => id in s.vote!.ballots);

/**
 * Suçlama: tek lider ve yaşayanların salt çoğunluğu gerekir (yanlışlıkla suçlama olmasın).
 * Son oylama: en çok oy alan tek kişi suçlanır; eşitlik/pas → ajan kurtulur.
 */
function resolveVote(s: SpyState, now: number) {
  const v = s.vote!;
  const t = tally(v.ballots, v.candidates);
  const single = t.leaders.length === 1 && t.topCount > t.skips;
  const accused =
    single && (v.kind === 'FINAL' || t.topCount >= majorityOf(v.eligibleVoters.length))
      ? t.leaders[0]!
      : null;
  const base = { type: 'VOTE_RESULT' as const, kind: v.kind, counts: t.counts, skips: t.skips };

  if (!accused) {
    log(s, { ...base, accused: null, outcome: 'NO_MAJORITY' }, now);
    if (v.kind === 'FINAL') s.pendingEnd = { winner: 'SPY', reason: 'FINAL_VOTE_MISSED' };
  } else if (s.seats[accused]!.roleId === 'spy') {
    s.seats[accused]!.caught = true;
    log(s, { ...base, accused, wasSpy: true, outcome: 'CAUGHT' }, now);
    // Son oylamada yakalanan ajan oyunu bitirir; sorguda ise başka ajan kaldıysa oyun sürer.
    if (v.kind === 'FINAL' || liveSpies(s).length === 0) {
      s.pendingEnd = {
        winner: 'AGENTS',
        reason: v.kind === 'FINAL' ? 'FINAL_VOTE_CAUGHT' : 'SPY_CAUGHT',
      };
    }
  } else {
    log(s, { ...base, accused, wasSpy: false, outcome: 'WRONG' }, now);
    s.pendingEnd = {
      winner: 'SPY',
      reason: v.kind === 'FINAL' ? 'FINAL_VOTE_MISSED' : 'WRONG_ACCUSATION',
    };
  }
  s.vote = null;
  enter(s, 'VOTE_RESULT', now);
}

function afterResult(s: SpyState, now: number) {
  if (s.pendingEnd) return finish(s, s.pendingEnd.winner, s.pendingEnd.reason, now);
  resumeQuestioning(s, now);
}

function advance(s: SpyState, now: number) {
  switch (s.phase) {
    case 'ROLE_REVEAL':
      return resumeQuestioning(s, now);
    case 'SPY_QUESTIONING':
      return openVote(s, 'FINAL', now);
    case 'VOTING':
    case 'SPY_FINAL_VOTE':
      return resolveVote(s, now);
    case 'VOTE_RESULT':
      return afterResult(s, now);
    case 'GAME_OVER':
      return;
  }
}

function settleProposal(s: SpyState, now: number) {
  const p = s.proposal;
  if (!p) return;
  if (p.approvals.length >= p.required) {
    log(s, { type: 'PROPOSAL', by: p.proposedBy, outcome: 'ACCEPTED' }, now);
    openVote(s, 'ACCUSE', now);
  } else if (inPlay(s).length - p.rejections.length < p.required) {
    log(s, { type: 'PROPOSAL', by: p.proposedBy, outcome: 'REJECTED' }, now);
    s.proposal = null;
    s.proposalCooldownUntil = now + s.settings.timers.proposalCooldownSec * 1000;
  }
}

function settleCompletion(s: SpyState, now: number) {
  if (s.phase === 'ROLE_REVEAL' && inPlay(s).every((id) => s.revealAcks.includes(id))) {
    resumeQuestioning(s, now);
  } else if ((s.phase === 'VOTING' || s.phase === 'SPY_FINAL_VOTE') && voteComplete(s)) {
    resolveVote(s, now);
  } else if (s.phase === 'SPY_QUESTIONING') {
    settleProposal(s, now);
  }
}

/* ───────────────────────── reducer ───────────────────────── */

function apply(s: SpyState, a: SpyAction, ctx: EngineContext): EngineError | null {
  const { now } = ctx;
  if (s.phase === 'GAME_OVER') return 'GAME_OVER';
  const actor = 'actor' in a ? a.actor : null;
  const seat = actor ? s.seats[actor] : undefined;
  const canAct = () => {
    if (!seat) return 'NOT_A_PLAYER' as const;
    if (!seat.active || seat.caught) return 'NOT_ALIVE' as const;
    return null;
  };

  switch (a.type) {
    case 'ACK_REVEAL': {
      if (s.phase !== 'ROLE_REVEAL') return 'WRONG_PHASE';
      if (!seat) return 'NOT_A_PLAYER';
      if (s.revealAcks.includes(a.actor)) return 'ALREADY_ACTED';
      s.revealAcks.push(a.actor);
      settleCompletion(s, now);
      return null;
    }

    case 'PROPOSE_VOTE': {
      if (s.phase !== 'SPY_QUESTIONING') return 'WRONG_PHASE';
      const e = canAct();
      if (e) return e;
      if (s.proposal) return 'PROPOSAL_ACTIVE';
      if (now < s.proposalCooldownUntil) return 'COOLDOWN';
      s.proposal = {
        id: newId(s, 'p'),
        proposedBy: a.actor,
        approvals: [a.actor],
        rejections: [],
        required: majorityOf(inPlay(s).length),
        expiresAt: now + s.settings.timers.proposalSec * 1000,
      };
      settleProposal(s, now);
      return null;
    }

    case 'RESPOND_PROPOSAL': {
      if (s.phase !== 'SPY_QUESTIONING') return 'WRONG_PHASE';
      const p = s.proposal;
      if (!p) return 'NO_PROPOSAL';
      const e = canAct();
      if (e) return e;
      if (p.approvals.includes(a.actor) || p.rejections.includes(a.actor)) return 'ALREADY_ACTED';
      (a.approve ? p.approvals : p.rejections).push(a.actor);
      settleProposal(s, now);
      return null;
    }

    case 'CAST_VOTE': {
      if ((s.phase !== 'VOTING' && s.phase !== 'SPY_FINAL_VOTE') || !s.vote) return 'WRONG_PHASE';
      const v = s.vote;
      if (!seat) return 'NOT_A_PLAYER';
      if (!v.eligibleVoters.includes(a.actor)) return 'NOT_ALIVE';
      if (a.actor in v.ballots) return 'ALREADY_ACTED';
      if (a.targetId !== SKIP && (!v.candidates.includes(a.targetId) || a.targetId === a.actor)) {
        return 'INVALID_TARGET';
      }
      v.ballots[a.actor] = a.targetId;
      if (voteComplete(s)) resolveVote(s, now);
      return null;
    }

    case 'GUESS_LOCATION': {
      // Ajan sorgu sırasında ya da son oylamada (son şans) tahmin edebilir; tek hak.
      if (s.phase !== 'SPY_QUESTIONING' && s.phase !== 'SPY_FINAL_VOTE') return 'WRONG_PHASE';
      const e = canAct();
      if (e) return e;
      if (seat!.roleId !== 'spy') return 'NOT_ALLOWED';
      if (!locationById(a.locationId)) return 'INVALID_TARGET';
      const correct = a.locationId === s.locationId;
      log(s, { type: 'SPY_GUESS', spy: a.actor, locationId: a.locationId, correct }, now);
      finish(s, correct ? 'SPY' : 'AGENTS', correct ? 'GUESS_CORRECT' : 'GUESS_WRONG', now);
      return null;
    }

    case 'PLAYER_LEFT': {
      const left = s.seats[a.playerId];
      if (!left || !left.active) return null;
      left.active = false;
      log(s, { type: 'PLAYER_LEFT', playerId: a.playerId }, now);
      s.revealAcks = s.revealAcks.filter((id) => id !== a.playerId);
      if (s.proposal) {
        const p = s.proposal;
        p.approvals = p.approvals.filter((id) => id !== a.playerId);
        p.rejections = p.rejections.filter((id) => id !== a.playerId);
        p.required = majorityOf(inPlay(s).length);
      }
      if (s.vote) {
        const v = s.vote;
        v.eligibleVoters = v.eligibleVoters.filter((id) => id !== a.playerId);
        v.candidates = v.candidates.filter((id) => id !== a.playerId);
        delete v.ballots[a.playerId];
      }
      if (s.phase !== 'VOTE_RESULT') {
        if (liveSpies(s).length === 0) {
          finish(s, 'AGENTS', 'SPY_LEFT', now);
          return null;
        }
        if (liveAgents(s).length < 2) {
          finish(s, 'SPY', 'TOO_FEW_PLAYERS', now);
          return null;
        }
      }
      settleCompletion(s, now);
      return null;
    }

    default:
      // Başka modun hamlesi (ör. gece hamlesi) bu modda geçersiz.
      return 'WRONG_PHASE';
  }
}

const fail = (error: EngineError): ReduceResult<SpyState> => ({ ok: false, error });

export const spyMode: GameMode<SpyState, SpySettings, SpyAction> = {
  id: 'SPY',
  validateSettings: validateSpySettings,

  setup(playerIds, settings, ctx) {
    const order = [...playerIds];
    const spies = new Set(shuffle(order, ctx.rng).slice(0, settings.spyCount));
    const location = pick(LOCATIONS, ctx.rng);
    // Roller karıştırılır; sakin sayısı rol sayısını aşarsa baştan tekrar eder.
    const roles = shuffle(location.roles, ctx.rng);
    const seats: Record<PlayerId, SpySeat> = {};
    let r = 0;
    for (const id of order) {
      const isSpy = spies.has(id);
      seats[id] = {
        roleId: isSpy ? spy.id : agent.id,
        team: isSpy ? 'SPY' : 'AGENTS',
        locationRole: isSpy ? null : roles[r++ % roles.length]!,
        caught: false,
        active: true,
      } as SpySeat;
    }
    const s: SpyState = {
      mode: 'SPY',
      settings: clone(settings),
      phase: 'ROLE_REVEAL',
      phaseEndsAt: null,
      questioningRemainingMs: null,
      moderatorId: null,
      seatOrder: order,
      seats,
      locationId: location.id,
      firstAsker: pick(order, ctx.rng),
      revealAcks: [],
      proposal: null,
      proposalCooldownUntil: 0,
      vote: null,
      pendingEnd: null,
      winner: null,
      endReason: null,
      log: [],
      nextId: 1,
    };
    enter(s, 'ROLE_REVEAL', ctx.now);
    return s;
  },

  reduce(state, action, ctx) {
    const draft = clone(state);
    const error = apply(draft, action, ctx);
    return error ? fail(error) : { ok: true, state: draft };
  },

  onTimer(state, ctx) {
    const s = clone(state);
    for (let i = 0; i < 16; i++) {
      const proposalAt = s.phase === 'SPY_QUESTIONING' ? (s.proposal?.expiresAt ?? null) : null;
      const phaseAt = s.phaseEndsAt;
      const proposalDue = proposalAt !== null && ctx.now >= proposalAt;
      const phaseDue = phaseAt !== null && ctx.now >= phaseAt;
      if (proposalDue && (!phaseDue || proposalAt! <= phaseAt!)) {
        const p = s.proposal!;
        log(s, { type: 'PROPOSAL', by: p.proposedBy, outcome: 'EXPIRED' }, p.expiresAt);
        s.proposalCooldownUntil = p.expiresAt + s.settings.timers.proposalCooldownSec * 1000;
        s.proposal = null;
      } else if (phaseDue) {
        advance(s, phaseAt!);
      } else {
        break;
      }
    }
    return s;
  },

  nextDeadline(s) {
    const times = [
      s.phaseEndsAt,
      s.phase === 'SPY_QUESTIONING' ? s.proposal?.expiresAt : null,
    ].filter((t): t is number => typeof t === 'number');
    return times.length ? Math.min(...times) : null;
  },

  checkWin: (s) => s.winner,
};
