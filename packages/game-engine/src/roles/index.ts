import type { RoleId } from '@gece-yarisi/shared';
import type { RoleDefinition } from '../core/types';

export const vampire: RoleDefinition = {
  id: 'vampire',
  team: 'VAMPIRES',
  nightAction: { kind: 'KILL', priority: 20, groupVote: true },
  knowsAllies: true,
};

export const villager: RoleDefinition = {
  id: 'villager',
  team: 'VILLAGE',
  knowsAllies: false,
};

export const spy: RoleDefinition = { id: 'spy', team: 'SPY', knowsAllies: false };
export const agent: RoleDefinition = { id: 'agent', team: 'AGENTS', knowsAllies: false };

export const ROLES: Record<RoleId, RoleDefinition> = { vampire, villager, spy, agent };

/** Onaylanan varsayılan: 4–6 oyuncu → 1, 7–10 → 2, 11+ → 3 vampir. */
export function defaultVampireCount(playerCount: number): number {
  if (playerCount <= 6) return 1;
  if (playerCount <= 10) return 2;
  return 3;
}
