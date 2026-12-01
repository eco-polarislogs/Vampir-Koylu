import { useEffect, useState } from 'react';
import type { NearbyRoom } from '@gece-yarisi/shared';
import { useConnection } from '../store/connection';
import { api } from './api';

const POLL_MS = 3_000;

/**
 * Aynı Wi-Fi'daki, lobide bekleyen odalar. Ekran açıkken birkaç saniyede bir yenilenir;
 * sunucu ağ eşleşmesini IP karmasıyla yapar (istemci kimseyi "taramaz").
 */
export function useNearbyRooms(enabled = true): NearbyRoom[] {
  const online = useConnection((s) => s.status === 'online');
  const [rooms, setRooms] = useState<NearbyRoom[]>([]);

  useEffect(() => {
    if (!enabled || !online) {
      setRooms([]);
      return;
    }
    let alive = true;
    const tick = async () => {
      const res = await api.nearby();
      if (alive && res.ok) setRooms(res.data);
    };
    void tick();
    const id = setInterval(() => void tick(), POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [enabled, online]);

  return rooms;
}
