import { expect } from 'vitest';
import { createRng, type Rng } from '../core/rng';
import { VV } from '../index';

export interface GameOptions {
  players?: number;
  seed?: number;
  moderator?: boolean;
  settings?: Partial<VV.VVSettings>;
  environment?: 'LOCAL' | 'ONLINE';
}

/** Tohumlu RNG + sahte saat ile tek bir oyunu süren yardımcı. */
export function createGame(opts: GameOptions = {}) {
  const n = opts.players ?? 5;
  const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
  const settings: VV.VVSettings = {
    ...VV.defaultSettings(n, opts.environment ?? 'ONLINE'),
    ...opts.settings,
  };
  const rng: Rng = createRng(opts.seed ?? 1);
  let now = 1_000_000;
  const moderatorId = opts.moderator ? 'mod' : null;
  let state = VV.vampireVillage.setup(ids, settings, { rng, now, moderatorId });

  const g = {
    ids,
    moderatorId,
    get state() {
      return state;
    },
    get now() {
      return now;
    },
    /** Hamlenin kabul edilmesini bekler. */
    act(action: VV.VVAction) {
      const res = VV.vampireVillage.reduce(state, action, { rng, now });
      if (!res.ok) throw new Error(`Beklenmeyen ret: ${res.error} (${JSON.stringify(action)})`);
      state = res.state;
      return g;
    },
    /** Hamlenin reddedilmesini bekler ve hata kodunu döner. */
    reject(action: VV.VVAction) {
      const res = VV.vampireVillage.reduce(state, action, { rng, now });
      expect(res.ok).toBe(false);
      return res.ok ? null : res.error;
    },
    tick(ms: number) {
      now += ms;
      state = VV.vampireVillage.onTimer(state, { rng, now });
      return g;
    },
    /** Bir sonraki zamanlayıcıya kadar ilerler. */
    expire() {
      const d = VV.vampireVillage.nextDeadline(state);
      if (d === null) throw new Error('Bekleyen zamanlayıcı yok');
      return g.tick(Math.max(0, d - now));
    },
    vampires: () => ids.filter((id) => state.seats[id]!.team === 'VAMPIRES'),
    villagers: () => ids.filter((id) => state.seats[id]!.team === 'VILLAGE'),
    byRole: (roleId: string) => ids.find((id) => state.seats[id]!.roleId === roleId)!,
    alive: () => ids.filter((id) => state.seats[id]!.alive),
    lastLog: <T extends VV.GameLogEntry['type']>(type: T) =>
      [...state.log].reverse().find((l) => l.type === type) as
        Extract<VV.LogRecord, { type: T }> | undefined,
    ackAll() {
      for (const id of ids) g.act({ type: 'ACK_REVEAL', actor: id });
      return g;
    },
    /** Tüm vampirler `target`ı seçer; yan yana modda köylüler sahte görevi yapar. */
    night(target: string | null) {
      const vamps = g.vampires().filter((v) => state.seats[v]!.alive);
      if (target)
        for (const v of vamps) g.act({ type: 'NIGHT_ACTION', actor: v, targetId: target });
      if (state.phase === 'NIGHT' && state.settings.decoyNightTask) {
        for (const id of g.alive()) {
          if (state.phase !== 'NIGHT') break;
          if (state.seats[id]!.team === 'VAMPIRES') continue;
          const other = g.alive().find((x) => x !== id)!;
          g.act({ type: 'NIGHT_ACTION', actor: id, targetId: other });
        }
      }
      if (state.phase === 'NIGHT') g.expire();
      return g;
    },
    /** Duyuruyu geçip tartışmaya gelir. */
    toDiscussion() {
      if (state.phase === 'DAY_ANNOUNCE') g.expire();
      expect(state.phase).toBe('DAY_DISCUSSION');
      return g;
    },
    /** Herkes `target`a oy verir (hedefin kendisi pas geçer). */
    voteAll(target: string) {
      for (const id of [...(state.vote?.eligibleVoters ?? [])]) {
        g.act({ type: 'CAST_VOTE', actor: id, targetId: id === target ? 'SKIP' : target });
      }
      return g;
    },
  };
  return g;
}
