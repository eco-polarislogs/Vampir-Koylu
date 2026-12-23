import { create } from 'zustand';
import type { PlayerId, ReactionId, ReactionMessage } from '@gece-yarisi/shared';

/** Balonun ekranda kalma süresi. */
export const BUBBLE_MS = 4_500;

interface ReactionState {
  /** Oyuncunun şu an görünen tepkisi (en sonuncusu). */
  live: Record<PlayerId, ReactionMessage & { key: number }>;
  /** Tepki tepsisi açık mı */
  open: boolean;
  /** Hedefli tepki seçildi, sıra oyuncu seçmekte */
  picking: ReactionId | null;
}

export const useReactions = create<ReactionState>(() => ({ live: {}, open: false, picking: null }));

export const closeReactions = () => useReactions.setState({ open: false, picking: null });

let seq = 0;

export function pushReaction(msg: ReactionMessage) {
  const key = ++seq;
  useReactions.setState((s) => ({ live: { ...s.live, [msg.from]: { ...msg, key } } }));
  setTimeout(() => {
    useReactions.setState((s) => {
      if (s.live[msg.from]?.key !== key) return s;
      const { [msg.from]: _gone, ...live } = s.live;
      return { live };
    });
  }, BUBBLE_MS);
}
