import type { PlayerId } from '@gece-yarisi/shared';
import type { GameState } from '@gece-yarisi/game-engine';

/** Bir katılımcının LiveKit odasındaki izni. */
export interface VoiceGrant {
  canPublish: boolean;
  canSubscribe: boolean;
}

export type VoiceChannel = 'main' | 'night';

/**
 * Odanın ses planı: her kanalda kim ne yapabilir. Planda olmayan kimlik o kanala giremez
 * (token verilmez, bağlıysa çıkarılır).
 *
 * Gizli bilgi sızmasın diye iki kanal var:
 *  - main: herkes. Gece HERKESİN mikrofonu kapanır — köylüler "kimin mikrofonu hâlâ açık /
 *    kim konuşuyor" bilgisinden vampirleri çıkaramasın.
 *  - night: yalnızca vampirler. Oyun boyunca bağlı kalırlar (bağlanıp kopmaları ana kanalda
 *    görünmesin), mikrofon yalnızca gece açılır.
 */
export interface VoicePlan {
  main: Record<PlayerId, VoiceGrant>;
  night: Record<PlayerId, VoiceGrant>;
}

const TALK: VoiceGrant = { canPublish: true, canSubscribe: true };
const LISTEN: VoiceGrant = { canPublish: false, canSubscribe: true };

/**
 * @param members  odada (ayrılmamış) oyuncular
 * @param game     sürmekte olan oyun; lobide null
 */
export function voicePlan(members: PlayerId[], game: GameState | null): VoicePlan {
  const main: VoicePlan['main'] = {};
  const night: VoicePlan['night'] = {};

  if (!game || game.mode === 'SPY' || game.phase === 'GAME_OVER') {
    // Lobi, Ajan modu ve oyun sonu: herkes konuşur.
    for (const id of members) main[id] = TALK;
    return { main, night };
  }

  const isNight = game.phase === 'NIGHT';
  for (const id of members) {
    if (id === game.moderatorId) {
      main[id] = TALK;
      continue;
    }
    const seat = game.seats[id];
    if (!seat) {
      // Koltuğu olmayan (izleyici): yalnızca dinler.
      main[id] = LISTEN;
      continue;
    }
    // Ölüler (hayaletler) konuşamaz ama gündüzü dinler. Gece ana kanal zaten sessiz.
    main[id] = seat.alive && !isNight ? TALK : LISTEN;
    if (seat.team === 'VAMPIRES') {
      night[id] = seat.alive && isNight ? TALK : LISTEN;
    }
  }
  return { main, night };
}

export const sameGrant = (a: VoiceGrant | undefined, b: VoiceGrant | undefined) =>
  a?.canPublish === b?.canPublish && a?.canSubscribe === b?.canSubscribe;
