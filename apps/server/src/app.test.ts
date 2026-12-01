import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import {
  PROTOCOL_VERSION,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@gece-yarisi/shared';
import { createGameServer } from './app';

const { httpServer, io } = createGameServer();
let url = '';
let client: Socket<ServerToClientEvents, ClientToServerEvents>;

beforeAll(async () => {
  await new Promise<void>((r) => httpServer.listen(0, r));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
  client = connect(url, { transports: ['websocket'] });
  await new Promise<void>((r) => client.on('connect', () => r()));
});

afterAll(async () => {
  client.close();
  await new Promise<void>((r) => io.close(() => r()));
});

describe('sistem olayları', () => {
  it('/health yanıt verir', async () => {
    const res = await fetch(`${url}/health`);
    expect(await res.json()).toMatchObject({ ok: true, protocol: PROTOCOL_VERSION });
  });

  it('/gizlilik gizlilik politikasını yayınlar', async () => {
    const res = await fetch(`${url}/gizlilik`);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('Gizlilik Politikası');
  });

  it('hello yeni oyuncuya kimlik ve gizli anahtar atar', async () => {
    const res = await client.emitWithAck('system:hello', { protocolVersion: PROTOCOL_VERSION });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.sessionToken).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.data.playerId).toHaveLength(16);
    expect(res.data.playerId).not.toContain(res.data.sessionToken.slice(0, 8));
    expect(res.data.roomCode).toBeNull();
  });

  it('aynı anahtar aynı oyuncu kimliğini verir', async () => {
    const sessionToken = '6f1c2b9e-4d3a-4f6b-9a1e-2c3d4e5f6a7b';
    const a = await client.emitWithAck('system:hello', {
      protocolVersion: PROTOCOL_VERSION,
      sessionToken,
    });
    const b = await client.emitWithAck('system:hello', {
      protocolVersion: PROTOCOL_VERSION,
      sessionToken,
    });
    expect(a.ok && b.ok && a.data.playerId === b.data.playerId).toBe(true);
    expect(a).toMatchObject({ ok: true, data: { sessionToken } });
  });

  it('protokol uyuşmazlığını reddeder', async () => {
    const res = await client.emitWithAck('system:hello', { protocolVersion: 999 });
    expect(res).toEqual({ ok: false, error: 'PROTOCOL_MISMATCH' });
  });

  it('geçersiz yükü reddeder', async () => {
    // @ts-expect-error — kasıtlı olarak bozuk yük
    const res = await client.emitWithAck('system:hello', { protocolVersion: 'x' });
    expect(res).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
  });
});
