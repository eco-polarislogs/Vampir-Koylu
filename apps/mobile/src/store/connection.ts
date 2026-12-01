import { create } from 'zustand';

export type ConnectionStatus = 'connecting' | 'online' | 'offline' | 'outdated';

interface ConnectionState {
  status: ConnectionStatus;
  playerId: string | null;
  /** serverTime ≈ Date.now() + clockOffsetMs — faz sayaçları bununla hesaplanır. */
  clockOffsetMs: number;
  rttMs: number | null;
}

export const useConnection = create<ConnectionState>(() => ({
  status: 'connecting',
  playerId: null,
  clockOffsetMs: 0,
  rttMs: null,
}));

export const serverNow = () => Date.now() + useConnection.getState().clockOffsetMs;
