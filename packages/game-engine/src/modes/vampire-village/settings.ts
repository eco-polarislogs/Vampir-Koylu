import { LIMITS, type PlayerId } from '@gece-yarisi/shared';
import type { SettingsIssue } from '../../core/types';
import { defaultVampireCount } from '../../roles';
import type { VVSettings, VVTimers } from './types';

export const DEFAULT_TIMERS: VVTimers = {
  revealSec: 20,
  nightSec: 30,
  announceSec: 5,
  discussionSec: 120,
  votingSec: 20,
  voteResultSec: 6,
  proposalSec: 15,
  proposalCooldownSec: 30,
};

export function defaultSettings(
  playerCount: number,
  environment: 'LOCAL' | 'ONLINE' = 'LOCAL',
): VVSettings {
  return {
    vampireCount: defaultVampireCount(playerCount),
    timers: { ...DEFAULT_TIMERS },
    tieRule: 'NO_ELIMINATION',
    revealRoleOnDeath: true,
    decoyNightTask: environment === 'LOCAL',
    openBallots: false,
  };
}

/** `playerIds` moderatör hariç, rol alacak oyunculardır. */
export function validateSettings(
  settings: VVSettings,
  playerIds: readonly PlayerId[],
): SettingsIssue[] {
  const issues: SettingsIssue[] = [];
  const n = playerIds.length;
  if (n < LIMITS.minPlayers)
    issues.push({ code: 'TOO_FEW_PLAYERS', params: { min: LIMITS.minPlayers } });
  if (n > LIMITS.maxPlayers)
    issues.push({ code: 'TOO_MANY_PLAYERS', params: { max: LIMITS.maxPlayers } });
  if (new Set(playerIds).size !== n) issues.push({ code: 'DUPLICATE_PLAYER' });

  const v = settings.vampireCount;
  if (!Number.isInteger(v) || v < 1) issues.push({ code: 'NEED_A_VAMPIRE' });
  // Başlangıçta vampirler köylülerden az olmalı, yoksa oyun anında biter.
  else if (n >= LIMITS.minPlayers && v * 2 >= n) {
    issues.push({ code: 'TOO_MANY_VAMPIRES', params: { max: Math.ceil(n / 2) - 1 } });
  }

  for (const [key, sec] of Object.entries(settings.timers)) {
    if (!Number.isFinite(sec) || sec < 3 || sec > 900) {
      issues.push({ code: 'INVALID_TIMER', params: { key } });
    }
  }
  return issues;
}
