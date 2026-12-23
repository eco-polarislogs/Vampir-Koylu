import type {
  AckResponse,
  ChatPayload,
  CreateRoomPayload,
  ErrorCode,
  JoinRoomPayload,
  PlayerId,
  ReactPayload,
  ReportPayload,
  UpdateSettingsPayload,
} from '@gece-yarisi/shared';
import { useConnection } from '../store/connection';
import { useRoom } from '../store/room';
import { getSocket, type GameSocket } from './socket';

/** Sunucu hatalarına ek olarak istemcinin kendi ürettiği hatalar. */
export type ClientError = ErrorCode | 'OFFLINE' | 'TIMEOUT';
export type ApiResult<T = null> = { ok: true; data: T } | { ok: false; error: ClientError };

const TIMEOUT_MS = 8_000;

async function call<T>(send: (s: GameSocket) => Promise<AckResponse<T>>): Promise<ApiResult<T>> {
  if (useConnection.getState().status !== 'online') return { ok: false, error: 'OFFLINE' };
  try {
    return await send(getSocket().timeout(TIMEOUT_MS) as GameSocket);
  } catch {
    return { ok: false, error: 'TIMEOUT' };
  }
}

export const api = {
  createRoom: (p: CreateRoomPayload) => call((s) => s.emitWithAck('room:create', p)),
  joinRoom: (p: JoinRoomPayload) => call((s) => s.emitWithAck('room:join', p)),
  async leaveRoom() {
    const res = await call((s) => s.emitWithAck('room:leave'));
    // Sunucu ulaşılamaz olsa bile kullanıcı menüye döner; koltuk süre dolunca boşalır.
    useRoom.setState({ view: null, closedReason: null });
    return res;
  },
  updateSettings: (p: UpdateSettingsPayload) =>
    call((s) => s.emitWithAck('room:updateSettings', p)),
  nearby: () => call((s) => s.emitWithAck('room:nearby')),
  kick: (playerId: PlayerId) => call((s) => s.emitWithAck('room:kick', { playerId })),
  start: () => call((s) => s.emitWithAck('room:start')),
  returnToLobby: () => call((s) => s.emitWithAck('room:returnToLobby')),

  ackReveal: () => call((s) => s.emitWithAck('game:ackReveal')),
  nightAction: (targetId: PlayerId) => call((s) => s.emitWithAck('game:nightAction', { targetId })),
  proposeVote: () => call((s) => s.emitWithAck('game:proposeVote')),
  respondProposal: (approve: boolean) =>
    call((s) => s.emitWithAck('game:respondProposal', { approve })),
  castVote: (targetId: PlayerId | 'SKIP') =>
    call((s) => s.emitWithAck('game:castVote', { targetId })),
  hunterShoot: (targetId: PlayerId) => call((s) => s.emitWithAck('game:hunterShoot', { targetId })),
  react: (p: ReactPayload) => call((s) => s.emitWithAck('game:react', p)),
  report: (p: ReportPayload) => call((s) => s.emitWithAck('chat:report', p)),
  createShow: () => call((s) => s.emitWithAck('show:create')),
  showAgain: () => call((s) => s.emitWithAck('show:again')),
  chat: (p: ChatPayload) => call((s) => s.emitWithAck('chat:send', p)),
  modAdvance: () => call((s) => s.emitWithAck('mod:advance')),
  modOpenVote: () => call((s) => s.emitWithAck('mod:openVote')),
  modExtend: (seconds: number) => call((s) => s.emitWithAck('mod:extend', { seconds })),
  modPause: () => call((s) => s.emitWithAck('mod:pause')),
  modResume: () => call((s) => s.emitWithAck('mod:resume')),
  guessLocation: (locationId: string) =>
    call((s) => s.emitWithAck('spy:guessLocation', { locationId })),
};
