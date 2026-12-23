import type { PlayerId, Team } from '@gece-yarisi/shared';
import { clone } from '../../core/clone';
import { pick, shuffle } from '../../core/rng';
import type { EngineContext, EngineError, GameMode, ReduceResult } from '../../core/types';
import { majorityOf, SKIP, tally } from '../../core/voting';
import { doctor, hunter, jester, seer, villager, vampire } from '../../roles';
import { validateSettings } from './settings';
import type {
  GameLogEntry,
  LogVisibility,
  Seat,
  VVAction,
  VVPhase,
  VVSettings,
  VVState,
} from './types';

/* ───────────────────────── yardımcılar ───────────────────────── */

const isAlive = (s: VVState, id: PlayerId) => s.seats[id]?.alive === true;
const alivePlayers = (s: VVState) => s.seatOrder.filter((id) => isAlive(s, id));
const aliveVampires = (s: VVState) =>
  alivePlayers(s).filter((id) => s.seats[id]!.team === 'VAMPIRES');
const roleOf = (s: VVState, id: PlayerId) => s.seats[id]?.roleId;

function log(s: VVState, entry: GameLogEntry, visibility: LogVisibility, now: number) {
  s.log.push({ ...entry, seq: s.log.length, round: s.round, at: now, visibility });
}

function newId(s: VVState, prefix: string) {
  return `${prefix}${s.nextId++}`;
}

/** Fazın süresi (ms). Oyuncu moderatör varken gece ve tartışma süresizdir — o ilerletir. */
function phaseDurationMs(s: VVState, phase: VVPhase): number | null {
  const t = s.settings.timers;
  const moderated = s.moderatorId !== null;
  switch (phase) {
    case 'ROLE_REVEAL':
      return t.revealSec * 1000;
    case 'NIGHT':
      return moderated ? null : t.nightSec * 1000;
    case 'DAY_ANNOUNCE':
      return t.announceSec * 1000;
    case 'DAY_DISCUSSION':
      return moderated ? null : t.discussionSec * 1000;
    case 'VOTING':
      return t.votingSec * 1000;
    case 'VOTE_RESULT':
      return t.voteResultSec * 1000;
    case 'HUNTER_SHOT':
      return t.hunterSec * 1000;
    case 'GAME_OVER':
      return null;
  }
}

function enter(s: VVState, phase: VVPhase, now: number) {
  s.phase = phase;
  s.pausedAt = null; // duraklatma yalnızca o anki faza aittir
  const d = phaseDurationMs(s, phase);
  s.phaseEndsAt = d === null ? null : now + d;
  log(s, { type: 'PHASE', phase }, 'PUBLIC', now);
}

/** Duraklatmayı kaldırır: geçen süre kadar tüm vadeleri ileri kaydırır. */
function resume(s: VVState, now: number) {
  if (s.pausedAt === null) return;
  const pausedAt = s.pausedAt;
  const delta = Math.max(0, now - pausedAt);
  s.pausedAt = null;
  if (s.phaseEndsAt !== null) s.phaseEndsAt += delta;
  if (s.proposal) s.proposal.expiresAt += delta;
  if (s.proposalCooldownUntil > pausedAt) s.proposalCooldownUntil += delta;
}

function kill(s: VVState, id: PlayerId, cause: NonNullable<Seat['deathCause']>) {
  const seat = s.seats[id]!;
  seat.alive = false;
  seat.diedAtRound = s.round;
  seat.deathCause = cause;
  // Avcı gece ya da oylamayla ölürse duyuru/sonuç ekranından sonra son atışını yapar.
  if (seat.roleId === 'hunter' && (cause === 'NIGHT_KILL' || cause === 'VOTED_OUT')) {
    s.pendingHunter = id;
  }
}

const revealedRole = (s: VVState, id: PlayerId) =>
  s.settings.revealRoleOnDeath ? { roleId: s.seats[id]!.roleId } : {};

export function checkWin(s: VVState): Team | null {
  // Soytarı oylamayla atıldıysa amacına ulaştı: her şeyden önce o kazanır.
  const fooled = Object.values(s.seats).some(
    (x) => x.roleId === 'jester' && x.deathCause === 'VOTED_OUT',
  );
  if (fooled) return 'JESTER';
  const alive = alivePlayers(s);
  const vamps = alive.filter((id) => s.seats[id]!.team === 'VAMPIRES').length;
  if (vamps === 0) return 'VILLAGE';
  if (vamps >= alive.length - vamps) return 'VAMPIRES';
  return null;
}

function finish(s: VVState, winner: Team, now: number) {
  s.winner = winner;
  s.proposal = null;
  s.vote = null;
  enter(s, 'GAME_OVER', now);
  log(s, { type: 'GAME_END', winner }, 'PUBLIC', now);
}

/* ───────────────────────── faz geçişleri ───────────────────────── */

function startNight(s: VVState, now: number) {
  s.round += 1;
  s.nightVotes = {};
  s.decoyMarks = {};
  s.protects = {};
  s.inspections = {};
  s.lastNightVictim = null;
  enter(s, 'NIGHT', now);
}

/** Herkes gece hamlesini yaptı mı? (Doktor/gözcü gerçek hamlesiyle, köylüler sahte görevle.) */
function nightComplete(s: VVState): boolean {
  return alivePlayers(s).every((id) => {
    switch (roleOf(s, id)) {
      case 'vampire':
        return id in s.nightVotes;
      case 'doctor':
        return id in s.protects;
      case 'seer':
        return id in s.inspections;
      default:
        return !s.settings.decoyNightTask || id in s.decoyMarks;
    }
  });
}

function resolveNight(s: VVState, ctx: EngineContext) {
  const vamps = aliveVampires(s);
  const votes: Record<PlayerId, PlayerId> = {};
  for (const v of vamps) {
    const t = s.nightVotes[v];
    if (t !== undefined && isAlive(s, t)) votes[v] = t;
  }
  const candidates = alivePlayers(s).filter((id) => s.seats[id]!.team !== 'VAMPIRES');
  const { leaders } = tally(votes, candidates);
  // Onaylanan kural: vampirler berabere kalırsa berabere kalanlardan biri rastgele.
  const target = leaders.length === 0 ? null : pick(leaders, ctx.rng);

  log(s, { type: 'VAMPIRE_CHOICE', votes, target }, { team: 'VAMPIRES' }, ctx.now);
  const saved = target !== null && Object.values(s.protects).includes(target);
  if (saved) {
    // Doktor kurtardı: herkes yalnızca "kimse ölmedi" görür.
    log(s, { type: 'PROTECTED', target }, 'MODERATOR', ctx.now);
    log(s, { type: 'NO_KILL' }, 'PUBLIC', ctx.now);
  } else if (target) {
    kill(s, target, 'NIGHT_KILL');
    s.lastNightVictim = target;
    log(s, { type: 'NIGHT_KILL', victim: target, ...revealedRole(s, target) }, 'PUBLIC', ctx.now);
  } else {
    log(s, { type: 'NO_KILL' }, 'PUBLIC', ctx.now);
  }
  s.nightVotes = {};
  s.decoyMarks = {};
  s.lastProtects = { ...s.protects };
  s.protects = {};
  s.inspections = {};
  enter(s, 'DAY_ANNOUNCE', ctx.now);
}

/** Sabah duyurusu (ve varsa avcının atışı) bitti: kazanan yoksa tartışma. */
function afterAnnounce(s: VVState, now: number) {
  const w = checkWin(s);
  if (w) return finish(s, w, now);
  s.proposalCooldownUntil = 0;
  enter(s, 'DAY_DISCUSSION', now);
}

/** Oylama sonucu (ve varsa avcının atışı) bitti: kazanan yoksa yeni gece. */
function afterVoteResult(s: VVState, now: number) {
  const w = checkWin(s);
  if (w) return finish(s, w, now);
  startNight(s, now);
}

function startHunterShot(s: VVState, after: 'DAY_ANNOUNCE' | 'VOTE_RESULT', now: number) {
  s.hunter = { id: s.pendingHunter!, after, shot: null };
  s.pendingHunter = null;
  enter(s, 'HUNTER_SHOT', now);
}

function endHunterShot(s: VVState, now: number) {
  const h = s.hunter!;
  if (h.shot === null) log(s, { type: 'HUNTER_SHOT', hunter: h.id, victim: null }, 'PUBLIC', now);
  s.hunter = null;
  if (h.after === 'DAY_ANNOUNCE') afterAnnounce(s, now);
  else afterVoteResult(s, now);
}

function openVote(s: VVState, now: number, attempt = 0, candidates?: PlayerId[]) {
  const alive = alivePlayers(s);
  s.proposal = null;
  s.vote = {
    id: newId(s, 'v'),
    attempt,
    eligibleVoters: alive,
    candidates: candidates ?? alive,
    ballots: {},
  };
  enter(s, 'VOTING', now);
}

function voteComplete(s: VVState): boolean {
  const v = s.vote;
  return !!v && v.eligibleVoters.every((id) => id in v.ballots);
}

function resolveVote(s: VVState, now: number) {
  const v = s.vote!;
  const t = tally(v.ballots, v.candidates);
  log(
    s,
    { type: 'BALLOTS', ballots: { ...v.ballots } },
    s.settings.openBallots ? 'PUBLIC' : 'MODERATOR',
    now,
  );
  const base = { type: 'VOTE_RESULT' as const, counts: t.counts, skips: t.skips };

  if (t.leaders.length === 0 || t.skips >= t.topCount) {
    log(s, { ...base, eliminated: null, outcome: 'SKIPPED' }, 'PUBLIC', now);
  } else if (t.leaders.length > 1) {
    if (s.settings.tieRule === 'REVOTE_TIED' && v.attempt === 0) {
      log(s, { ...base, eliminated: null, outcome: 'REVOTE' }, 'PUBLIC', now);
      openVote(s, now, 1, t.leaders);
      return;
    }
    // Onaylanan kural: eşitlikte kimse elenmez.
    log(s, { ...base, eliminated: null, outcome: 'TIE' }, 'PUBLIC', now);
  } else {
    const out = t.leaders[0]!;
    kill(s, out, 'VOTED_OUT');
    log(
      s,
      { ...base, eliminated: out, outcome: 'ELIMINATED', ...revealedRole(s, out) },
      'PUBLIC',
      now,
    );
  }
  s.vote = null;
  enter(s, 'VOTE_RESULT', now);
}

/** Mevcut fazın "süre doldu" geçişi. Moderatörün "ilerlet" komutu da bunu kullanır. */
function advance(s: VVState, ctx: EngineContext) {
  const { now } = ctx;
  switch (s.phase) {
    case 'ROLE_REVEAL':
      return startNight(s, now);
    case 'NIGHT':
      return resolveNight(s, ctx);
    case 'DAY_ANNOUNCE':
      if (s.pendingHunter) return startHunterShot(s, 'DAY_ANNOUNCE', now);
      return afterAnnounce(s, now);
    case 'DAY_DISCUSSION':
      // Onaylanan kural: tartışma süresi bitince oylama otomatik açılır.
      return openVote(s, now);
    case 'VOTING':
      return resolveVote(s, now);
    case 'VOTE_RESULT':
      if (s.pendingHunter) return startHunterShot(s, 'VOTE_RESULT', now);
      return afterVoteResult(s, now);
    case 'HUNTER_SHOT':
      return endHunterShot(s, now);
    case 'GAME_OVER':
      return;
  }
}

function settleProposal(s: VVState, now: number) {
  const p = s.proposal;
  if (!p) return;
  const aliveCount = alivePlayers(s).length;
  if (p.approvals.length >= p.required) {
    log(s, { type: 'PROPOSAL', by: p.proposedBy, outcome: 'ACCEPTED' }, 'PUBLIC', now);
    openVote(s, now);
  } else if (aliveCount - p.rejections.length < p.required) {
    log(s, { type: 'PROPOSAL', by: p.proposedBy, outcome: 'REJECTED' }, 'PUBLIC', now);
    s.proposal = null;
    s.proposalCooldownUntil = now + s.settings.timers.proposalCooldownSec * 1000;
  }
}

/** Bir oyuncu ayrıldıktan sonra beklenen hamleler tamamlanmış olabilir. */
function settleCompletion(s: VVState, ctx: EngineContext) {
  if (
    s.phase === 'ROLE_REVEAL' &&
    s.seatOrder.every((id) => !isAlive(s, id) || s.revealAcks.includes(id))
  ) {
    startNight(s, ctx.now);
  } else if (s.phase === 'NIGHT' && s.moderatorId === null && nightComplete(s)) {
    resolveNight(s, ctx);
  } else if (s.phase === 'VOTING' && voteComplete(s)) {
    resolveVote(s, ctx.now);
  } else if (s.phase === 'DAY_DISCUSSION') {
    settleProposal(s, ctx.now);
  }
}

/* ───────────────────────── reducer ───────────────────────── */

const fail = (error: EngineError): ReduceResult<VVState> => ({ ok: false, error });

function apply(s: VVState, a: VVAction, ctx: EngineContext): EngineError | null {
  const { now } = ctx;
  if (s.phase === 'GAME_OVER') return 'GAME_OVER';

  switch (a.type) {
    case 'ACK_REVEAL': {
      if (s.phase !== 'ROLE_REVEAL') return 'WRONG_PHASE';
      if (!s.seats[a.actor]) return 'NOT_A_PLAYER';
      if (s.revealAcks.includes(a.actor)) return 'ALREADY_ACTED';
      s.revealAcks.push(a.actor);
      settleCompletion(s, ctx);
      return null;
    }

    case 'NIGHT_ACTION': {
      if (s.phase !== 'NIGHT') return 'WRONG_PHASE';
      const seat = s.seats[a.actor];
      if (!seat) return 'NOT_A_PLAYER';
      if (!seat.alive) return 'NOT_ALIVE';
      if (!isAlive(s, a.targetId)) return 'INVALID_TARGET';
      if (seat.roleId === 'doctor') {
        // Doktor kendini koruyabilir ama aynı kişiyi iki gece üst üste koruyamaz.
        if (s.lastProtects[a.actor] === a.targetId) return 'INVALID_TARGET';
        s.protects[a.actor] = a.targetId;
      } else if (a.targetId === a.actor) {
        return 'INVALID_TARGET';
      } else if (seat.team === 'VAMPIRES') {
        if (s.seats[a.targetId]!.team === 'VAMPIRES') return 'INVALID_TARGET';
        // Vampir fikrini gece boyunca değiştirebilir; müttefikleri canlı görür.
        s.nightVotes[a.actor] = a.targetId;
      } else if (seat.roleId === 'seer') {
        // Gözcünün bakışı kilitlenir: sonucu hemen öğrenir, geri alamaz.
        if (a.actor in s.inspections) return 'ALREADY_ACTED';
        // Gözcü yalnızca "vampir mi" sorusunun cevabını alır: soytarı da "vampir değil" çıkar.
        const team = s.seats[a.targetId]!.team === 'VAMPIRES' ? 'VAMPIRES' : 'VILLAGE';
        s.inspections[a.actor] = a.targetId;
        (s.inspectResults[a.actor] ??= {})[a.targetId] = team;
        log(
          s,
          { type: 'INSPECT', seer: a.actor, target: a.targetId, team },
          { player: a.actor },
          now,
        );
      } else {
        // Sahte görev: sonucu yok, sadece "herkes dokundu mu" sayımına girer.
        s.decoyMarks[a.actor] = a.targetId;
      }
      if (s.moderatorId === null && nightComplete(s)) resolveNight(s, ctx);
      return null;
    }

    case 'PROPOSE_VOTE': {
      if (s.phase !== 'DAY_DISCUSSION') return 'WRONG_PHASE';
      if (!s.seats[a.actor]) return 'NOT_A_PLAYER';
      if (!isAlive(s, a.actor)) return 'NOT_ALIVE';
      if (s.proposal) return 'PROPOSAL_ACTIVE';
      if (now < s.proposalCooldownUntil) return 'COOLDOWN';
      s.proposal = {
        id: newId(s, 'p'),
        proposedBy: a.actor,
        approvals: [a.actor], // öneren otomatik onaylamış sayılır
        rejections: [],
        required: majorityOf(alivePlayers(s).length),
        expiresAt: now + s.settings.timers.proposalSec * 1000,
      };
      settleProposal(s, now);
      return null;
    }

    case 'RESPOND_PROPOSAL': {
      if (s.phase !== 'DAY_DISCUSSION') return 'WRONG_PHASE';
      const p = s.proposal;
      if (!p) return 'NO_PROPOSAL';
      if (!s.seats[a.actor]) return 'NOT_A_PLAYER';
      if (!isAlive(s, a.actor)) return 'NOT_ALIVE';
      if (p.approvals.includes(a.actor) || p.rejections.includes(a.actor)) return 'ALREADY_ACTED';
      (a.approve ? p.approvals : p.rejections).push(a.actor);
      settleProposal(s, now);
      return null;
    }

    case 'CAST_VOTE': {
      if (s.phase !== 'VOTING' || !s.vote) return 'WRONG_PHASE';
      const v = s.vote;
      if (!s.seats[a.actor]) return 'NOT_A_PLAYER';
      if (!v.eligibleVoters.includes(a.actor)) return 'NOT_ALIVE';
      if (a.actor in v.ballots) return 'ALREADY_ACTED'; // oy kilitlenir
      if (a.targetId !== SKIP && (!v.candidates.includes(a.targetId) || a.targetId === a.actor)) {
        return 'INVALID_TARGET';
      }
      v.ballots[a.actor] = a.targetId;
      if (voteComplete(s)) resolveVote(s, now);
      return null;
    }

    case 'HUNTER_SHOOT': {
      if (s.phase !== 'HUNTER_SHOT' || !s.hunter) return 'WRONG_PHASE';
      if (a.actor !== s.hunter.id) return 'NOT_ALLOWED';
      if (s.hunter.shot !== null) return 'ALREADY_ACTED';
      if (!isAlive(s, a.targetId) || a.targetId === a.actor) return 'INVALID_TARGET';
      kill(s, a.targetId, 'HUNTER_SHOT');
      s.hunter.shot = a.targetId;
      log(
        s,
        {
          type: 'HUNTER_SHOT',
          hunter: a.actor,
          victim: a.targetId,
          ...revealedRole(s, a.targetId),
        },
        'PUBLIC',
        now,
      );
      // Sonucu herkes birkaç saniye görsün, sonra akış devam eder.
      s.phaseEndsAt = now + Math.min(5, s.settings.timers.voteResultSec) * 1000;
      s.pausedAt = null;
      return null;
    }

    case 'MOD_ADVANCE': {
      if (a.actor !== s.moderatorId) return 'NOT_MODERATOR';
      advance(s, ctx);
      return null;
    }

    case 'MOD_OPEN_VOTE': {
      if (a.actor !== s.moderatorId) return 'NOT_MODERATOR';
      if (s.phase !== 'DAY_DISCUSSION') return 'WRONG_PHASE';
      openVote(s, now);
      return null;
    }

    case 'MOD_EXTEND': {
      if (a.actor !== s.moderatorId) return 'NOT_MODERATOR';
      const sec = Math.max(1, Math.min(300, Math.round(a.seconds)));
      if (s.phaseEndsAt !== null) s.phaseEndsAt += sec * 1000;
      return null;
    }

    case 'MOD_PAUSE': {
      if (a.actor !== s.moderatorId) return 'NOT_MODERATOR';
      if (s.phaseEndsAt === null || s.pausedAt !== null) return 'WRONG_PHASE';
      s.pausedAt = now;
      return null;
    }

    case 'MOD_RESUME': {
      if (a.actor !== s.moderatorId) return 'NOT_MODERATOR';
      if (s.pausedAt === null) return 'WRONG_PHASE';
      resume(s, now);
      return null;
    }

    case 'PLAYER_LEFT': {
      if (a.playerId === s.moderatorId) {
        // Oyuncu moderatör ayrılırsa oyun sistem moderatörüne düşer: süreler geri gelir.
        resume(s, now);
        s.moderatorId = null;
        if (s.phaseEndsAt === null) {
          const d = phaseDurationMs(s, s.phase);
          s.phaseEndsAt = d === null ? null : now + d;
        }
        settleCompletion(s, ctx);
        return null;
      }
      // Son atışını bekleyen avcı ayrılırsa atış yapılmaz.
      if (s.pendingHunter === a.playerId) s.pendingHunter = null;
      if (s.phase === 'HUNTER_SHOT' && s.hunter?.id === a.playerId && s.hunter.shot === null) {
        endHunterShot(s, now);
        return null;
      }
      if (!isAlive(s, a.playerId)) return null; // zaten ölü/izleyici: iz bırakmaz
      kill(s, a.playerId, 'LEFT');
      log(
        s,
        { type: 'PLAYER_LEFT', playerId: a.playerId, ...revealedRole(s, a.playerId) },
        'PUBLIC',
        now,
      );
      delete s.nightVotes[a.playerId];
      delete s.decoyMarks[a.playerId];
      delete s.protects[a.playerId];
      delete s.inspections[a.playerId];
      if (s.proposal) {
        const p = s.proposal;
        p.approvals = p.approvals.filter((id) => id !== a.playerId);
        p.rejections = p.rejections.filter((id) => id !== a.playerId);
        p.required = majorityOf(alivePlayers(s).length);
      }
      if (s.vote) {
        const v = s.vote;
        v.eligibleVoters = v.eligibleVoters.filter((id) => id !== a.playerId);
        v.candidates = v.candidates.filter((id) => id !== a.playerId);
        delete v.ballots[a.playerId];
      }
      // Gündüz ortasında biri ayrılıp denge bozulursa oyun hemen biter.
      const w =
        s.phase === 'DAY_ANNOUNCE' || s.phase === 'VOTE_RESULT' || s.phase === 'HUNTER_SHOT'
          ? null
          : checkWin(s);
      if (w) finish(s, w, now);
      else settleCompletion(s, ctx);
      return null;
    }
  }
}

/* ───────────────────────── mod nesnesi ───────────────────────── */

export const vampireVillage: GameMode<VVState, VVSettings, VVAction> = {
  id: 'VAMPIRE_VILLAGE',
  validateSettings,

  setup(playerIds, settings, ctx) {
    const order = [...playerIds];
    const shuffled = shuffle(order, ctx.rng);
    // Karışık sıradan: önce vampirler, sonra açık özel roller, kalanı köylü.
    const specials = [doctor, seer, hunter, jester].filter(
      (r) => settings.roles?.[r.id as keyof typeof settings.roles],
    );
    const deck = [...Array.from({ length: settings.vampireCount }, () => vampire), ...specials];
    const seats: Record<PlayerId, Seat> = {};
    shuffled.forEach((id, i) => {
      const role = deck[i] ?? villager;
      seats[id] = { roleId: role.id, team: role.team, alive: true };
    });
    const s: VVState = {
      mode: 'VAMPIRE_VILLAGE',
      settings: clone(settings),
      phase: 'ROLE_REVEAL',
      phaseEndsAt: null,
      pausedAt: null,
      round: 0,
      moderatorId: ctx.moderatorId ?? null,
      seatOrder: order,
      seats,
      revealAcks: [],
      nightVotes: {},
      decoyMarks: {},
      protects: {},
      lastProtects: {},
      inspections: {},
      inspectResults: {},
      pendingHunter: null,
      hunter: null,
      lastNightVictim: null,
      proposal: null,
      proposalCooldownUntil: 0,
      vote: null,
      winner: null,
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
    if (s.pausedAt !== null) return s;
    // Sunucu gecikmiş olabilir: vadesi gelen her şeyi sırayla işle (sonsuz döngü koruması ile).
    // Her adımda en erken vadeli olay işlenir; olay kendi vade anında olmuş gibi kaydedilir.
    for (let i = 0; i < 16; i++) {
      const proposalAt = s.phase === 'DAY_DISCUSSION' ? (s.proposal?.expiresAt ?? null) : null;
      const phaseAt = s.phaseEndsAt;
      const proposalDue = proposalAt !== null && ctx.now >= proposalAt;
      const phaseDue = phaseAt !== null && ctx.now >= phaseAt;
      if (proposalDue && (!phaseDue || proposalAt! <= phaseAt!)) {
        const p = s.proposal!;
        log(s, { type: 'PROPOSAL', by: p.proposedBy, outcome: 'EXPIRED' }, 'PUBLIC', p.expiresAt);
        s.proposalCooldownUntil = p.expiresAt + s.settings.timers.proposalCooldownSec * 1000;
        s.proposal = null;
      } else if (phaseDue) {
        advance(s, { rng: ctx.rng, now: phaseAt! });
      } else {
        break;
      }
    }
    return s;
  },

  nextDeadline(s) {
    if (s.pausedAt !== null) return null;
    const times = [
      s.phaseEndsAt,
      s.phase === 'DAY_DISCUSSION' ? s.proposal?.expiresAt : null,
    ].filter((t): t is number => typeof t === 'number');
    return times.length ? Math.min(...times) : null;
  },

  checkWin,
};
