import { useWindowDimensions } from 'react-native';
import { create } from 'zustand';
import type { ChatChannel, ChatMessage, Phase, PlayerId } from '@gece-yarisi/shared';
import { useRoom } from '../store/room';

/** Cihazda tutulan mesaj sayısı üst sınırı. */
const KEEP = 200;
/** Bu genişlikten itibaren yazışma ayrı bir sütunda hep açık durur (bilgisayar, tablet). */
const DOCK_WIDTH = 1000;

interface ChatState {
  messages: ChatMessage[];
  /** Telefonda yazışma penceresi açık mı */
  open: boolean;
  /** Pencere kapalıyken gelen mesaj sayısı */
  unread: number;
  /** Tartışma başlayınca pencere kendiliğinden açılsın mı (kullanıcı kapatırsa bir daha açılmaz) */
  autoOpen: boolean;
  /** Bu cihazda susturulan oyuncular */
  muted: ReadonlySet<PlayerId>;
  /** Yazılmakta olan mesaj ve hangi kanal için yazıldığı */
  draft: { text: string; channel: ChatChannel | null };
}

const EMPTY = { text: '', channel: null };

export const useChat = create<ChatState>(() => ({
  messages: [],
  open: false,
  unread: 0,
  autoOpen: true,
  muted: new Set(),
  draft: EMPTY,
}));

export const clearDraft = () => useChat.setState({ draft: EMPTY });

/** Yazışma yalnızca online odada var. */
export const useChatEnabled = () => useRoom((s) => s.view?.settings.environment === 'ONLINE');

export function useChatDocked() {
  const { width } = useWindowDimensions();
  return useChatEnabled() && width >= DOCK_WIDTH;
}

export function pushMessage(msg: ChatMessage) {
  const mine = msg.from === useRoom.getState().view?.me;
  useChat.setState((s) => {
    if (s.messages.some((m) => m.id === msg.id)) return s;
    return {
      messages: [...s.messages, msg].slice(-KEEP),
      unread: s.open || mine || s.muted.has(msg.from) ? s.unread : s.unread + 1,
    };
  });
}

export const setHistory = (messages: ChatMessage[]) => useChat.setState({ messages });

/** Tartışılan fazlar: telefonda pencere kendiliğinden açılır. */
export const isTalkPhase = (phase?: Phase) =>
  phase === 'DAY_DISCUSSION' || phase === 'SPY_QUESTIONING';

/** Kullanıcı düğmeye bastı. Tartışma sırasında kapatırsa sonraki turlarda kendiliğinden açılmaz. */
export function toggleChat() {
  const talking = isTalkPhase(useRoom.getState().view?.game?.phase);
  useChat.setState((s) => ({
    open: !s.open,
    autoOpen: talking ? !s.open : s.autoOpen,
    unread: 0,
  }));
}

/** Oyun akışı açıp kapatır; kullanıcının tercihi değişmez. */
export const showChat = (open: boolean) =>
  useChat.setState((s) => ({ open, unread: open ? 0 : s.unread }));

export function toggleMute(id: PlayerId) {
  useChat.setState((s) => {
    const muted = new Set(s.muted);
    if (!muted.delete(id)) muted.add(id);
    return { muted };
  });
}

// Başka odaya geçince (ya da odadan çıkınca) önceki odanın yazışması görünmesin.
useRoom.subscribe((s, prev) => {
  if (s.view?.code !== prev.view?.code)
    useChat.setState({
      messages: [],
      open: false,
      unread: 0,
      autoOpen: true,
      muted: new Set(),
      draft: EMPTY,
    });
});
