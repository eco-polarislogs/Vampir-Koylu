import { useEffect } from 'react';
import { Keyboard } from 'react-native';
import type { Phase } from '@gece-yarisi/shared';
import { useRoom } from '../store/room';
import { isTalkPhase, showChat, useChat } from './store';

/**
 * Telefonda pencereyi oyuna göre açıp kapatır: tartışma başlayınca açılır, oylama ya da gece
 * gelince kapanır (hedef seçilecek ızgarayı örtmesin). Hayaletin seçeceği bir şey yok, dokunulmaz.
 */
export function useChatFlow(phase: Phase) {
  useEffect(() => {
    if (useRoom.getState().view?.chat === 'ghosts') return;
    const talk = isTalkPhase(phase);
    if (!talk) Keyboard.dismiss();
    showChat(talk && useChat.getState().autoOpen);
  }, [phase]);
}
