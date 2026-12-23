import { io, type Socket } from 'socket.io-client';
import {
  PROTOCOL_VERSION,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@gece-yarisi/shared';
import type { GameSettings, GameView, SpyGameSettings } from '@gece-yarisi/game-engine';
import { useConnection } from '../store/connection';
import { pushMessage, resetBlocked, setHistory, useChat } from '../chat/store';
import { pushBubble } from '../store/reactions';
import { useRoom } from '../store/room';
import { playSound } from '../sound/engine';
import { resolveServerUrl } from './config';
import { clearSessionToken, loadSessionToken, saveSessionToken } from './identity';
import { resetProfile } from '../store/profile';
import { resetRules } from '../store/rules';

export type GameSocket = Socket<
  ServerToClientEvents<GameView, GameSettings, SpyGameSettings>,
  ClientToServerEvents
>;

let socket: GameSocket | null = null;
let lastPop = 0;

/** Kısa balon sesi; herkes aynı anda yazınca patlamış mısıra dönmesin. */
function pop() {
  const now = Date.now();
  if (now - lastPop > 900) playSound('pop', 0.6);
  lastPop = now;
}

/** Tekil bağlantı. Ekranlar doğrudan socket'e değil, store'lara bakar. */
export function getSocket(): GameSocket {
  if (socket) return socket;
  const s: GameSocket = io(resolveServerUrl(), {
    transports: ['websocket'],
    reconnectionDelayMax: 5_000,
  });
  const set = useConnection.setState;

  s.on('connect', async () => {
    set({ status: 'connecting' });
    try {
      const sessionToken = (await loadSessionToken()) ?? undefined;
      const res = await s.timeout(5_000).emitWithAck('system:hello', {
        protocolVersion: PROTOCOL_VERSION,
        sessionToken,
      });
      if (!res.ok) {
        set({ status: res.error === 'PROTOCOL_MISMATCH' ? 'outdated' : 'offline' });
        return;
      }
      await saveSessionToken(res.data.sessionToken);
      // Sunucu bizi bir odada tanımıyorsa (ör. sunucu yeniden başladı) eski görünüm geçersiz.
      if (!res.data.roomCode) useRoom.setState({ view: null });
      set({ status: 'online', playerId: res.data.playerId });
      await syncClock(s);
    } catch {
      set({ status: 'offline' });
    }
  });
  s.on('disconnect', () => set({ status: 'connecting' }));
  s.io.on('reconnect_failed', () => set({ status: 'offline' }));
  s.on('connect_error', () => set({ status: 'offline' }));

  s.on('room:view', (view) => useRoom.setState({ view, closedReason: null }));
  s.on('game:reaction', (msg) => {
    if (useChat.getState().muted.has(msg.from)) return;
    pushBubble(msg.from, { reaction: msg });
    pop();
  });
  s.on('chat:message', (msg) => {
    pushMessage(msg);
    if (useChat.getState().muted.has(msg.from)) return;
    pushBubble(msg.from, { text: msg.text });
    // Vampir fısıltısı ses çıkarmaz: yanındaki biri sesten rolünü anlamasın.
    if (msg.channel === 'all' && msg.from !== useRoom.getState().view?.me) pop();
  });
  s.on('chat:history', (msg) => {
    if (useRoom.getState().view?.code === msg.code) setHistory(msg.messages);
  });
  s.on('room:closed', (msg) => {
    const current = useRoom.getState().view;
    if (current && current.code !== msg.code) return;
    // Kendi isteğimizle ayrıldıysak ekran zaten menüye döndü; nedeni yalnızca atılınca göster.
    useRoom.setState({ view: null, closedReason: msg.reason === 'KICKED' ? 'KICKED' : null });
  });

  socket = s;
  return s;
}

/** Gidiş-dönüş süresinin yarısını düşerek sunucu saat farkını tahmin eder (3 örneğin en iyisi). */
async function syncClock(s: GameSocket) {
  let best: { rtt: number; offset: number } | null = null;
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const res = await s.timeout(3_000).emitWithAck('system:ping', t0);
    const t1 = Date.now();
    if (!res.ok) continue;
    const rtt = t1 - t0;
    const offset = res.data.serverTime - (t0 + rtt / 2);
    if (!best || rtt < best.rtt) best = { rtt, offset };
  }
  if (best) useConnection.setState({ clockOffsetMs: best.offset, rttMs: best.rtt });
}

/**
 * "Verilerimi sil": cihazdaki oturum anahtarını ve profili siler, sonra yeniden bağlanır.
 * Anahtarsız bağlanınca sunucu yepyeni bir kimlik verir; eski kimlikle bağ kalmaz.
 * Odadayken çağrılmamalı (ekran bunu engeller) — koltuk eski kimliğe bağlı.
 */
export async function resetIdentity() {
  await Promise.all([clearSessionToken(), resetProfile(), resetRules(), resetBlocked()]);
  useRoom.setState({ view: null });
  const s = getSocket();
  s.disconnect();
  s.connect();
}
