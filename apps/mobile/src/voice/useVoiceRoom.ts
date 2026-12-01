import { useEffect } from 'react';
import type { AppRoomView } from '../store/room';
import { setVoiceChannels } from './engine';

/**
 * Oda ekranı açıkken hangi ses kanallarına bağlı olunacağını belirler:
 * online odada ana kanal; oyun sürerken vampirsen gece kanalı da (oyun boyunca açık kalır,
 * böylece gece bağlanıp kopman ana kanalda kimseye bir şey söylemez).
 */
export function useVoiceRoom(view: AppRoomView | null) {
  const online = view?.settings.environment === 'ONLINE';
  const game = view?.game;
  const vampire =
    !!game &&
    game.mode === 'VAMPIRE_VILLAGE' &&
    game.phase !== 'GAME_OVER' &&
    game.me.team === 'VAMPIRES';

  useEffect(() => {
    setVoiceChannels({ main: online, night: online && vampire });
  }, [online, vampire]);

  useEffect(() => () => setVoiceChannels({ main: false, night: false }), []);
}
