import { useEffect, useState } from 'react';
import type { PlayerId, RoomPlayer } from '@gece-yarisi/shared';
import type { SPY, VV } from '@gece-yarisi/game-engine';
import { serverNow } from '../../store/connection';
import type { AppRoomView } from '../../store/room';

/** Vampir-Köylü ekranlarının girdisi: oda görünümü + içindeki oyun görünümü. */
export interface GameProps {
  view: AppRoomView;
  game: VV.VVPlayerView;
}

/** Ajan modu ekranlarının girdisi. */
export interface SpyProps {
  view: AppRoomView;
  game: SPY.SpyPlayerView;
}

type WithRoom<P> = P & {
  nickname: string;
  avatar: string;
  connected: boolean;
  left: boolean;
};

/** Ortak bileşenlerin (PlayerTile vb.) beklediği oyuncu; Ajan oyuncusu bunun üst kümesidir. */
export type GamePlayer = WithRoom<VV.VVPlayerView['players'][number]>;
export type SpyGamePlayer = WithRoom<SPY.SpyPlayerView['players'][number]>;

/** Oyun koltuklarını oda oyuncularıyla (takma ad, avatar, bağlantı) birleştirir. */
export function seatPlayers<G extends VV.VVPlayerView | SPY.SpyPlayerView>(
  view: AppRoomView,
  game: G,
): WithRoom<G['players'][number]>[] {
  const byId = new Map<PlayerId, RoomPlayer>(view.players.map((p) => [p.id, p]));
  return (game.players as G['players'][number][]).map((p) => {
    const rp = byId.get(p.id);
    return {
      ...p,
      nickname: rp?.nickname ?? '?',
      avatar: rp?.avatar ?? 'moon',
      connected: rp?.connected ?? false,
      left: rp?.left ?? true,
    };
  });
}

export function nameOf(view: AppRoomView, id: PlayerId | null | undefined): string {
  return view.players.find((p) => p.id === id)?.nickname ?? '?';
}

/** Sunucu saatine göre `endsAt`'a kalan süre (ms); 250 ms'de bir yenilenir. */
export function useRemaining(endsAt: number | null): number | null {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (endsAt === null) return;
    setNow(serverNow());
    const id = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return endsAt === null ? null : Math.max(0, endsAt - now);
}

/**
 * Ekran açıldıktan `ms` sonra true olur. Faz değişince önceki ekrandaki bir butonun yerine
 * gelen butona (ör. "Hazırım" → "Suçla") kazara basılmasını engellemek için.
 */
export function useArmed(ms = 1200): boolean {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setArmed(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return armed;
}

export function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
}
