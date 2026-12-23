import { LIMITS, type PlayerId } from '@gece-yarisi/shared';
import type { SettingsIssue } from '../../core/types';
import { defaultVampireCount, SPECIAL_ROLES } from '../../roles';
import type { VVSettings, VVTimers } from './types';

export const DEFAULT_TIMERS: VVTimers = {
  revealSec: 20,
  nightSec: 30,
  // Sinematik (gün doğumu + ölüm sahnesi) sığsın.
  announceSec: 8,
  discussionSec: 120,
  votingSec: 20,
  voteResultSec: 8,
  proposalSec: 15,
  proposalCooldownSec: 30,
  hunterSec: 20,
};

/** Yazışmak konuşmaktan yavaş: online odada tartışma daha uzun. */
export const defaultDiscussionSec = (environment: 'LOCAL' | 'ONLINE') =>
  environment === 'ONLINE' ? 180 : DEFAULT_TIMERS.discussionSec;

export function defaultSettings(
  playerCount: number,
  environment: 'LOCAL' | 'ONLINE' = 'LOCAL',
): VVSettings {
  return {
    vampireCount: defaultVampireCount(playerCount),
    roles: { doctor: false, seer: false, hunter: false, jester: false },
    timers: { ...DEFAULT_TIMERS, discussionSec: defaultDiscussionSec(environment) },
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

  const specials = SPECIAL_ROLES.filter((r) => settings.roles[r]).length;
  // Özel roller köylülerden çıkar: vampir dışında yeterli kişi olmalı.
  if (Number.isInteger(v) && v >= 1 && n >= LIMITS.minPlayers && specials > n - v) {
    issues.push({ code: 'TOO_MANY_ROLES', params: { max: Math.max(0, n - v) } });
  }

  for (const [key, sec] of Object.entries(settings.timers)) {
    if (!Number.isFinite(sec) || sec < 3 || sec > 900) {
      issues.push({ code: 'INVALID_TIMER', params: { key } });
    }
  }
  return issues;
}
