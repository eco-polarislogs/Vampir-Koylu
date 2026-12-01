import { describe, expect, it } from 'vitest';
import { VV } from '../index';
import { createGame } from './harness';

const view = (g: ReturnType<typeof createGame>, id: string) => VV.projectView(g.state, id);
const roleOf = (v: VV.VVPlayerView, id: string) => v.players.find((p) => p.id === id)?.roleId;

describe('oyuncu görünümü — gizli bilgi sızmaz', () => {
  it('köylünün paketinde başka kimsenin rolü yoktur (metin araması dahil)', () => {
    const g = createGame({ players: 7 }).ackAll();
    const me = g.villagers()[0]!;
    const v = view(g, me);
    for (const p of v.players) {
      if (p.id !== me) expect(p.roleId).toBeUndefined();
    }
    // Ağ trafiğini izleyen biri bile bulamasın: serileştirilmiş pakette "vampire" geçmemeli.
    expect(JSON.stringify(v)).not.toMatch(/vampire|VAMPIRES/);
    expect(v.me).toMatchObject({ kind: 'PLAYER', roleId: 'villager', allies: [] });
    expect(v.moderator).toBeNull();
  });

  it('vampir müttefiklerini ve onların gece seçimlerini görür, köylüleri görmez', () => {
    const g = createGame({ players: 7 }).ackAll();
    const [v1, v2] = g.vampires() as [string, string];
    const target = g.villagers()[0]!;
    g.act({ type: 'NIGHT_ACTION', actor: v2, targetId: target });
    const v = view(g, v1);
    expect(v.me.allies).toEqual([v2]);
    expect(roleOf(v, v2)).toBe('vampire');
    expect(roleOf(v, target)).toBeUndefined();
    expect(v.night).toEqual({ myTarget: null, allyTargets: { [v2]: target }, blocked: null });
  });

  it('köylü gece yalnızca kendi sahte işaretini görür, vampir seçimlerini görmez', () => {
    const g = createGame({ players: 7, environment: 'LOCAL' }).ackAll();
    const [me, other] = g.villagers() as [string, string];
    g.act({ type: 'NIGHT_ACTION', actor: g.vampires()[0]!, targetId: other });
    g.act({ type: 'NIGHT_ACTION', actor: me, targetId: other });
    const v = view(g, me);
    expect(v.night).toEqual({ myTarget: other, allyTargets: null, blocked: null });
    expect(JSON.stringify(v)).not.toContain('VAMPIRE_CHOICE');
  });

  it('gizli oylamada canlı dağılım ve tek tek oylar görünmez; açık oylamada görünür', () => {
    for (const openBallots of [false, true]) {
      const g = createGame({ players: 6, settings: { openBallots } }).ackAll().night(null);
      g.toDiscussion().expire();
      g.act({ type: 'CAST_VOTE', actor: 'p1', targetId: 'p2' });
      const v = view(g, 'p3');
      expect(v.vote).toMatchObject({
        votedCount: 1,
        eligibleCount: 6,
        canVote: true,
        myBallot: null,
      });
      if (openBallots) expect(v.vote!.liveCounts!.p2).toBe(1);
      else expect(v.vote!.liveCounts).toBeNull();
    }
  });

  it('gizli oylamada sonuçtan sonra bile kimin kime oy verdiği oyunculara gitmez', () => {
    const g = createGame({ players: 6 }).ackAll().night(null).toDiscussion().expire();
    g.voteAll(g.villagers()[0]!);
    const v = view(g, 'p1');
    expect(v.log.some((l) => l.type === 'BALLOTS')).toBe(false);
    expect(v.log.some((l) => l.type === 'VOTE_RESULT')).toBe(true);
  });

  it('ölünce rol açıklanır; ayar kapalıysa açıklanmaz', () => {
    for (const revealRoleOnDeath of [true, false]) {
      const g = createGame({ players: 6, settings: { revealRoleOnDeath } }).ackAll();
      const victim = g.villagers()[0]!;
      g.night(victim);
      const v = view(g, g.villagers()[1]!);
      expect(roleOf(v, victim)).toBe(revealRoleOnDeath ? 'villager' : undefined);
      expect(JSON.stringify(v).includes('"roleId":"villager"')).toBe(true); // kendi rolü
    }
  });

  it('oyun bitince herkes tüm rolleri görür', () => {
    const g = createGame({ players: 5 }).ackAll();
    g.act({ type: 'PLAYER_LEFT', playerId: g.vampires()[0]! });
    const v = view(g, g.villagers()[0]!);
    expect(v.players.every((p) => p.roleId)).toBe(true);
    expect(v.winner).toBe('VILLAGE');
  });

  it('moderatör her şeyi görür', () => {
    const g = createGame({ players: 6, moderator: true }).ackAll();
    const target = g.villagers()[0]!;
    g.act({ type: 'NIGHT_ACTION', actor: g.vampires()[0]!, targetId: target });
    const v = view(g, 'mod');
    expect(v.me.kind).toBe('MODERATOR');
    expect(v.players.every((p) => p.roleId)).toBe(true);
    expect(v.moderator!.nightVotes).toEqual({ [g.vampires()[0]!]: target });
  });

  it('odaya sonradan giren izleyici yalnızca herkese açık bilgiyi görür', () => {
    const g = createGame({ players: 5 }).ackAll();
    const v = view(g, 'yabanci');
    expect(v.me.kind).toBe('SPECTATOR');
    expect(v.players.every((p) => p.roleId === undefined)).toBe(true);
    expect(v.night).toBeNull();
  });
});
