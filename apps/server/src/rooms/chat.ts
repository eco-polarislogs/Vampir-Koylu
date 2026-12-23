import type { ChatChannel, Environment, PlayerId } from '@gece-yarisi/shared';
import type { GameState } from '@gece-yarisi/game-engine';

/** Oyunda söz hakkı kalmamış: ölü, ayrılmış, yakalanmış ajan ya da izleyici. */
export function isOut(game: GameState, id: PlayerId): boolean {
  if (game.phase === 'GAME_OVER' || id === game.moderatorId) return false;
  if (game.mode === 'SPY') return !game.seats[id]?.active || game.seats[id].caught;
  return !game.seats[id]?.alive;
}

const isVampire = (game: GameState, id: PlayerId) =>
  game.mode === 'VAMPIRE_VILLAGE' && game.seats[id]?.team === 'VAMPIRES';

/** Bu oyuncu şu an hangi kanala yazabilir? null = yazamaz (yalnızca okur). */
export function chatChannel(
  environment: Environment,
  game: GameState | null,
  id: PlayerId,
): ChatChannel | null {
  // Yan yana oyunda konuşma masada: gizli yazışma oyunu bozar.
  if (environment !== 'ONLINE') return null;
  if (!game || game.phase === 'GAME_OVER' || id === game.moderatorId) return 'all';
  if (isOut(game, id)) return 'ghosts';
  if (game.phase === 'ROLE_REVEAL') return null;
  if (game.phase === 'NIGHT') {
    // Tek başına kalan vampirin fısıldayacağı kimse yok.
    const allies = Object.keys(game.seats).filter((s) => isVampire(game, s) && !isOut(game, s));
    return isVampire(game, id) && allies.length > 1 ? 'vampires' : null;
  }
  return 'all';
}

/** Bu kanala yazılanı bu oyuncu görür mü? */
export function canReadChat(channel: ChatChannel, game: GameState | null, id: PlayerId): boolean {
  if (channel === 'all' || !game || id === game.moderatorId) return true;
  return channel === 'vampires' ? isVampire(game, id) : isOut(game, id);
}
