import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import {
  PROTOCOL_VERSION,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@gece-yarisi/shared';
import { createGameServer } from '../app';
import { VoiceService, type VoiceBackend } from './voice-service';

/** Sahte LiveKit: bileti "oda|kimlik|konuşabilir" olarak döndürür, izin çağrılarını kaydeder. */
const calls: string[] = [];
const backend: VoiceBackend = {
  url: 'wss://ses.test',
  token: async (room, id, _n, g) => `${room}|${id}|${g.canPublish}`,
  setPermission: async (room, id, g) => void calls.push(`${room} ${id} ${g.canPublish}`),
  remove: async () => {},
  deleteRoom: async (room) => void calls.push(`delete ${room}`),
};

const { httpServer, io } = createGameServer({ voice: new VoiceService(backend) });
let url = '';
const clients: Socket<ServerToClientEvents, ClientToServerEvents>[] = [];

async function player() {
  const c: Socket<ServerToClientEvents, ClientToServerEvents> = connect(url, {
    transports: ['websocket'],
  });
  clients.push(c);
  await new Promise<void>((r) => c.on('connect', () => r()));
  const hello = await c.emitWithAck('system:hello', { protocolVersion: PROTOCOL_VERSION });
  if (!hello.ok) throw new Error('hello');
  return { c, id: hello.data.playerId };
}

beforeAll(async () => {
  await new Promise<void>((r) => httpServer.listen(0, r));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const c of clients) c.close();
  await new Promise<void>((r) => io.close(() => r()));
});

describe('voice:ticket', () => {
  it('yan yana odada ses kapalı', async () => {
    const { c } = await player();
    await c.emitWithAck('room:create', { nickname: 'Ali', avatar: 'fox', environment: 'LOCAL' });
    expect(await c.emitWithAck('voice:ticket', { channel: 'main' })).toEqual({
      ok: false,
      error: 'VOICE_DISABLED',
    });
  });

  it('online lobide ana kanal bileti verir; gece kanalı yok', async () => {
    const { c, id } = await player();
    const room = await c.emitWithAck('room:create', {
      nickname: 'Ayşe',
      avatar: 'fox',
      environment: 'ONLINE',
    });
    if (!room.ok) throw new Error('create');
    expect(await c.emitWithAck('voice:ticket', { channel: 'main' })).toEqual({
      ok: true,
      data: { url: 'wss://ses.test', token: `gy-${room.data.code}|${id}|true` },
    });
    expect(await c.emitWithAck('voice:ticket', { channel: 'night' })).toEqual({
      ok: false,
      error: 'NOT_ALLOWED',
    });
  });

  it('odada olmayan bilet alamaz; ayrılınca LiveKit odası silinir', async () => {
    const { c } = await player();
    expect(await c.emitWithAck('voice:ticket', { channel: 'main' })).toEqual({
      ok: false,
      error: 'NOT_IN_ROOM',
    });
    const room = await c.emitWithAck('room:create', {
      nickname: 'Can',
      avatar: 'fox',
      environment: 'ONLINE',
    });
    if (!room.ok) throw new Error('create');
    calls.length = 0;
    await c.emitWithAck('room:leave');
    expect(calls).toContain(`delete gy-${room.data.code}`);
  });
});
