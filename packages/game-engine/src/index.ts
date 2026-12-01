export * from './core/rng';
export * from './core/types';
export * from './core/voting';
export * from './roles';
export * as VV from './modes/vampire-village';
export * as SPY from './modes/spy';
export * from './games';

import type { VVSettings } from './modes/vampire-village';
import type { SpySettings } from './modes/spy';
/** Oda ayarlarında mod başına ayar tipleri (istemci RoomView'ı bunlarla somutlaştırır). */
export type GameSettings = VVSettings;
export type SpyGameSettings = SpySettings;
