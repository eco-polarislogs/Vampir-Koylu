import { beforeEach, describe, expect, it } from 'vitest';
import {
  ChatPayload,
  ROOM_CODE_ALPHABET,
  type ChatChannel,
  type ChatMessage,
  type PlayerId,
  type ReactionMessage,
} from '@gece-yarisi/shared';
import { createRng, type VV } from '@gece-yarisi/game-engine';
import { ManualClock } from '../clock';
import { RoomManager, type AppRoomView, type ChatReport } from './room-manager';

const GRACE = 60_000;

function setup() {
  const clock = new ManualClock();
  const views = new Map<PlayerId, AppRoomView>();
  const sent: { to: PlayerId; view: AppRoomView }[] = [];
  const closed: { to: PlayerId; reason: string }[] = [];
  const reactions: { to: PlayerId; msg: ReactionMessage }[] = [];
  const chats: { to: PlayerId; msg: ChatMessage }[] = [];
  const histories = new Map<PlayerId, ChatMessage[]>();
  const logged: ChatReport[] = [];
  const m = new RoomManager({
    clock,
    onReport: (r) => logged.push(r),
    rng: createRng(7),
    graceMs: GRACE,
    transport: {
      view: (to, view) => {
        views.set(to, view);
        sent.push({ to, view });
      },
      reaction: (to, msg) => reactions.push({ to, msg }),
      chat: (to, msg) => chats.push({ to, msg }),
      chatHistory: (to, msg) => histories.set(to, msg.messages),
      closed: (to, msg) => {
        views.delete(to);
        closed.push({ to, reason: msg.reason });
      },
    },
  });
  const expectOk = <T>(r: { ok: true; data: T } | { ok: false; error: string }): T => {
    if (!r.ok) throw new Error(`Beklenmeyen hata: ${r.error}`);
    return r.data;
  };
  /** host + (n-1) oyuncudan oluşan oda */
  const room = (n: number) => {
    const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
    const { code } = expectOk(
      m.create(ids[0]!, { nickname: 'Oyuncu1', avatar: 'bat', environment: 'ONLINE' }),
    );
    for (let i = 1; i < n; i++) {
      clock.advance(1);
      expectOk(m.join(ids[i]!, { code, nickname: `Oyuncu${i + 1}`, avatar: 'bat' }));
    }
    return { code, ids };
  };
  return { clock, m, views, sent, closed, reactions, chats, histories, logged, expectOk, room };
}

let t: ReturnType<typeof setup>;
beforeEach(() => {
  t = setup();
});

describe('oda kurma ve katılma', () => {
  it('kod alfabeye uygundur, kuran host olur', () => {
    const { code } = t.room(1);
    expect(code).toHaveLength(6);
    expect([...code].every((c) => ROOM_CODE_ALPHABET.includes(c))).toBe(true);
    const v = t.views.get('p1')!;
    expect(v).toMatchObject({ code, hostId: 'p1', status: 'LOBBY', me: 'p1' });
    expect(v.startIssues.map((i) => i.code)).toContain('TOO_FEW_PLAYERS');
  });

  it('katılan herkese güncel liste gider', () => {
    t.room(3);
    expect(t.views.get('p1')!.players.map((p) => p.nickname)).toEqual([
      'Oyuncu1',
      'Oyuncu2',
      'Oyuncu3',
    ]);
  });

  it('olmayan oda, alınmış takma ad (Türkçe büyük/küçük harf duyarsız)', () => {
    const { code } = t.room(1);
    expect(t.m.join('x', { code: 'ZZZZZZ', nickname: 'Ali', avatar: 'bat' })).toEqual({
      ok: false,
      error: 'ROOM_NOT_FOUND',
    });
    t.expectOk(t.m.join('a', { code, nickname: 'İlker', avatar: 'bat' }));
    expect(t.m.join('b', { code, nickname: 'ilker', avatar: 'bat' })).toMatchObject({
      error: 'NICKNAME_TAKEN',
    });
  });

  it('oda dolunca reddeder', () => {
    const { code } = t.room(16);
    expect(t.m.join('x', { code, nickname: 'Fazla', avatar: 'bat' })).toMatchObject({
      error: 'ROOM_FULL',
    });
  });

  it('başka odaya katılan eski odasından çıkar', () => {
    const a = t.room(2);
    const b = t.expectOk(
      t.m.create('q', { nickname: 'Başka', avatar: 'bat', environment: 'LOCAL' }),
    );
    t.expectOk(t.m.join('p2', { code: b.code, nickname: 'Oyuncu2', avatar: 'bat' }));
    expect(t.m.roomCodeOf('p2')).toBe(b.code);
    expect(t.views.get('p1')!.players.map((p) => p.id)).toEqual(['p1']);
    expect(a.code).not.toBe(b.code);
  });
});

describe('ayarlar ve başlatma', () => {
  it('yalnızca host ayar değiştirir ve başlatır', () => {
    t.room(5);
    expect(t.m.updateSettings('p2', { environment: 'LOCAL' })).toMatchObject({ error: 'NOT_HOST' });
    expect(t.m.start('p2')).toMatchObject({ error: 'NOT_HOST' });
  });

  it('vampir sayısı otomatik olarak oyuncu sayısını izler, elle sabitlenebilir', () => {
    const { code } = t.room(6);
    expect(t.views.get('p1')!.settings.vv.vampireCount).toBe(1);
    t.expectOk(t.m.join('p7', { code, nickname: 'Yedi', avatar: 'bat' }));
    expect(t.views.get('p1')!.settings).toMatchObject({
      vampireCountAuto: true,
      vv: { vampireCount: 2 },
    });
    t.expectOk(t.m.updateSettings('p1', { vv: { vampireCount: 1 } }));
    t.expectOk(t.m.join('p8', { code, nickname: 'Sekiz', avatar: 'bat' }));
    expect(t.views.get('p1')!.settings).toMatchObject({
      vampireCountAuto: false,
      vv: { vampireCount: 1 },
    });
  });

  it('ortam değişince sahte gece görevi varsayılana döner', () => {
    t.room(4);
    expect(t.views.get('p1')!.settings.vv.decoyNightTask).toBe(false);
    t.expectOk(t.m.updateSettings('p1', { environment: 'LOCAL' }));
    expect(t.views.get('p1')!.settings.vv.decoyNightTask).toBe(true);
  });

  it('geçersiz kurulumda başlatma engellenir', () => {
    t.room(3);
    expect(t.m.start('p1')).toEqual({ ok: false, error: 'START_BLOCKED' });
    t.room(4); // yeni host p1 yeni odada
    t.expectOk(t.m.updateSettings('p1', { vv: { vampireCount: 2 } }));
    expect(t.views.get('p1')!.startIssues.map((i) => i.code)).toEqual(['TOO_MANY_VAMPIRES']);
  });

  it('başlayınca herkes yalnızca kendi rolünü görür', () => {
    t.room(5);
    t.sent.length = 0;
    t.expectOk(t.m.start('p1'));
    const vampires = new Set(
      Object.entries(t.m.peekGame(t.views.get('p1')!.code)!.seats)
        .filter(([, s]) => s.team === 'VAMPIRES')
        .map(([id]) => id),
    );
    expect(vampires.size).toBe(1);
    for (const { to, view } of t.sent) {
      const g = view.game!;
      expect(g.phase).toBe('ROLE_REVEAL');
      for (const p of g.players) {
        if (p.id !== to) expect(p.roleId).toBeUndefined();
      }
      expect(g.me.roleId).toBe(vampires.has(to) ? 'vampire' : 'villager');
      if (!vampires.has(to)) expect(JSON.stringify(view)).not.toContain('"vampire"');
    }
  });

  it('oyun sırasında yeni oyuncu katılamaz', () => {
    const { code } = t.room(4);
    t.expectOk(t.m.start('p1'));
    expect(t.m.join('x', { code, nickname: 'Geç', avatar: 'bat' })).toMatchObject({
      error: 'GAME_IN_PROGRESS',
    });
  });

  it('oyuncu moderatör rol almaz ve tüm rolleri görür', () => {
    t.room(5);
    t.expectOk(t.m.updateSettings('p1', { moderatorId: 'p5' }));
    expect(t.views.get('p1')!.startIssues).toEqual([]);
    t.expectOk(t.m.start('p1'));
    const mod = t.views.get('p5')!.game!;
    expect(mod.me.kind).toBe('MODERATOR');
    expect(mod.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(mod.players.every((p) => p.roleId)).toBe(true);
    expect(mod.phaseEndsAt).not.toBeNull(); // rol açılışı yine süreli
  });
});

describe('yakındaki odalar (aynı Wi-Fi)', () => {
  it('yalnızca aynı ağdaki, lobide bekleyen odaları listeler', () => {
    const { code } = t.room(2);
    t.m.setNetwork('p1', 'ev');
    t.m.setNetwork('komsu', 'ev');
    t.m.setNetwork('uzak', 'baska');
    const list = t.expectOk(t.m.nearby('komsu'));
    expect(list).toEqual([
      { code, hostNickname: 'Oyuncu1', hostAvatar: 'bat', players: 2, gameMode: 'VAMPIRE_VILLAGE' },
    ]);
    expect(t.expectOk(t.m.nearby('uzak'))).toEqual([]);
    expect(t.expectOk(t.m.nearby('p1'))).toEqual([]); // kendi odası listede yok
  });

  it('oyun başlayınca oda listeden düşer', () => {
    t.room(5);
    t.m.setNetwork('p1', 'ev');
    t.m.setNetwork('x', 'ev');
    t.expectOk(t.m.start('p1'));
    expect(t.expectOk(t.m.nearby('x'))).toEqual([]);
  });
});

describe('oyuncu moderatör komutları', () => {
  it('duraklatınca sunucu süre dolsa da ilerletmez; sürdürünce kalan süre işler', () => {
    const { code } = t.room(6);
    t.expectOk(t.m.updateSettings('p1', { moderatorId: 'p6' }));
    t.expectOk(t.m.start('p1'));
    t.clock.advance(5_000);
    expect(t.m.act('p2', (actor) => ({ type: 'MOD_PAUSE', actor }))).toMatchObject({
      error: 'NOT_MODERATOR',
    });
    t.expectOk(t.m.act('p6', (actor) => ({ type: 'MOD_PAUSE', actor })));
    expect(t.views.get('p2')!.game!).toMatchObject({ pausedRemainingMs: 15_000 });
    t.clock.advance(120_000);
    expect(t.m.peekGame(code)!.phase).toBe('ROLE_REVEAL');
    t.expectOk(t.m.act('p6', (actor) => ({ type: 'MOD_RESUME', actor })));
    t.clock.advance(14_999);
    expect(t.m.peekGame(code)!.phase).toBe('ROLE_REVEAL');
    t.clock.advance(1);
    expect(t.m.peekGame(code)!.phase).toBe('NIGHT');
  });

  it('oyun sırasında yalnızca moderatör oyuncu atabilir', () => {
    const { code } = t.room(6);
    t.expectOk(t.m.updateSettings('p1', { moderatorId: 'p6' }));
    t.expectOk(t.m.start('p1'));
    expect(t.m.kick('p1', 'p2')).toMatchObject({ error: 'NOT_MODERATOR' });
    t.expectOk(t.m.kick('p6', 'p2'));
    expect(t.closed).toContainEqual({ to: 'p2', reason: 'KICKED' });
    const g = t.m.peekGame(code) as VV.VVState;
    expect(g.seats.p2!.alive).toBe(false);
  });
});

describe('zamanlayıcılar', () => {
  it('faz süresi dolunca sunucu ilerletir', () => {
    const { code } = t.room(5);
    t.expectOk(t.m.start('p1'));
    t.clock.advance(20_000);
    expect(t.m.peekGame(code)!.phase).toBe('NIGHT');
    expect(t.views.get('p2')!.game!.phase).toBe('NIGHT');
    t.clock.advance(30_000);
    expect(t.m.peekGame(code)!.phase).toBe('DAY_ANNOUNCE');
  });

  it('herkes onaylayınca süre beklenmez', () => {
    const { code, ids } = t.room(4);
    t.expectOk(t.m.start('p1'));
    for (const id of ids) t.expectOk(t.m.act(id, (actor) => ({ type: 'ACK_REVEAL', actor })));
    expect(t.m.peekGame(code)!.phase).toBe('NIGHT');
  });

  it('motorun reddi hata kodu olarak döner', () => {
    t.room(4);
    t.expectOk(t.m.start('p1'));
    expect(t.m.act('p1', (actor) => ({ type: 'PROPOSE_VOTE', actor }))).toEqual({
      ok: false,
      error: 'WRONG_PHASE',
    });
  });
});

describe('bağlantı kopması ve host göçü', () => {
  it('süre içinde dönen oyuncu koltuğunu korur', () => {
    t.room(4);
    t.m.disconnected('p2');
    expect(t.views.get('p1')!.players.find((p) => p.id === 'p2')!.connected).toBe(false);
    expect(t.views.get('p1')!.startIssues.map((i) => i.code)).toContain('PLAYERS_OFFLINE');
    t.clock.advance(GRACE - 1);
    expect(t.m.connected('p2')).toBe(t.views.get('p1')!.code);
    t.clock.advance(GRACE);
    expect(t.views.get('p1')!.players).toHaveLength(4);
  });

  it('lobide dönmeyen oyuncu çıkarılır, hostluk en eski bağlı oyuncuya geçer', () => {
    t.room(4);
    t.m.disconnected('p2');
    t.m.disconnected('p1');
    t.clock.advance(GRACE);
    const v = t.views.get('p3')!;
    expect(v.players.map((p) => p.id)).toEqual(['p3', 'p4']);
    expect(v.hostId).toBe('p3');
  });

  it('oyunda dönmeyen oyuncu ayrılmış sayılır, adı listede kalır', () => {
    const { code } = t.room(5);
    t.expectOk(t.m.start('p1'));
    t.m.disconnected('p1');
    t.clock.advance(GRACE);
    const game = t.m.peekGame(code) as VV.VVState;
    expect(game.seats.p1!.alive).toBe(false);
    expect(game.seats.p1!.deathCause).toBe('LEFT');
    const v = t.views.get('p2')!;
    expect(v.hostId).toBe('p2');
    expect(v.players.find((p) => p.id === 'p1')).toMatchObject({ left: true });
    expect(t.m.roomCodeOf('p1')).toBeNull();
  });

  it('herkes ayrılınca oda silinir', () => {
    t.room(2);
    t.m.leave('p1');
    t.m.leave('p2');
    expect(t.m.roomCount).toBe(0);
  });
});

describe('atma ve tekrar oynama', () => {
  it('lobide host atar, diğerleri atamaz', () => {
    t.room(3);
    expect(t.m.kick('p2', 'p3')).toMatchObject({ error: 'NOT_HOST' });
    t.expectOk(t.m.kick('p1', 'p3'));
    expect(t.closed).toContainEqual({ to: 'p3', reason: 'KICKED' });
    expect(t.views.get('p1')!.players).toHaveLength(2);
  });

  it('oyun bitince lobiye dönülür, ayrılanlar temizlenir', () => {
    const { code, ids } = t.room(4);
    t.expectOk(t.m.start('p1'));
    expect(t.m.returnToLobby('p1')).toMatchObject({ error: 'GAME_IN_PROGRESS' });
    const vamp = ids.find((id) => t.m.peekGame(code)!.seats[id]!.team === 'VAMPIRES')!;
    t.m.leave(vamp); // son vampir ayrıldı → köylüler kazanır
    expect(t.m.peekGame(code)!.winner).toBe('VILLAGE');
    const host = t.views.get(ids.find((id) => id !== vamp)!)!.hostId;
    t.expectOk(t.m.returnToLobby(host));
    const v = t.views.get(host)!;
    expect(v.status).toBe('LOBBY');
    expect(v.game).toBeNull();
    expect(v.players.map((p) => p.id)).not.toContain(vamp);
  });
});

describe('Ajan modu', () => {
  it('moda geçince oyuncu-moderatör kalkar ve Ajan modunda seçilemez', () => {
    t.room(5);
    t.expectOk(t.m.updateSettings('p1', { moderatorId: 'p5' }));
    t.expectOk(t.m.updateSettings('p1', { gameMode: 'SPY' }));
    const v = t.views.get('p1')!;
    expect(v.settings).toMatchObject({ gameMode: 'SPY', moderatorId: null });
    expect(t.m.updateSettings('p1', { moderatorId: 'p5' })).toMatchObject({ error: 'NOT_ALLOWED' });
  });

  it('2 ajan için oyuncu yetmezse başlatma engellenir', () => {
    t.room(5);
    t.expectOk(t.m.updateSettings('p1', { gameMode: 'SPY', spy: { spyCount: 2 } }));
    expect(t.views.get('p1')!.startIssues.map((i) => i.code)).toEqual(['TWO_SPIES_NEED_PLAYERS']);
  });

  it('Ajan oyunu başlar; ajan mekânı, sakinler ajanı görmez', () => {
    const { code } = t.room(6);
    t.expectOk(t.m.updateSettings('p1', { gameMode: 'SPY' }));
    t.sent.length = 0;
    t.expectOk(t.m.start('p1'));
    const game = t.m.peekGame(code)!;
    expect(game.mode).toBe('SPY');
    if (game.mode !== 'SPY') return;
    for (const { to, view } of t.sent) {
      const g = view.game!;
      expect(g.mode).toBe('SPY');
      const json = JSON.stringify(view);
      if (game.seats[to]!.roleId === 'spy') expect(json).not.toContain(`"${game.locationId}"`);
      else expect(json).not.toContain('"roleId":"spy"');
    }
  });
});

describe('hazır tepkiler', () => {
  const game = (code: string) => t.m.peekGame(code) as VV.VVState;

  /** Oyunu başlatır, gece 1'de `victim` ölür ve tartışmaya gelinir. */
  function toDay(n = 6) {
    const { code, ids } = t.room(n);
    t.expectOk(t.m.start('p1'));
    for (const id of ids) t.m.act(id, (actor) => ({ type: 'ACK_REVEAL', actor }));
    const vamp = ids.find((id) => game(code).seats[id]!.team === 'VAMPIRES')!;
    const victim = ids.find((id) => id !== vamp)!;
    expect(t.m.react(vamp, { id: 'laugh' })).toEqual({ ok: false, error: 'WRONG_PHASE' });
    t.m.act(vamp, (actor) => ({ type: 'NIGHT_ACTION', actor, targetId: victim }));
    t.clock.advanceToNext();
    expect(game(code).phase).toBe('DAY_DISCUSSION');
    return { code, ids, vamp, victim, living: ids.filter((id) => id !== victim) };
  }

  it('yaşayanın tepkisi herkese gider; hayaletinki yaşayanlara GİTMEZ', () => {
    const { ids, living, victim } = toDay();
    const [a, b] = living as [string, string];
    t.expectOk(t.m.react(a, { id: 'suspect', targetId: b }));
    expect(t.reactions.map((r) => r.to).sort()).toEqual([...ids].sort());
    expect(t.reactions[0]!.msg).toEqual({ from: a, id: 'suspect', targetId: b });

    t.reactions.length = 0;
    t.expectOk(t.m.react(victim, { id: 'suspect', targetId: a }));
    expect(t.reactions.map((r) => r.to)).toEqual([victim]);
  });

  it('hedefli tepki geçerli bir hedef ister; hızlı tekrar engellenir', () => {
    const { living, victim } = toDay();
    const [a] = living as [string];
    for (const targetId of [undefined, a, victim, 'yok'])
      expect(t.m.react(a, { id: 'suspect', targetId })).toEqual({
        ok: false,
        error: 'INVALID_TARGET',
      });
    t.expectOk(t.m.react(a, { id: 'laugh' }));
    expect(t.m.react(a, { id: 'laugh' })).toEqual({ ok: false, error: 'RATE_LIMITED' });
    t.clock.advance(1_500);
    t.expectOk(t.m.react(a, { id: 'laugh' }));
  });

  it('lobide tepki yok', () => {
    t.room(4);
    expect(t.m.react('p1', { id: 'laugh' })).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });
});

describe('yazışma', () => {
  const say = (from: PlayerId, channel: ChatChannel, text = 'merhaba') =>
    t.m.chat(from, { channel, text });
  const heard = () => {
    const to = t.chats.map((c) => c.to).sort();
    t.chats.length = 0;
    return to;
  };
  /** Gece fazına getirilmiş oyun: 7 kişi, 2 vampir. */
  function night() {
    const { code, ids } = t.room(7);
    t.expectOk(t.m.start('p1'));
    expect(t.views.get('p1')!.chat).toBeNull(); // rol açılışında kimse yazamaz
    for (const id of ids) t.expectOk(t.m.act(id, (actor) => ({ type: 'ACK_REVEAL', actor })));
    const g = () => t.m.peekGame(code) as VV.VVState;
    expect(g().phase).toBe('NIGHT');
    const vamps = ids.filter((id) => g().seats[id]!.team === 'VAMPIRES');
    const village = ids.filter((id) => !vamps.includes(id));
    return { code, ids, g, vamps, village };
  }
  const passNight = (n: ReturnType<typeof night>, victim: PlayerId) => {
    for (const v of n.vamps)
      t.expectOk(t.m.act(v, (actor) => ({ type: 'NIGHT_ACTION', actor, targetId: victim })));
    while (n.g().phase !== 'DAY_DISCUSSION') t.clock.advance(1_000);
  };

  it('lobide herkes yazar; yan yana odada yazışma yoktur', () => {
    const { ids } = t.room(3);
    expect(t.views.get('p2')!.chat).toBe('all');
    t.expectOk(say('p2', 'all'));
    expect(heard()).toEqual(ids);
    t.expectOk(t.m.updateSettings('p1', { environment: 'LOCAL' }));
    expect(t.views.get('p2')!.chat).toBeNull();
    expect(say('p2', 'all')).toEqual({ ok: false, error: 'NOT_ALLOWED' });
  });

  it('gece yalnızca vampirler yazar ve yalnızca vampirler görür', () => {
    const n = night();
    expect(n.vamps).toHaveLength(2);
    for (const id of n.village) {
      expect(t.views.get(id)!.chat).toBeNull();
      for (const c of ['all', 'vampires', 'ghosts'] as const)
        expect(say(id, c)).toEqual({ ok: false, error: 'WRONG_PHASE' });
    }
    t.expectOk(say(n.vamps[0]!, 'vampires'));
    expect(heard()).toEqual([...n.vamps].sort());
  });

  it('gece yazılan fısıltı sabah olunca köye gitmez', () => {
    const n = night();
    passNight(n, n.village[0]!);
    expect(t.views.get(n.vamps[0]!)!.chat).toBe('all');
    expect(say(n.vamps[0]!, 'vampires')).toEqual({ ok: false, error: 'WRONG_PHASE' });
    expect(heard()).toEqual([]);
  });

  it('ölenler gündüzü okur, yazdıklarını yalnızca ölüler görür', () => {
    const n = night();
    const dead = n.village[0]!;
    passNight(n, dead);
    t.expectOk(say(n.village[1]!, 'all'));
    expect(heard()).toEqual([...n.ids].sort());
    expect(t.views.get(dead)!.chat).toBe('ghosts');
    expect(say(dead, 'all')).toEqual({ ok: false, error: 'WRONG_PHASE' });
    t.expectOk(say(dead, 'ghosts'));
    expect(heard()).toEqual([dead]);
  });

  it('yeniden bağlanan yalnızca kendine gelmiş mesajları geri alır', () => {
    const n = night();
    const [villager] = n.village;
    t.expectOk(say(n.vamps[0]!, 'vampires', 'bunu alalım'));
    for (const id of [n.vamps[1]!, villager!]) {
      t.m.disconnected(id);
      t.m.connected(id);
    }
    expect(t.histories.get(n.vamps[1]!)!.map((m) => m.text)).toEqual(['bunu alalım']);
    expect(t.histories.get(villager!)).toEqual([]);
  });

  it('art arda mesaj bekletilir', () => {
    t.room(2);
    t.expectOk(say('p1', 'all'));
    expect(say('p1', 'all')).toEqual({ ok: false, error: 'RATE_LIMITED' });
    t.clock.advance(1_000);
    t.expectOk(say('p1', 'all'));
  });

  it('metin temizlenir; boş ve çok uzun mesaj reddedilir', () => {
    const parse = (text: string) => ChatPayload.safeParse({ channel: 'all', text });
    expect(parse('  bence\n\n Ali\u202e  👨‍👩‍👧 ').data?.text).toBe('bence Ali 👨‍👩‍👧');
    expect(parse(' \n\u200b ').success).toBe(false);
    expect(parse('a'.repeat(161)).success).toBe(false);
  });
});

describe('şikâyet ve süzgeç', () => {
  it('küfürlü takma ad reddedilir, yazıdaki küfür yıldızlanır, masum kelimeler kalır', () => {
    const { code } = t.room(2);
    const bad = { code, nickname: 'S1ktir Git', avatar: 'bat' };
    expect(t.m.join('x', bad)).toEqual({ ok: false, error: 'NICKNAME_BLOCKED' });
    const text = 'oynayarak sıkıştım tamamına eksiktir şikayet akşamki piç';
    t.expectOk(t.m.chat('p1', { channel: 'all', text }));
    expect(t.chats[0]!.msg.text).toBe('oynayarak sıkıştım tamamına eksiktir şikayet akşamki ***');
  });

  it('yeterli kişi bildirince yazması kapanır; aynı kişi iki kez sayılmaz', () => {
    t.room(6);
    t.expectOk(t.m.chat('p2', { channel: 'all', text: 'kötü söz' }));
    for (let i = 0; i < 2; i++) t.expectOk(t.m.report('p1', { playerId: 'p2', reason: 'insult' }));
    expect(t.logged).toHaveLength(1);
    expect(t.logged[0]).toMatchObject({ messages: ['kötü söz'], reports: 1, blocked: false });
    expect(JSON.stringify(t.logged[0])).not.toContain('p1');
    expect(t.views.get('p2')!.chatBlocked).toBe(false);
    t.expectOk(t.m.report('p3', { playerId: 'p2', reason: 'harassment' }));
    expect(t.views.get('p2')!.chatBlocked).toBe(true);
    t.clock.advance(2_000);
    expect(t.m.chat('p2', { channel: 'all', text: 'selam' }).ok).toBe(false);
    expect(t.m.report('p1', { playerId: 'p1', reason: 'other' }).ok).toBe(false);
  });
});

describe('sergi modu', () => {
  const screen = () => t.views.get('tv')!;
  const enter = (code: string, id: string) =>
    t.m.join(id, { code, nickname: `Ad${id}`, avatar: 'bat' });
  function open(n: number) {
    const { code } = t.expectOk(t.m.createShow('tv'));
    const ids = Array.from({ length: n }, (_, i) => `v${i + 1}`);
    for (const id of ids) t.expectOk(enter(code, id));
    return { code, ids };
  }

  it('ekran oyuncu sayılmaz, 4 kişi olunca oyun kendiliğinden başlar', () => {
    const { code } = open(3);
    expect(screen().players.map((p) => p.id)).toEqual(['v1', 'v2', 'v3']);
    expect(screen().show).toMatchObject({ isScreen: true, nextAt: null });
    t.clock.advance(60_000);
    expect(screen().status).toBe('LOBBY');
    t.expectOk(enter(code, 'v4'));
    t.clock.advance(25_000);
    t.expectOk(enter(code, 'v5')); // son anda gelene en az 10 sn
    t.clock.advance(6_000);
    expect(screen().status).toBe('LOBBY');
    t.clock.advance(5_000);
    expect(screen().status).toBe('IN_GAME');
    expect(Object.keys(t.m.peekGame(code)!.seats)).toHaveLength(5);
    // Ekran kimsenin rolünü bilmez.
    const g = screen().game as VV.VVPlayerView;
    expect(g.me.kind).toBe('SPECTATOR');
    expect(g.players.every((p) => p.roleId === undefined)).toBe(true);
  });

  it('oyun sürerken gelen sırada bekler; bitince "Bir daha" diyenler ve bekleyenler kalır', () => {
    const { code, ids } = open(4);
    t.clock.advance(31_000);
    t.expectOk(enter(code, 'w1'));
    expect(t.views.get('w1')!.show).toMatchObject({ waiting: true });
    for (let i = 0; i < 3_000 && screen().game!.phase !== 'GAME_OVER'; i++) {
      const g = t.m.peekGame(code) as VV.VVState;
      const vamp = ids.find((id) => g.seats[id]!.team === 'VAMPIRES')!;
      const prey = ids.find((id) => id !== vamp && g.seats[id]!.alive);
      if (g.phase === 'NIGHT' && prey && !g.nightVotes[vamp])
        t.m.act(vamp, (actor) => ({ type: 'NIGHT_ACTION', actor, targetId: prey }));
      t.clock.advance(1_000);
    }
    expect(screen().game!.phase).toBe('GAME_OVER');
    t.expectOk(t.m.again('v2'));
    t.clock.advance(26_000);
    expect(screen().status).toBe('LOBBY');
    expect(
      screen()
        .players.map((p) => p.id)
        .sort(),
    ).toEqual(['v2', 'w1']);
    expect(t.views.has('v1')).toBe(false);
  });

  it('odaya ilk gelen kurucu olur, ayarları değiştirir; çıkınca sıradakine geçer', () => {
    const { code } = open(3);
    expect(screen().hostId).toBe('v1');
    expect(t.m.updateSettings('v2', { vv: { vampireCount: 1 } })).toMatchObject({
      error: 'NOT_HOST',
    });
    expect(t.m.updateSettings('tv', { vv: { vampireCount: 1 } }).ok).toBe(false);
    t.expectOk(t.m.updateSettings('v1', { vv: { roles: { hunter: true } } }));
    t.expectOk(t.m.updateSettings('v1', { vv: { timers: { nightSec: 45 } } }));
    // Büyük ekranın gösteremediği modlar kapalı.
    expect(t.m.updateSettings('v1', { gameMode: 'SPY' }).ok).toBe(false);
    expect(t.m.updateSettings('v1', { environment: 'ONLINE' }).ok).toBe(false);
    expect(t.m.updateSettings('v1', { moderatorId: 'v2' }).ok).toBe(false);
    // Kurucu ayar yaparken geri sayım bitmesin.
    t.expectOk(enter(code, 'v4'));
    t.clock.advance(28_000);
    t.expectOk(t.m.updateSettings('v1', { vv: { timers: { votingSec: 40 } } }));
    t.clock.advance(12_000);
    expect(screen().status).toBe('LOBBY');
    t.m.leave('v1');
    expect(screen().hostId).toBe('v2');
    expect(screen().settings.vv.timers.nightSec).toBe(45);
    t.expectOk(enter(code, 'v5'));
    expect(t.m.start('v3')).toMatchObject({ error: 'NOT_HOST' });
    t.expectOk(t.m.start('v2'));
    const g = t.m.peekGame(code) as VV.VVState;
    expect(g.settings.timers).toMatchObject({ nightSec: 45, votingSec: 40 });
    expect(g.settings.roles.hunter).toBe(true);
    // Oyun içinde kurucu ayrılsa da oda başsız kalmaz.
    t.m.leave('v2');
    expect(screen().hostId).toBe('v3');
    expect(t.m.returnToLobby('v3').ok).toBe(false);
  });

  it('kurucu dokunmadıysa roller kalabalığa göre; oda boşalınca ayarlar baştan', () => {
    const { code, ids } = open(6);
    expect(screen().settings.vv.roles).toMatchObject({ doctor: true, seer: false });
    t.expectOk(t.m.updateSettings('v1', { vv: { roles: { doctor: false } } }));
    expect(screen().settings.vv.roles.doctor).toBe(false);
    for (const id of ids) t.m.leave(id);
    expect(screen().hostId).toBe('tv');
    t.expectOk(enter(code, 'x1'));
    expect(screen().hostId).toBe('x1');
    for (const id of ['x2', 'x3', 'x4', 'x5', 'x6']) t.expectOk(enter(code, id));
    expect(screen().settings.vv.roles.doctor).toBe(true);
    t.expectOk(t.m.start('tv'));
    expect(screen().status).toBe('IN_GAME');
  });

  it('telefonu kapanıp giden lobide 15 sn içinde yerini bırakır; ekran yenilenince oda durur', () => {
    const { code } = open(3);
    t.m.disconnected('v1');
    t.clock.advance(16_000);
    expect(screen().players).toHaveLength(2);
    t.m.disconnected('tv');
    t.clock.advance(20_000);
    expect(t.expectOk(t.m.createShow('tv')).code).toBe(code);
    expect(screen().players).toHaveLength(2);
  });
});
