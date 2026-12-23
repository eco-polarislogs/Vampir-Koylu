import { describe, expect, it } from 'vitest';
import { createRng, pick, type Rng } from '../core/rng';
import { SKIP } from '../core/voting';
import { VV } from '../index';

/**
 * Rastgele davranan botlarla yüzlerce tam oyun. Kuralları tek tek değil,
 * her adımda geçerli olması gereken DEĞİŞMEZLERİ doğrular.
 */
function randomAction(s: VV.VVState, rng: Rng): VV.VVAction | null {
  const alive = s.seatOrder.filter((id) => s.seats[id]!.alive);
  const anyone = pick([...s.seatOrder, ...(s.moderatorId ? [s.moderatorId] : [])], rng);
  const other = (me: string) => pick(alive.filter((x) => x !== me).concat(me), rng);
  const roll = rng.next();

  if (roll < 0.03) return { type: 'PLAYER_LEFT', playerId: anyone };
  if (s.moderatorId && roll < 0.08) return { type: 'MOD_ADVANCE', actor: s.moderatorId };
  const me = pick(alive.length ? alive : s.seatOrder, rng);
  switch (s.phase) {
    case 'ROLE_REVEAL':
      return { type: 'ACK_REVEAL', actor: me };
    case 'NIGHT':
      return { type: 'NIGHT_ACTION', actor: me, targetId: other(me) };
    case 'DAY_DISCUSSION':
      return s.proposal
        ? { type: 'RESPOND_PROPOSAL', actor: me, approve: rng.next() < 0.6 }
        : { type: 'PROPOSE_VOTE', actor: me };
    case 'VOTING':
      return { type: 'CAST_VOTE', actor: me, targetId: rng.next() < 0.2 ? SKIP : other(me) };
    case 'HUNTER_SHOT':
      return s.hunter && rng.next() < 0.7
        ? { type: 'HUNTER_SHOOT', actor: s.hunter.id, targetId: other(s.hunter.id) }
        : null;
    default:
      return null;
  }
}

function assertInvariants(s: VV.VVState, rng: Rng) {
  const alive = s.seatOrder.filter((id) => s.seats[id]!.alive);
  const vamps = alive.filter((id) => s.seats[id]!.team === 'VAMPIRES').length;

  if (s.phase === 'GAME_OVER') {
    expect(s.winner).not.toBeNull();
    expect(VV.checkWin(s)).toBe(s.winner);
  } else if (s.phase !== 'DAY_ANNOUNCE' && s.phase !== 'VOTE_RESULT' && s.phase !== 'HUNTER_SHOT') {
    // Ölüm ancak bu fazlardan sonra kontrol edilir; diğer fazlarda kazanan olmamalı.
    expect(vamps).toBeGreaterThan(0);
    expect(vamps).toBeLessThan(alive.length - vamps);
  }
  if (s.vote) {
    for (const id of Object.keys(s.vote.ballots)) expect(s.vote.eligibleVoters).toContain(id);
    for (const id of s.vote.eligibleVoters) expect(s.seats[id]!.alive).toBe(true);
  }
  if (s.proposal) {
    expect(s.phase).toBe('DAY_DISCUSSION');
    expect(s.proposal.approvals.length).toBeLessThan(s.proposal.required);
  }
  // Log sıra numaraları kesintisiz (yalnızca son kayıt — öncekiler önceki adımlarda doğrulandı)
  const last = s.log[s.log.length - 1];
  if (last && last.seq !== s.log.length - 1) throw new Error('log sırası bozuk');

  // Gizlilik: oyun sürerken hiçbir köylü, açıklanmamış bir vampiri göremez.
  if (s.phase !== 'GAME_OVER') {
    // Her adımda rastgele bir köylünün gözünden bak (tüm köylüler simülasyon boyunca taranır).
    const viewer = pick(
      s.seatOrder.filter((id) => s.seats[id]!.team === 'VILLAGE'),
      rng,
    );
    for (const p of VV.projectView(s, viewer).players) {
      if (p.id !== viewer && s.seats[p.id]!.alive && p.roleId !== undefined) {
        throw new Error(`sızıntı: ${viewer} → ${p.id} rolünü görüyor`);
      }
    }
  }
}

describe('bot simülasyonu', () => {
  it('300 rastgele oyun: hepsi biter, değişmezler her adımda korunur', () => {
    const winners = { VILLAGE: 0, VAMPIRES: 0, JESTER: 0 } as Record<string, number>;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = createRng(seed);
      const checkRng = createRng(seed + 10_000); // kontrol seçimi oyunun akışını etkilemesin
      const n = 4 + rng.int(13); // 4–16
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const settings: VV.VVSettings = {
        ...VV.defaultSettings(n, rng.next() < 0.5 ? 'LOCAL' : 'ONLINE'),
        tieRule: rng.next() < 0.5 ? 'NO_ELIMINATION' : 'REVOTE_TIED',
        revealRoleOnDeath: rng.next() < 0.7,
        openBallots: rng.next() < 0.5,
        roles: {
          doctor: rng.next() < 0.5,
          seer: rng.next() < 0.5,
          hunter: rng.next() < 0.5,
          // 4 kişide 1 vampir + 3 özel rol dolar: soytarıya yer kalmaz.
          jester: n > 4 && rng.next() < 0.5,
        },
      };
      expect(VV.validateSettings(settings, ids)).toEqual([]);
      let now = 0;
      let s = VV.vampireVillage.setup(ids, settings, {
        rng,
        now,
        moderatorId: rng.next() < 0.2 ? 'mod' : null,
      });

      let steps = 0;
      while (s.phase !== 'GAME_OVER') {
        expect(++steps, `seed ${seed} bitmedi`).toBeLessThan(3000);
        const action = rng.next() < 0.85 ? randomAction(s, rng) : null;
        if (action) {
          const res = VV.vampireVillage.reduce(s, action, { rng, now });
          if (res.ok) s = res.state;
        } else {
          const d = VV.vampireVillage.nextDeadline(s);
          if (d === null) {
            // Moderatörlü süresiz faz: moderatör ilerletir.
            const res = VV.vampireVillage.reduce(
              s,
              { type: 'MOD_ADVANCE', actor: s.moderatorId! },
              { rng, now },
            );
            expect(res.ok).toBe(true);
            if (res.ok) s = res.state;
          } else {
            now = Math.max(now, d);
            s = VV.vampireVillage.onTimer(s, { rng, now });
          }
        }
        now += rng.int(3000);
        assertInvariants(s, checkRng);
      }
      winners[s.winner!]!++;
    }
    // İki taraf da kazanabiliyor olmalı (denge için kaba bir duman testi).
    expect(winners.VILLAGE).toBeGreaterThan(0);
    expect(winners.VAMPIRES).toBeGreaterThan(0);
  }, 60_000);
});
