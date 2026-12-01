import type { GameModeId, PlayerId } from '@gece-yarisi/shared';
import type { EngineContext, ReduceResult, SettingsIssue } from './core/types';
import * as SPY from './modes/spy';
import * as VV from './modes/vampire-village';

/**
 * Sunucunun konuştuğu tek yüzey: oyun modundan habersiz kurulum, hamle, zamanlayıcı ve
 * görünüm. Durum `mode` alanıyla ayırt edilir; yeni mod = buraya bir dal.
 */
export type GameState = VV.VVState | SPY.SpyState;
export type GameAction = VV.VVAction | SPY.SpyAction;
export type GameView = VV.VVPlayerView | SPY.SpyPlayerView;

export interface ModeSettings {
  vv: VV.VVSettings;
  spy: SPY.SpySettings;
}

export const games = {
  validate(
    mode: GameModeId,
    settings: ModeSettings,
    playerIds: readonly PlayerId[],
    moderatorId: PlayerId | null,
  ): SettingsIssue[] {
    if (mode === 'SPY') {
      const issues = SPY.validateSpySettings(settings.spy, playerIds);
      if (moderatorId) issues.push({ code: 'SPY_NO_MODERATOR' });
      return issues;
    }
    return VV.validateSettings(settings.vv, playerIds);
  },

  setup(
    mode: GameModeId,
    playerIds: readonly PlayerId[],
    settings: ModeSettings,
    ctx: EngineContext & { moderatorId?: PlayerId | null },
  ): GameState {
    return mode === 'SPY'
      ? SPY.spyMode.setup(playerIds, settings.spy, ctx)
      : VV.vampireVillage.setup(playerIds, settings.vv, ctx);
  },

  reduce(state: GameState, action: GameAction, ctx: EngineContext): ReduceResult<GameState> {
    if (state.mode === 'SPY') return SPY.spyMode.reduce(state, action as SPY.SpyAction, ctx);
    return VV.vampireVillage.reduce(state, action as VV.VVAction, ctx);
  },

  onTimer(state: GameState, ctx: EngineContext): GameState {
    return state.mode === 'SPY'
      ? SPY.spyMode.onTimer(state, ctx)
      : VV.vampireVillage.onTimer(state, ctx);
  },

  nextDeadline(state: GameState): number | null {
    return state.mode === 'SPY'
      ? SPY.spyMode.nextDeadline(state)
      : VV.vampireVillage.nextDeadline(state);
  },

  view(state: GameState, viewerId: PlayerId): GameView {
    return state.mode === 'SPY'
      ? SPY.projectSpyView(state, viewerId)
      : VV.projectView(state, viewerId);
  },

  isOver: (state: GameState) => state.phase === 'GAME_OVER',
};
