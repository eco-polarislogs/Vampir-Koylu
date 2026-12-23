import { create } from 'zustand';
import type { PlayerId, ReactionId, ReactionMessage } from '@gece-yarisi/shared';

/** Balonun ekranda kalma süresi. */
export const BUBBLE_MS = 4_500;

/** Oyuncu kartının üstünde beliren balon: hazır tepki ya da yazışma mesajı. */
export type Bubble = { reaction: ReactionMessage } | { text: string };

interface ReactionState {
  /** Oyuncunun şu an görünen balonu (en sonuncusu). */
  live: Record<PlayerId, Bubble & { key: number }>;
  /** Tepki tepsisi açık mı */
  open: boolean;
  /** Hedefli tepki seçildi, sıra oyuncu seçmekte */
  picking: ReactionId | null;
}

export const useReactions = create<ReactionState>(() => ({ live: {}, open: false, picking: null }));

export const closeReactions = () => useReactions.setState({ open: false, picking: null });

let seq = 0;

export function pushBubble(from: PlayerId, bubble: Bubble) {
  const key = ++seq;
  useReactions.setState((s) => ({ live: { ...s.live, [from]: { ...bubble, key } } }));
  setTimeout(() => {
    useReactions.setState((s) => {
      if (s.live[from]?.key !== key) return s;
      const { [from]: _gone, ...live } = s.live;
      return { live };
    });
  }, BUBBLE_MS);
}
