import type { EngineError, GameModeId, PlayerId, RoleId, Team } from '@gece-yarisi/shared';
import type { Rng } from './rng';

export type NightActionKind = 'KILL' | 'PROTECT' | 'INSPECT';

/** Yeni rol eklemek = roles/ altına bu arayüzü uygulayan bir dosya. */
export interface RoleDefinition {
  id: RoleId;
  team: Team;
  /** Gece hamlesi varsa; düşük öncelik önce çözülür (PROTECT → KILL → INSPECT). */
  nightAction?: { kind: NightActionKind; priority: number; groupVote: boolean };
  /** Aynı roldekiler birbirini görür (ör. vampirler). */
  knowsAllies: boolean;
}

export interface SettingsIssue {
  code: string;
  params?: Record<string, string | number>;
}

export type { EngineError };

export type ReduceResult<S> = { ok: true; state: S } | { ok: false; error: EngineError };

export interface EngineContext {
  rng: Rng;
  now: number;
}

/**
 * Her oyun modu bu sözleşmeyi uygular. Tüm fonksiyonlar saftır:
 * zaman (`now`) ve rastgelelik (`rng`) dışarıdan verilir, girdi durumu asla değiştirilmez.
 */
export interface GameMode<State, Settings, Action> {
  id: GameModeId;
  validateSettings(settings: Settings, playerIds: readonly PlayerId[]): SettingsIssue[];
  setup(
    playerIds: readonly PlayerId[],
    settings: Settings,
    ctx: EngineContext & { moderatorId?: PlayerId | null },
  ): State;
  reduce(state: State, action: Action, ctx: EngineContext): ReduceResult<State>;
  /** Sunucu, `nextDeadline` geldiğinde çağırır. Süresi dolan ne varsa ilerletir. */
  onTimer(state: State, ctx: EngineContext): State;
  /** Bir sonraki zamanlayıcı anı (ms) — yoksa null. */
  nextDeadline(state: State): number | null;
  checkWin(state: State): Team | null;
}
