import { describe, expect, it } from 'vitest';
import { VV } from '../index';
import { createGame } from './harness';

describe('kurulum ve ayarlar', () => {
  it('rolleri ayara göre dağıtır ve rol açılışıyla başlar', () => {
    const g = createGame({ players: 7 });
    expect(g.vampires()).toHaveLength(2);
    expect(g.villagers()).toHaveLength(5);
    expect(g.state.phase).toBe('ROLE_REVEAL');
    expect(g.state.phaseEndsAt).toBe(g.now + 20_000);
  });

  it('aynı tohum aynı dağıtımı, farklı tohum farklı dağıtımı verir', () => {
    expect(createGame({ seed: 9 }).vampires()).toEqual(createGame({ seed: 9 }).vampires());
    const seen = new Set(
      Array.from({ length: 30 }, (_, i) => createGame({ seed: i }).vampires()[0]),
    );
    expect(seen.size).toBeGreaterThan(2);
  });

  it('geçersiz ayarları yakalar', () => {
    const ids = ['a', 'b', 'c'];
    const codes = (s: VV.VVSettings, p: string[]) => VV.validateSettings(s, p).map((i) => i.code);
    expect(codes(VV.defaultSettings(3), ids)).toContain('TOO_FEW_PLAYERS');
    const four = ['a', 'b', 'c', 'd'];
    expect(codes({ ...VV.defaultSettings(4), vampireCount: 2 }, four)).toContain(
      'TOO_MANY_VAMPIRES',
    );
    expect(codes({ ...VV.defaultSettings(4), vampireCount: 0 }, four)).toContain('NEED_A_VAMPIRE');
    expect(codes(VV.defaultSettings(4), four)).toEqual([]);
  });

  it('girdi durumunu asla değiştirmez', () => {
    const g = createGame();
    const before = JSON.stringify(g.state);
    const res = VV.vampireVillage.reduce(
      g.state,
      { type: 'ACK_REVEAL', actor: 'p1' },
      { rng: { next: () => 0, int: () => 0 }, now: g.now },
    );
    expect(res.ok).toBe(true);
    expect(JSON.stringify(g.state)).toBe(before);
  });
});

describe('rol açılışı', () => {
  it('herkes "gördüm" deyince geceye geçer', () => {
    const g = createGame().ackAll();
    expect(g.state.phase).toBe('NIGHT');
    expect(g.state.round).toBe(1);
  });

  it('süre dolunca onaylamayanları beklemeden geceye geçer', () => {
    const g = createGame().act({ type: 'ACK_REVEAL', actor: 'p1' });
    expect(g.reject({ type: 'ACK_REVEAL', actor: 'p1' })).toBe('ALREADY_ACTED');
    g.expire();
    expect(g.state.phase).toBe('NIGHT');
  });
});

describe('gece', () => {
  it('vampir kendini, müttefikini ya da ölüyü hedefleyemez', () => {
    const g = createGame({ players: 7 }).ackAll();
    const [v1, v2] = g.vampires() as [string, string];
    expect(g.reject({ type: 'NIGHT_ACTION', actor: v1, targetId: v1 })).toBe('INVALID_TARGET');
    expect(g.reject({ type: 'NIGHT_ACTION', actor: v1, targetId: v2 })).toBe('INVALID_TARGET');
    expect(g.reject({ type: 'NIGHT_ACTION', actor: v1, targetId: 'yok' })).toBe('INVALID_TARGET');
  });

  it('online: tüm vampirler seçince gece hemen biter ve kurban ölür', () => {
    const g = createGame({ environment: 'ONLINE' }).ackAll();
    const victim = g.villagers()[0]!;
    g.act({ type: 'NIGHT_ACTION', actor: g.vampires()[0]!, targetId: victim });
    expect(g.state.phase).toBe('DAY_ANNOUNCE');
    expect(g.state.seats[victim]!.alive).toBe(false);
    expect(g.state.lastNightVictim).toBe(victim);
    expect(g.lastLog('NIGHT_KILL')).toMatchObject({ victim, roleId: 'villager' });
  });

  it('yan yana: vampir seçse bile herkes sahte görevini yapana kadar gece sürer', () => {
    const g = createGame({ environment: 'LOCAL' }).ackAll();
    const [victim, ...rest] = g.villagers() as [string, ...string[]];
    g.act({ type: 'NIGHT_ACTION', actor: g.vampires()[0]!, targetId: victim });
    expect(g.state.phase).toBe('NIGHT');
    for (const id of rest) g.act({ type: 'NIGHT_ACTION', actor: id, targetId: victim });
    expect(g.state.phase).toBe('NIGHT'); // kurbanın da dokunması gerekir
    g.act({ type: 'NIGHT_ACTION', actor: victim, targetId: rest[0]! });
    expect(g.state.phase).toBe('DAY_ANNOUNCE');
    expect(g.state.seats[victim]!.alive).toBe(false);
  });

  it('köylünün sahte işareti kimseyi öldürmez', () => {
    const g = createGame({ environment: 'LOCAL' }).ackAll();
    const target = g.villagers()[0]!;
    g.act({ type: 'NIGHT_ACTION', actor: g.villagers()[1]!, targetId: target }).expire();
    expect(g.state.seats[target]!.alive).toBe(true);
    expect(g.lastLog('NO_KILL')).toBeDefined();
  });

  it('vampirler berabere kalırsa berabere kalanlardan biri rastgele ölür', () => {
    const victims = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const g = createGame({ players: 7, seed }).ackAll();
      const [v1, v2] = g.vampires() as [string, string];
      const [a, b] = g.villagers() as [string, string];
      g.act({ type: 'NIGHT_ACTION', actor: v1, targetId: a });
      g.act({ type: 'NIGHT_ACTION', actor: v2, targetId: b });
      expect([a, b]).toContain(g.state.lastNightVictim);
      victims.add(g.state.lastNightVictim === a ? 'a' : 'b');
    }
    expect(victims).toEqual(new Set(['a', 'b']));
  });

  it('vampir gece içinde fikrini değiştirebilir; çoğunluk kazanır', () => {
    const g = createGame({ players: 11 }).ackAll(); // 3 vampir
    const [v1, v2, v3] = g.vampires() as [string, string, string];
    const [a, b] = g.villagers() as [string, string];
    g.act({ type: 'NIGHT_ACTION', actor: v1, targetId: a });
    g.act({ type: 'NIGHT_ACTION', actor: v1, targetId: b });
    g.act({ type: 'NIGHT_ACTION', actor: v2, targetId: b });
    g.act({ type: 'NIGHT_ACTION', actor: v3, targetId: a });
    expect(g.state.lastNightVictim).toBe(b);
  });

  it('kimse seçmezse süre sonunda kimse ölmez', () => {
    const g = createGame().ackAll().expire();
    expect(g.state.phase).toBe('DAY_ANNOUNCE');
    expect(g.alive()).toHaveLength(5);
    expect(g.lastLog('NO_KILL')).toBeDefined();
  });

  it('duyurudan sonra tartışmaya geçer (online odada 180 sn)', () => {
    const g = createGame().ackAll().night(null).toDiscussion();
    expect(g.state.phaseEndsAt).toBe(g.now + 180_000);
  });
});

describe('oylama önerisi (demokratik onay)', () => {
  const day = () => createGame({ players: 6 }).ackAll().night(null).toDiscussion();

  it('salt çoğunluk onaylarsa oylama açılır (6 kişi → 4)', () => {
    const g = day();
    g.act({ type: 'PROPOSE_VOTE', actor: 'p1' });
    expect(g.state.proposal).toMatchObject({ required: 4, approvals: ['p1'] });
    g.act({ type: 'RESPOND_PROPOSAL', actor: 'p2', approve: true });
    g.act({ type: 'RESPOND_PROPOSAL', actor: 'p3', approve: false });
    g.act({ type: 'RESPOND_PROPOSAL', actor: 'p4', approve: true });
    expect(g.state.phase).toBe('DAY_DISCUSSION');
    g.act({ type: 'RESPOND_PROPOSAL', actor: 'p5', approve: true });
    expect(g.state.phase).toBe('VOTING');
    expect(g.lastLog('PROPOSAL')).toMatchObject({ outcome: 'ACCEPTED' });
  });

  it('tutması imkânsızlaşınca hemen reddedilir ve 30 sn bekleme başlar', () => {
    const g = day();
    g.act({ type: 'PROPOSE_VOTE', actor: 'p1' });
    expect(g.reject({ type: 'PROPOSE_VOTE', actor: 'p2' })).toBe('PROPOSAL_ACTIVE');
    for (const id of ['p2', 'p3']) g.act({ type: 'RESPOND_PROPOSAL', actor: id, approve: false });
    expect(g.state.proposal).not.toBeNull();
    g.act({ type: 'RESPOND_PROPOSAL', actor: 'p4', approve: false }); // 6-3=3 < 4
    expect(g.state.proposal).toBeNull();
    expect(g.lastLog('PROPOSAL')).toMatchObject({ outcome: 'REJECTED' });
    expect(g.reject({ type: 'PROPOSE_VOTE', actor: 'p2' })).toBe('COOLDOWN');
    g.tick(30_000);
    g.act({ type: 'PROPOSE_VOTE', actor: 'p2' });
  });

  it('cevapsız öneri 15 sn sonra düşer', () => {
    const g = day().act({ type: 'PROPOSE_VOTE', actor: 'p1' });
    expect(VV.vampireVillage.nextDeadline(g.state)).toBe(g.now + 15_000);
    g.expire();
    expect(g.state.proposal).toBeNull();
    expect(g.state.phase).toBe('DAY_DISCUSSION');
    expect(g.lastLog('PROPOSAL')).toMatchObject({ outcome: 'EXPIRED' });
  });

  it('aynı oyuncu iki kez cevap veremez; ölüler katılamaz', () => {
    const g = createGame({ players: 6 }).ackAll();
    const victim = g.villagers()[0]!;
    g.night(victim).toDiscussion();
    const voter = g.alive()[0]!;
    g.act({ type: 'PROPOSE_VOTE', actor: voter });
    expect(g.reject({ type: 'RESPOND_PROPOSAL', actor: voter, approve: true })).toBe(
      'ALREADY_ACTED',
    );
    expect(g.reject({ type: 'RESPOND_PROPOSAL', actor: victim, approve: true })).toBe('NOT_ALIVE');
    expect(g.reject({ type: 'PROPOSE_VOTE', actor: victim })).toBe('NOT_ALIVE');
  });

  it('tartışma süresi bitince oylama kendiliğinden açılır', () => {
    const g = day().expire();
    expect(g.state.phase).toBe('VOTING');
    expect(g.state.vote?.candidates).toHaveLength(6);
  });
});

describe('gündüz oylaması', () => {
  const voting = (settings?: Partial<VV.VVSettings>) =>
    createGame({ players: 6, settings }).ackAll().night(null).toDiscussion().expire();

  it('kendine oy veremez, oy kilitlenir', () => {
    const g = voting();
    expect(g.reject({ type: 'CAST_VOTE', actor: 'p1', targetId: 'p1' })).toBe('INVALID_TARGET');
    g.act({ type: 'CAST_VOTE', actor: 'p1', targetId: 'p2' });
    expect(g.reject({ type: 'CAST_VOTE', actor: 'p1', targetId: 'p3' })).toBe('ALREADY_ACTED');
  });

  it('en çok oy alan elenir ve rolü açıklanır', () => {
    const g = voting();
    const target = g.villagers()[0]!;
    g.voteAll(target);
    expect(g.state.phase).toBe('VOTE_RESULT');
    expect(g.state.seats[target]!.alive).toBe(false);
    expect(g.lastLog('VOTE_RESULT')).toMatchObject({
      outcome: 'ELIMINATED',
      eliminated: target,
      roleId: 'villager',
    });
  });

  it('eşitlikte kimse elenmez (varsayılan kural)', () => {
    const g = voting();
    const ballots: Record<string, string> = {
      p1: 'p2',
      p2: 'p1',
      p3: 'p1',
      p4: 'p2',
      p5: 'p3',
      p6: 'SKIP',
    };
    for (const [a, t] of Object.entries(ballots))
      g.act({ type: 'CAST_VOTE', actor: a, targetId: t });
    expect(g.lastLog('VOTE_RESULT')).toMatchObject({ outcome: 'TIE', eliminated: null });
    expect(g.alive()).toHaveLength(6);
  });

  it('pas oyları en yüksek oya eşit ya da fazlaysa kimse elenmez', () => {
    const g = voting();
    const ballots: Record<string, string> = {
      p1: 'p2',
      p2: 'SKIP',
      p3: 'p2',
      p4: 'SKIP',
      p5: 'SKIP',
      p6: 'p1',
    };
    for (const [a, t] of Object.entries(ballots))
      g.act({ type: 'CAST_VOTE', actor: a, targetId: t });
    expect(g.lastLog('VOTE_RESULT')).toMatchObject({ outcome: 'SKIPPED', skips: 3 });
  });

  it('"eşitler arasında tekrar" ayarında berabere kalanlarla yeniden oylanır', () => {
    const g = voting({ tieRule: 'REVOTE_TIED' });
    const ballots: Record<string, string> = {
      p1: 'p2',
      p2: 'p1',
      p3: 'p1',
      p4: 'p2',
      p5: 'p3',
      p6: 'SKIP',
    };
    for (const [a, t] of Object.entries(ballots))
      g.act({ type: 'CAST_VOTE', actor: a, targetId: t });
    expect(g.state.phase).toBe('VOTING');
    expect(g.state.vote).toMatchObject({ attempt: 1, candidates: ['p1', 'p2'] });
    expect(g.reject({ type: 'CAST_VOTE', actor: 'p3', targetId: 'p4' })).toBe('INVALID_TARGET');
  });

  it('süre dolunca verilen oylarla sonuçlanır', () => {
    const g = voting();
    g.act({ type: 'CAST_VOTE', actor: 'p1', targetId: 'p3' }).expire();
    expect(g.state.seats.p3!.alive).toBe(false);
  });
});

describe('kazanma koşulları', () => {
  it('son vampir elenince köylüler kazanır', () => {
    const g = createGame({ players: 5 }).ackAll().night(null).toDiscussion().expire();
    g.voteAll(g.vampires()[0]!);
    expect(g.state.phase).toBe('VOTE_RESULT');
    g.expire();
    expect(g.state.phase).toBe('GAME_OVER');
    expect(g.state.winner).toBe('VILLAGE');
    expect(VV.vampireVillage.nextDeadline(g.state)).toBeNull();
  });

  it('vampirler sayıca eşitlenince kazanır', () => {
    const g = createGame({ players: 4 }).ackAll(); // 1 vampir, 3 köylü
    const [a, b] = g.villagers() as [string, string];
    g.night(a).toDiscussion().expire().voteAll(b).expire(); // geriye 1 vampir, 1 köylü
    expect(g.state.phase).toBe('GAME_OVER');
    expect(g.state.winner).toBe('VAMPIRES');
  });

  it('oyun bitince her hamle reddedilir', () => {
    const g = createGame({ players: 5 }).ackAll().night(null).toDiscussion().expire();
    g.voteAll(g.vampires()[0]!).expire();
    expect(g.reject({ type: 'PROPOSE_VOTE', actor: 'p1' })).toBe('GAME_OVER');
  });

  it('kaçırılan zamanlayıcılar sırayla telafi edilir', () => {
    const g = createGame({ players: 5 });
    g.tick(20_000 + 30_000 + 8_000 + 1);
    expect(g.state.phase).toBe('DAY_DISCUSSION');
    expect(g.state.round).toBe(1);
  });
});

describe('oyuncu ayrılması', () => {
  it('tek vampir ayrılırsa köylüler hemen kazanır', () => {
    const g = createGame({ players: 5 }).ackAll();
    g.act({ type: 'PLAYER_LEFT', playerId: g.vampires()[0]! });
    expect(g.state.winner).toBe('VILLAGE');
  });

  it('oylama sırasında ayrılan oyuncu beklenmez', () => {
    const g = createGame({ players: 6 }).ackAll().night(null).toDiscussion().expire();
    const voters = g.state.vote!.eligibleVoters.filter((id) => id !== 'p6');
    const villager = g.villagers().find((id) => id !== 'p6')!;
    for (const id of voters) {
      g.act({ type: 'CAST_VOTE', actor: id, targetId: id === villager ? 'SKIP' : villager });
    }
    expect(g.state.phase).toBe('VOTING');
    g.act({ type: 'PLAYER_LEFT', playerId: 'p6' });
    expect(['VOTE_RESULT', 'GAME_OVER']).toContain(g.state.phase);
  });
});

describe('oyuncu moderatör', () => {
  it('gece ve tartışma süresizdir; yalnızca moderatör ilerletir', () => {
    const g = createGame({ moderator: true }).ackAll();
    expect(g.state.phase).toBe('NIGHT');
    expect(g.state.phaseEndsAt).toBeNull();
    const victim = g.villagers()[0]!;
    g.act({ type: 'NIGHT_ACTION', actor: g.vampires()[0]!, targetId: victim });
    expect(g.state.phase).toBe('NIGHT'); // moderatör onaylamadan gece bitmez
    expect(g.reject({ type: 'MOD_ADVANCE', actor: 'p1' })).toBe('NOT_MODERATOR');
    g.act({ type: 'MOD_ADVANCE', actor: 'mod' });
    expect(g.state.seats[victim]!.alive).toBe(false);
    g.expire();
    expect(g.state.phase).toBe('DAY_DISCUSSION');
    expect(g.state.phaseEndsAt).toBeNull();
    g.act({ type: 'MOD_OPEN_VOTE', actor: 'mod' });
    expect(g.state.phase).toBe('VOTING');
    const end = g.state.phaseEndsAt!;
    g.act({ type: 'MOD_EXTEND', actor: 'mod', seconds: 30 });
    expect(g.state.phaseEndsAt).toBe(end + 30_000);
  });

  it('moderatör süreyi duraklatır; duraklatmada süre dolmaz, devamda kaldığı yerden sürer', () => {
    const g = createGame({ moderator: true }).ackAll();
    g.act({ type: 'MOD_ADVANCE', actor: 'mod' }); // gece → sabah duyurusu
    g.expire();
    g.act({ type: 'MOD_OPEN_VOTE', actor: 'mod' });
    expect(g.state.phase).toBe('VOTING');
    const remaining = g.state.phaseEndsAt! - g.now;
    expect(g.reject({ type: 'MOD_RESUME', actor: 'mod' })).toBe('WRONG_PHASE');
    expect(g.reject({ type: 'MOD_PAUSE', actor: 'p1' })).toBe('NOT_MODERATOR');
    g.act({ type: 'MOD_PAUSE', actor: 'mod' });
    expect(g.reject({ type: 'MOD_PAUSE', actor: 'mod' })).toBe('WRONG_PHASE');
    expect(VV.vampireVillage.nextDeadline(g.state)).toBeNull();
    expect(VV.projectView(g.state, 'p1').pausedRemainingMs).toBe(remaining);
    g.tick(10 * 60_000);
    expect(g.state.phase).toBe('VOTING');
    g.act({ type: 'MOD_RESUME', actor: 'mod' });
    expect(g.state.phaseEndsAt).toBe(g.now + remaining);
    expect(VV.projectView(g.state, 'p1').pausedRemainingMs).toBeNull();
  });

  it('faz değişince duraklatma kalkar', () => {
    const g = createGame({ moderator: true });
    g.act({ type: 'MOD_PAUSE', actor: 'mod' }); // rol kartı fazında
    expect(g.state.pausedAt).not.toBeNull();
    g.act({ type: 'MOD_ADVANCE', actor: 'mod' });
    expect(g.state.phase).toBe('NIGHT');
    expect(g.state.pausedAt).toBeNull();
  });

  it('moderatör rol almaz', () => {
    const g = createGame({ moderator: true });
    expect(g.state.seats.mod).toBeUndefined();
    expect(g.reject({ type: 'ACK_REVEAL', actor: 'mod' })).toBe('NOT_A_PLAYER');
  });

  it('moderatör ayrılırsa sistem moderatörüne düşer, süreler geri gelir', () => {
    const g = createGame({ moderator: true }).ackAll();
    g.act({ type: 'PLAYER_LEFT', playerId: 'mod' });
    expect(g.state.moderatorId).toBeNull();
    expect(g.state.phaseEndsAt).toBe(g.now + 30_000);
  });
});
