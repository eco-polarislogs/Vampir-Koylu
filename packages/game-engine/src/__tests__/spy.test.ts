import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { SPY } from '../index';

/** Tohumlu RNG + sahte saat ile tek bir Ajan oyunu. */
function createSpyGame(opts: { players?: number; seed?: number; spyCount?: 1 | 2 } = {}) {
  const n = opts.players ?? 5;
  const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
  const settings: SPY.SpySettings = { ...SPY.defaultSpySettings(), spyCount: opts.spyCount ?? 1 };
  const rng = createRng(opts.seed ?? 3);
  let now = 1_000_000;
  let state = SPY.spyMode.setup(ids, settings, { rng, now });
  const g = {
    ids,
    get state() {
      return state;
    },
    get now() {
      return now;
    },
    act(action: SPY.SpyAction) {
      const res = SPY.spyMode.reduce(state, action, { rng, now });
      if (!res.ok) throw new Error(`Beklenmeyen ret: ${res.error} (${JSON.stringify(action)})`);
      state = res.state;
      return g;
    },
    reject(action: SPY.SpyAction) {
      const res = SPY.spyMode.reduce(state, action, { rng, now });
      expect(res.ok).toBe(false);
      return res.ok ? null : res.error;
    },
    tick(ms: number) {
      now += ms;
      state = SPY.spyMode.onTimer(state, { rng, now });
      return g;
    },
    spies: () => ids.filter((id) => state.seats[id]!.roleId === 'spy'),
    agents: () => ids.filter((id) => state.seats[id]!.roleId === 'agent'),
    ackAll() {
      for (const id of ids) g.act({ type: 'ACK_REVEAL', actor: id });
      return g;
    },
    /** Herkes öneriyi onaylar → suçlama oylaması açılır */
    openAccusation(by = g.agents()[0]!) {
      g.act({ type: 'PROPOSE_VOTE', actor: by });
      for (const id of ids) {
        if (state.phase !== 'SPY_QUESTIONING') break;
        if (id === by || !state.seats[id]!.active || state.seats[id]!.caught) continue;
        g.act({ type: 'RESPOND_PROPOSAL', actor: id, approve: true });
      }
      return g;
    },
    /** Oy hakkı olan herkes `target`a oy verir (hedef kendine oy veremez → pas) */
    allVote(target: string) {
      for (const id of state.vote!.eligibleVoters) {
        if (!state.vote) break;
        g.act({ type: 'CAST_VOTE', actor: id, targetId: id === target ? 'SKIP' : target });
      }
      return g;
    },
  };
  return g;
}

describe('Ajan: kurulum', () => {
  it('ayara göre ajan sayısı, mekân ve sakin rolleri dağıtılır', () => {
    const g = createSpyGame({ players: 8, spyCount: 2 });
    expect(g.spies()).toHaveLength(2);
    const loc = SPY.locationById(g.state.locationId)!;
    expect(loc).toBeDefined();
    for (const id of g.agents()) expect(loc.roles).toContain(g.state.seats[id]!.locationRole);
    for (const id of g.spies()) expect(g.state.seats[id]!.locationRole).toBeNull();
    expect(g.ids).toContain(g.state.firstAsker);
    expect(g.state.phase).toBe('ROLE_REVEAL');
  });

  it('2 ajan için en az 7 oyuncu ister; oyuncu-moderatöre izin vermez', () => {
    const codes = (n: number, spyCount: 1 | 2) =>
      SPY.validateSpySettings(
        { ...SPY.defaultSpySettings(), spyCount },
        Array.from({ length: n }, (_, i) => `p${i}`),
      ).map((i) => i.code);
    expect(codes(6, 2)).toContain('TWO_SPIES_NEED_PLAYERS');
    expect(codes(7, 2)).toEqual([]);
    expect(codes(4, 1)).toEqual([]);
    expect(codes(3, 1)).toContain('TOO_FEW_PLAYERS');
  });

  it('herkes hazır olunca 8 dakikalık sorgu başlar', () => {
    const g = createSpyGame().ackAll();
    expect(g.state.phase).toBe('SPY_QUESTIONING');
    expect(g.state.phaseEndsAt).toBe(g.now + 480_000);
  });
});

describe('Ajan: gizlilik (projeksiyon)', () => {
  it('ajanın paketinde mekân yok; sakinin paketinde ajanın kimliği yok', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = createSpyGame({ seed, players: 8, spyCount: 2 }).ackAll();
      const loc = SPY.locationById(g.state.locationId)!;
      for (const id of g.spies()) {
        const v = SPY.projectSpyView(g.state, id);
        expect(v.me.locationId).toBeNull();
        expect(v.locationId).toBeNull();
        const json = JSON.stringify(v);
        expect(json).not.toContain(`"${g.state.locationId}"`);
        for (const role of loc.roles) expect(json).not.toContain(`"${role}"`);
        // İki ajan birbirini bilmez
        const other = g.spies().find((x) => x !== id)!;
        expect(v.players.find((p) => p.id === other)!.roleId).toBeUndefined();
      }
      for (const id of g.agents()) {
        const v = SPY.projectSpyView(g.state, id);
        expect(v.me.locationId).toBe(g.state.locationId);
        for (const p of v.players) if (p.id !== id) expect(p.roleId).toBeUndefined();
        expect(JSON.stringify(v)).not.toContain('"spy"');
      }
    }
  });

  it('oyun bitince mekân ve tüm roller açılır', () => {
    const g = createSpyGame().ackAll();
    g.act({
      type: 'GUESS_LOCATION',
      actor: g.spies()[0]!,
      locationId: 'castle' === g.state.locationId ? 'farm' : 'castle',
    });
    const v = SPY.projectSpyView(g.state, g.agents()[0]!);
    expect(v.locationId).toBe(g.state.locationId);
    expect(v.players.every((p) => p.roleId)).toBe(true);
  });
});

describe('Ajan: mekân tahmini', () => {
  it('doğru tahmin → ajan kazanır', () => {
    const g = createSpyGame().ackAll();
    g.act({ type: 'GUESS_LOCATION', actor: g.spies()[0]!, locationId: g.state.locationId });
    expect(g.state).toMatchObject({
      phase: 'GAME_OVER',
      winner: 'SPY',
      endReason: 'GUESS_CORRECT',
    });
  });

  it('yanlış tahmin → sakinler kazanır; sakin tahmin edemez', () => {
    const g = createSpyGame().ackAll();
    expect(
      g.reject({ type: 'GUESS_LOCATION', actor: g.agents()[0]!, locationId: g.state.locationId }),
    ).toBe('NOT_ALLOWED');
    const wrong = SPY.LOCATIONS.find((l) => l.id !== g.state.locationId)!.id;
    g.act({ type: 'GUESS_LOCATION', actor: g.spies()[0]!, locationId: wrong });
    expect(g.state).toMatchObject({ winner: 'AGENTS', endReason: 'GUESS_WRONG' });
  });

  it('rol açılışında tahmin edilemez', () => {
    const g = createSpyGame();
    expect(
      g.reject({ type: 'GUESS_LOCATION', actor: g.spies()[0]!, locationId: g.state.locationId }),
    ).toBe('WRONG_PHASE');
  });
});

describe('Ajan: suçlama oylaması', () => {
  it('ajan yakalanırsa sonuç gösterilir, sonra sakinler kazanır', () => {
    const g = createSpyGame().ackAll().openAccusation();
    expect(g.state.phase).toBe('VOTING');
    g.allVote(g.spies()[0]!);
    expect(g.state.phase).toBe('VOTE_RESULT');
    expect(g.state.log.at(-2)).toMatchObject({
      type: 'VOTE_RESULT',
      outcome: 'CAUGHT',
      wasSpy: true,
    });
    g.tick(6_000);
    expect(g.state).toMatchObject({
      phase: 'GAME_OVER',
      winner: 'AGENTS',
      endReason: 'SPY_CAUGHT',
    });
  });

  it('yanlış kişi suçlanırsa ajan kazanır', () => {
    const g = createSpyGame().ackAll().openAccusation();
    g.allVote(g.agents()[1]!).tick(6_000);
    expect(g.state).toMatchObject({ winner: 'SPY', endReason: 'WRONG_ACCUSATION' });
  });

  it('salt çoğunluk yoksa kimse suçlanmaz ve sorgu kalan süreyle devam eder', () => {
    const g = createSpyGame({ players: 5 }).ackAll();
    g.tick(100_000); // 6:20 kaldı
    g.openAccusation();
    const [a, b] = g.agents();
    // 5 seçmen: a→b, b→a, kalan üç kişiden biri a, biri b, biri pas → 2–2–1, çoğunluk yok
    const [x, y, z] = g.state.vote!.eligibleVoters.filter((id) => id !== a && id !== b);
    const ballots: [string, string][] = [
      [a!, b!],
      [b!, a!],
      [x!, a!],
      [y!, b!],
      [z!, 'SKIP'],
    ];
    for (const [actor, targetId] of ballots) g.act({ type: 'CAST_VOTE', actor, targetId });
    expect(g.state.log.at(-2)).toMatchObject({ type: 'VOTE_RESULT', outcome: 'NO_MAJORITY' });
    g.tick(6_000);
    expect(g.state.phase).toBe('SPY_QUESTIONING');
    // Oylama boyunca sayaç durdu: kalan süre hâlâ 380 sn
    expect(g.state.phaseEndsAt).toBe(g.now + 380_000);
  });

  it('iki ajandan biri yakalanınca oyun sürer; yakalanan oy veremez, tahmin edemez', () => {
    const g = createSpyGame({ players: 8, spyCount: 2 }).ackAll().openAccusation();
    const [s1, s2] = g.spies();
    g.allVote(s1!).tick(6_000);
    expect(g.state.phase).toBe('SPY_QUESTIONING');
    expect(g.state.seats[s1!]!.caught).toBe(true);
    expect(
      SPY.projectSpyView(g.state, g.agents()[0]!).players.find((p) => p.id === s1)!.roleId,
    ).toBe('spy');
    expect(g.reject({ type: 'GUESS_LOCATION', actor: s1!, locationId: g.state.locationId })).toBe(
      'NOT_ALIVE',
    );
    // Diğer ajan tahmin hakkını korur
    g.act({ type: 'GUESS_LOCATION', actor: s2!, locationId: g.state.locationId });
    expect(g.state.winner).toBe('SPY');
  });
});

describe('Ajan: süre bitimi', () => {
  it('sorgu süresi dolunca son oylama açılır; ajanı bulamazlarsa ajan kazanır', () => {
    const g = createSpyGame().ackAll().tick(480_000);
    expect(g.state.phase).toBe('SPY_FINAL_VOTE');
    g.tick(30_000).tick(6_000); // kimse oy vermedi
    expect(g.state).toMatchObject({ winner: 'SPY', endReason: 'FINAL_VOTE_MISSED' });
  });

  it('son oylamada en çok oyu ajan alırsa sakinler kazanır', () => {
    const g = createSpyGame().ackAll().tick(480_000);
    g.allVote(g.spies()[0]!).tick(6_000);
    expect(g.state).toMatchObject({ winner: 'AGENTS', endReason: 'FINAL_VOTE_CAUGHT' });
  });

  it('ajan son oylamada da son şans olarak tahmin edebilir', () => {
    const g = createSpyGame().ackAll().tick(480_000);
    g.act({ type: 'GUESS_LOCATION', actor: g.spies()[0]!, locationId: g.state.locationId });
    expect(g.state.winner).toBe('SPY');
  });
});

describe('Ajan: ayrılan oyuncular', () => {
  it('tek ajan ayrılırsa sakinler kazanır', () => {
    const g = createSpyGame().ackAll();
    g.act({ type: 'PLAYER_LEFT', playerId: g.spies()[0]! });
    expect(g.state).toMatchObject({ winner: 'AGENTS', endReason: 'SPY_LEFT' });
  });

  it('sakin sayısı 2nin altına düşerse ajan kazanır', () => {
    const g = createSpyGame({ players: 4 }).ackAll();
    const [a, b] = g.agents();
    g.act({ type: 'PLAYER_LEFT', playerId: a! });
    expect(g.state.phase).toBe('SPY_QUESTIONING');
    g.act({ type: 'PLAYER_LEFT', playerId: b! });
    expect(g.state).toMatchObject({ winner: 'SPY', endReason: 'TOO_FEW_PLAYERS' });
  });

  it('başka modun hamlesi reddedilir', () => {
    const g = createSpyGame().ackAll();
    const res = SPY.spyMode.reduce(
      g.state,
      // @ts-expect-error — Vampir-Köylü hamlesi bu modda yok
      { type: 'NIGHT_ACTION', actor: 'p1', targetId: 'p2' },
      { rng: createRng(1), now: g.now },
    );
    expect(res).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });
});
