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

/** Her gece bir kişiyi korur; aynı kişiyi iki gece üst üste koruyamaz. */
export const doctor: RoleDefinition = {
  id: 'doctor',
  team: 'VILLAGE',
  nightAction: { kind: 'PROTECT', priority: 10, groupVote: false },
  knowsAllies: false,
};

/** Her gece bir kişinin vampir olup olmadığını öğrenir. */
export const seer: RoleDefinition = {
  id: 'seer',
  team: 'VILLAGE',
  nightAction: { kind: 'INSPECT', priority: 30, groupVote: false },
  knowsAllies: false,
};

/** Öldüğünde (gece ya da oylamayla) son bir atışla yanında birini götürür. */
export const hunter: RoleDefinition = { id: 'hunter', team: 'VILLAGE', knowsAllies: false };

/**
 * Tek başına oynar: köy onu oylamayla atarsa oyunu O kazanır. Gece ölürse ya da avcı vurursa
 * kaybeder. Vampirler için sıradan bir hedeftir; gözcüye "vampir değil" görünür.
 */
export const jester: RoleDefinition = { id: 'jester', team: 'JESTER', knowsAllies: false };

export const spy: RoleDefinition = { id: 'spy', team: 'SPY', knowsAllies: false };
export const agent: RoleDefinition = { id: 'agent', team: 'AGENTS', knowsAllies: false };

export const ROLES: Record<RoleId, RoleDefinition> = {
  vampire,
  villager,
  doctor,
  seer,
  hunter,
  jester,
  spy,
  agent,
};

/** Lobide açılıp kapanabilen özel roller (her biri en fazla bir kişi, bir köylünün yerine). */
export const SPECIAL_ROLES = ['doctor', 'seer', 'hunter', 'jester'] as const;
export type SpecialRoleId = (typeof SPECIAL_ROLES)[number];

/** Onaylanan varsayılan: 4–6 oyuncu → 1, 7–10 → 2, 11+ → 3 vampir. */
export function defaultVampireCount(playerCount: number): number {
  if (playerCount <= 6) return 1;
  if (playerCount <= 10) return 2;
  return 3;
}
