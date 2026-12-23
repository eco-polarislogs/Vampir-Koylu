import { describe, expect, it } from 'vitest';
import { VV } from '../index';
import { createGame } from './harness';

const ALL = { doctor: true, seer: true, hunter: true, jester: false };
const ONLY_JESTER = { doctor: false, seer: false, hunter: false, jester: true };

describe('özel roller — kurulum', () => {
  it('açık roller birer kişiye dağıtılır, kalanlar köylü olur', () => {
    const g = createGame({ players: 7, settings: { vampireCount: 2, roles: ALL } });
    const roles = g.ids.map((id) => g.state.seats[id]!.roleId).sort();
    expect(roles).toEqual([
      'doctor',
      'hunter',
      'seer',
      'vampire',
      'vampire',
      'villager',
      'villager',
    ]);
    expect(g.state.seats[g.byRole('doctor')]!.team).toBe('VILLAGE');
  });

  it('özel rol sayısı vampir dışındaki oyuncuları aşamaz', () => {
    const issues = VV.validateSettings({ ...VV.defaultSettings(4), vampireCount: 2, roles: ALL }, [
      'a',
      'b',
      'c',
      'd',
    ]);
    expect(issues.map((i) => i.code)).toContain('TOO_MANY_VAMPIRES');
    const ok = VV.validateSettings({ ...VV.defaultSettings(4), roles: ALL }, ['a', 'b', 'c', 'd']);
    expect(ok).toEqual([]);
    // 2 vampir + 3 özel rol: düz köylü kalmaz ama geçerlidir.
    const full = VV.validateSettings({ ...VV.defaultSettings(5), vampireCount: 2, roles: ALL }, [
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(full).toEqual([]);
  });
});

describe('Doktor', () => {
  it('vampirlerin hedefini korursa kimse ölmez; herkes sadece "kimse ölmedi" görür', () => {
    const g = createGame({
      players: 6,
      settings: { roles: { ...ALL, seer: false, hunter: false } },
    });
    g.ackAll();
    const doc = g.byRole('doctor');
    const victim = g.villagers().find((id) => id !== doc)!;
    g.act({ type: 'NIGHT_ACTION', actor: doc, targetId: victim });
    g.night(victim);
    expect(g.state.seats[victim]!.alive).toBe(true);
    expect(g.lastLog('NO_KILL')).toBeDefined();
    expect(g.lastLog('PROTECTED')!.visibility).toBe('MODERATOR');
    const villagerView = VV.projectView(g.state, victim);
    expect(villagerView.log.some((l) => l.type === 'PROTECTED')).toBe(false);
  });

  it('kendini koruyabilir ama aynı kişiyi iki gece üst üste koruyamaz', () => {
    const g = createGame({
      players: 6,
      settings: { roles: { ...ALL, seer: false, hunter: false } },
    });
    g.ackAll();
    const doc = g.byRole('doctor');
    g.act({ type: 'NIGHT_ACTION', actor: doc, targetId: doc });
    const victim = g.villagers().find((id) => id !== doc)!;
    g.night(victim).toDiscussion();
    g.act({ type: 'PROPOSE_VOTE', actor: doc });
    for (const id of g.alive()) {
      if (g.state.phase !== 'DAY_DISCUSSION') break;
      if (id !== doc) g.act({ type: 'RESPOND_PROPOSAL', actor: id, approve: true });
    }
    for (const id of [...(g.state.vote?.eligibleVoters ?? [])]) {
      g.act({ type: 'CAST_VOTE', actor: id, targetId: 'SKIP' });
    }
    g.expire(); // oylama sonucu → gece 2
    expect(g.state.phase).toBe('NIGHT');
    expect(VV.projectView(g.state, doc).night!.blocked).toBe(doc);
    expect(g.reject({ type: 'NIGHT_ACTION', actor: doc, targetId: doc })).toBe('INVALID_TARGET');
  });
});

describe('Gözcü', () => {
  it('baktığı kişinin takımını yalnızca kendisi öğrenir; seçim kilitlenir', () => {
    const g = createGame({
      players: 6,
      settings: { roles: { ...ALL, doctor: false, hunter: false } },
    });
    g.ackAll();
    const seer = g.byRole('seer');
    const vamp = g.vampires()[0]!;
    g.act({ type: 'NIGHT_ACTION', actor: seer, targetId: vamp });
    expect(VV.projectView(g.state, seer).me.inspections).toEqual({ [vamp]: 'VAMPIRES' });
    expect(g.reject({ type: 'NIGHT_ACTION', actor: seer, targetId: g.villagers()[0]! })).toBe(
      'ALREADY_ACTED',
    );
    const other = g.villagers().find((id) => id !== seer)!;
    expect(VV.projectView(g.state, other).me.inspections).toBeNull();
    expect(VV.projectView(g.state, other).log.some((l) => l.type === 'INSPECT')).toBe(false);
    expect(VV.projectView(g.state, vamp).log.some((l) => l.type === 'INSPECT')).toBe(false);
  });

  it('gece tüm rol sahipleri hamlesini yapınca süre beklenmez', () => {
    const g = createGame({ players: 6, settings: { roles: { ...ALL, hunter: false } } });
    g.ackAll();
    const target = g.villagers().find((id) => g.state.seats[id]!.roleId === 'villager')!;
    for (const v of g.vampires()) g.act({ type: 'NIGHT_ACTION', actor: v, targetId: target });
    expect(g.state.phase).toBe('NIGHT'); // doktor ve gözcü bekleniyor
    g.act({ type: 'NIGHT_ACTION', actor: g.byRole('doctor'), targetId: g.byRole('doctor') });
    expect(g.state.phase).toBe('NIGHT');
    g.act({ type: 'NIGHT_ACTION', actor: g.byRole('seer'), targetId: target });
    expect(g.state.phase).toBe('DAY_ANNOUNCE');
  });
});

describe('Avcı', () => {
  it('gece öldürülünce duyurudan sonra son atışını yapar', () => {
    const g = createGame({
      players: 7,
      settings: { vampireCount: 2, roles: { ...ALL, doctor: false, seer: false } },
    });
    g.ackAll();
    const hunter = g.byRole('hunter');
    g.night(hunter);
    expect(g.state.phase).toBe('DAY_ANNOUNCE');
    g.expire();
    expect(g.state.phase).toBe('HUNTER_SHOT');
    const vamp = g.vampires()[0]!;
    expect(VV.projectView(g.state, hunter).hunter).toEqual({
      id: hunter,
      shot: null,
      canShoot: true,
    });
    expect(VV.projectView(g.state, vamp).hunter!.canShoot).toBe(false);
    expect(g.reject({ type: 'HUNTER_SHOOT', actor: vamp, targetId: hunter })).toBe('NOT_ALLOWED');
    g.act({ type: 'HUNTER_SHOOT', actor: hunter, targetId: vamp });
    expect(g.state.seats[vamp]!.alive).toBe(false);
    expect(g.state.seats[vamp]!.deathCause).toBe('HUNTER_SHOT');
    expect(g.lastLog('HUNTER_SHOT')).toMatchObject({ hunter, victim: vamp, roleId: 'vampire' });
    g.expire();
    expect(g.state.phase).toBe('DAY_DISCUSSION');
  });

  it('oylamayla elenirse sonuçtan sonra atar; son vampiri vurursa köy kazanır', () => {
    const g = createGame({
      players: 5,
      settings: { roles: { ...ALL, doctor: false, seer: false } },
    });
    g.ackAll().night(null).toDiscussion();
    const hunter = g.byRole('hunter');
    g.act({ type: 'PROPOSE_VOTE', actor: hunter });
    for (const id of g.alive()) {
      if (g.state.phase !== 'DAY_DISCUSSION') break;
      if (id !== hunter) g.act({ type: 'RESPOND_PROPOSAL', actor: id, approve: true });
    }
    g.voteAll(hunter);
    expect(g.state.phase).toBe('VOTE_RESULT');
    g.expire();
    expect(g.state.phase).toBe('HUNTER_SHOT');
    g.act({ type: 'HUNTER_SHOOT', actor: hunter, targetId: g.vampires()[0]! });
    g.expire();
    expect(g.state.phase).toBe('GAME_OVER');
    expect(g.state.winner).toBe('VILLAGE');
  });

  it('süre dolarsa atış yapılmaz, oyun devam eder', () => {
    const g = createGame({
      players: 7,
      settings: { vampireCount: 2, roles: { ...ALL, doctor: false, seer: false } },
    });
    g.ackAll();
    g.night(g.byRole('hunter'));
    g.expire();
    expect(g.state.phase).toBe('HUNTER_SHOT');
    g.expire();
    expect(g.lastLog('HUNTER_SHOT')).toMatchObject({ victim: null });
    expect(g.state.phase).toBe('DAY_DISCUSSION');
  });
});

describe('Soytarı', () => {
  it('ne köy ne vampir takımındandır; bir köylünün yerine geçer', () => {
    const g = createGame({ players: 6, settings: { roles: ONLY_JESTER } });
    expect(g.state.seats[g.byRole('jester')]!.team).toBe('JESTER');
    expect(g.villagers()).toHaveLength(4);
  });

  it('köy onu oylamayla atarsa sonuç ekranından sonra oyunu tek başına kazanır', () => {
    const g = createGame({ players: 6, settings: { roles: ONLY_JESTER } });
    const jester = g.byRole('jester');
    g.ackAll().night(null).toDiscussion().expire().voteAll(jester);
    expect(g.state.phase).toBe('VOTE_RESULT');
    expect(g.state.winner).toBeNull(); // önce kim olduğu görünsün
    g.expire();
    expect(g.state.phase).toBe('GAME_OVER');
    expect(g.state.winner).toBe('JESTER');
  });

  it('gece öldürülürse kazanamaz, oyun sürer', () => {
    const g = createGame({ players: 7, settings: { vampireCount: 1, roles: ONLY_JESTER } });
    g.ackAll().night(g.byRole('jester')).toDiscussion();
    expect(g.state.winner).toBeNull();
  });

  it('gözcüye "vampir değil" görünür — soytarı olduğu sızmaz', () => {
    const g = createGame({ players: 6, settings: { roles: { ...ONLY_JESTER, seer: true } } });
    g.ackAll();
    const seer = g.byRole('seer');
    const jester = g.byRole('jester');
    g.act({ type: 'NIGHT_ACTION', actor: seer, targetId: jester });
    const view = VV.projectView(g.state, seer);
    expect(view.me.inspections).toEqual({ [jester]: 'VILLAGE' });
    expect(view.log.find((l) => l.type === 'INSPECT')).toMatchObject({ team: 'VILLAGE' });
    expect(view.players.find((p) => p.id === jester)!.roleId).toBeUndefined();
  });

  it('4 kişide dört özel rol birden açılamaz', () => {
    const issues = VV.validateSettings(
      { ...VV.defaultSettings(4), roles: { ...ALL, jester: true } },
      ['a', 'b', 'c', 'd'],
    );
    expect(issues).toEqual([{ code: 'TOO_MANY_ROLES', params: { max: 3 } }]);
  });
});
