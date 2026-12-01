import { LIMITS, type PlayerId } from '@gece-yarisi/shared';
import type { SettingsIssue } from '../../core/types';
import type { SpySettings, SpyTimers } from './types';

export const DEFAULT_SPY_TIMERS: SpyTimers = {
  revealSec: 20,
  questioningSec: 480,
  votingSec: 20,
  finalVoteSec: 30,
  voteResultSec: 6,
  proposalSec: 15,
  proposalCooldownSec: 30,
};

/** 2 ajan ancak kalabalık grupta anlamlı. */
export const MIN_PLAYERS_FOR_TWO_SPIES = 7;

export function defaultSpySettings(): SpySettings {
  return { spyCount: 1, timers: { ...DEFAULT_SPY_TIMERS } };
}

/** `playerIds`: rol alacak oyuncular (Ajan modunda oyuncu-moderatör yok). */
export function validateSpySettings(
  settings: SpySettings,
  playerIds: readonly PlayerId[],
): SettingsIssue[] {
  const issues: SettingsIssue[] = [];
  const n = playerIds.length;
  if (n < LIMITS.minPlayers)
    issues.push({ code: 'TOO_FEW_PLAYERS', params: { min: LIMITS.minPlayers } });
  if (n > LIMITS.maxPlayers)
    issues.push({ code: 'TOO_MANY_PLAYERS', params: { max: LIMITS.maxPlayers } });
  if (new Set(playerIds).size !== n) issues.push({ code: 'DUPLICATE_PLAYER' });
  if (settings.spyCount !== 1 && settings.spyCount !== 2)
    issues.push({ code: 'INVALID_SPY_COUNT' });
  else if (settings.spyCount === 2 && n >= LIMITS.minPlayers && n < MIN_PLAYERS_FOR_TWO_SPIES) {
    issues.push({ code: 'TWO_SPIES_NEED_PLAYERS', params: { min: MIN_PLAYERS_FOR_TWO_SPIES } });
  }
  for (const [key, sec] of Object.entries(settings.timers)) {
    if (!Number.isFinite(sec) || sec < 3 || sec > 900) {
      issues.push({ code: 'INVALID_TIMER', params: { key } });
    }
  }
  return issues;
}
