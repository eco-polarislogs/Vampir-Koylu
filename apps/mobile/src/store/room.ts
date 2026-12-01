import { create } from 'zustand';
import type { RoomView } from '@gece-yarisi/shared';
import type { GameSettings, GameView, SpyGameSettings } from '@gece-yarisi/game-engine';

export type AppRoomView = RoomView<GameView, GameSettings, SpyGameSettings>;

interface RoomState {
  /** Sunucunun bu cihaza gönderdiği son oda görünümü; odada değilse null. */
  view: AppRoomView | null;
  /** Oda bizim isteğimiz dışında kapandıysa nedeni (atıldı vb.) — ekran bir kez gösterir. */
  closedReason: 'KICKED' | 'LEFT' | null;
}

export const useRoom = create<RoomState>(() => ({ view: null, closedReason: null }));
