import { describe, expect, it } from 'vitest';
import type { GameState } from '@gece-yarisi/game-engine';
import { voicePlan, type VoiceGrant } from './policy';
import { VoiceService, type VoiceBackend } from './voice-service';

const TALK = { canPublish: true, canSubscribe: true };
const LISTEN = { canPublish: false, canSubscribe: true };

/** Politikanın okuduğu alanlarla küçük bir Vampir-Köylü durumu. */
function vv(phase: string, seats: Record<string, { team: string; alive: boolean }>) {
  return { mode: 'VAMPIRE_VILLAGE', phase, moderatorId: null, seats } as unknown as GameState;
}

const SEATS = {
  v: { team: 'VAMPIRES', alive: true },
  a: { team: 'VILLAGE', alive: true },
  b: { team: 'VILLAGE', alive: false },
};
const IDS = ['v', 'a', 'b'];

describe('voicePlan', () => {
  it('lobide herkes konuşur, gece kanalı yok', () => {
    const p = voicePlan(IDS, null);
    expect(p.main).toEqual({ v: TALK, a: TALK, b: TALK });
    expect(p.night).toEqual({});
  });

  it('gece ana kanalda HERKES susar; yalnızca yaşayan vampir gece kanalında konuşur', () => {
    const p = voicePlan(IDS, vv('NIGHT', SEATS));
    expect(p.main).toEqual({ v: LISTEN, a: LISTEN, b: LISTEN });
    expect(p.night).toEqual({ v: TALK });
  });

  it('gündüz yaşayanlar konuşur, hayaletler dinler; vampir gece kanalında susar', () => {
    const p = voicePlan(IDS, vv('DAY_DISCUSSION', SEATS));
    expect(p.main).toEqual({ v: TALK, a: TALK, b: LISTEN });
    expect(p.night).toEqual({ v: LISTEN });
  });

  it('köylüler gece kanalına hiç alınmaz', () => {
    const p = voicePlan(IDS, vv('NIGHT', SEATS));
    expect('a' in p.night).toBe(false);
    expect('b' in p.night).toBe(false);
  });

  it('oyun sonunda herkes (hayaletler dahil) konuşur', () => {
    const p = voicePlan(IDS, vv('GAME_OVER', SEATS));
    expect(p.main.b).toEqual(TALK);
  });
});

function fakeBackend() {
  const calls: string[] = [];
  const backend: VoiceBackend = {
    url: 'ws://test',
    token: async (room, id, _name, g: VoiceGrant) => `${room}|${id}|${g.canPublish}`,
    setPermission: async (room, id, g) => void calls.push(`set ${room} ${id} ${g.canPublish}`),
    remove: async (room, id) => void calls.push(`remove ${room} ${id}`),
    deleteRoom: async (room) => void calls.push(`delete ${room}`),
  };
  return { backend, calls };
}

describe('VoiceService', () => {
  it('yalnızca değişen izinleri gönderir', () => {
    const { backend, calls } = fakeBackend();
    const svc = new VoiceService(backend);
    svc.sync('ABCDEF', voicePlan(IDS, vv('DAY_DISCUSSION', SEATS)));
    calls.length = 0;
    svc.sync('ABCDEF', voicePlan(IDS, vv('VOTING', SEATS)));
    expect(calls).toEqual([]);
    svc.sync('ABCDEF', voicePlan(IDS, vv('NIGHT', SEATS)));
    expect(calls.sort()).toEqual(
      ['set gy-ABCDEF a false', 'set gy-ABCDEF v false', 'set gy-ABCDEF-night v true'].sort(),
    );
  });

  it('ayrılan oyuncuyu kanaldan çıkarır, kapanan odayı siler', () => {
    const { backend, calls } = fakeBackend();
    const svc = new VoiceService(backend);
    svc.sync('ABCDEF', voicePlan(IDS, null));
    calls.length = 0;
    svc.sync('ABCDEF', voicePlan(['v', 'a'], null));
    expect(calls).toEqual(['remove gy-ABCDEF b']);
    calls.length = 0;
    svc.sync('ABCDEF', null);
    expect(calls).toEqual(['delete gy-ABCDEF', 'delete gy-ABCDEF-night']);
  });

  it('köylüye gece kanalı bileti vermez', async () => {
    const { backend } = fakeBackend();
    const svc = new VoiceService(backend);
    svc.sync('ABCDEF', voicePlan(IDS, vv('NIGHT', SEATS)));
    expect(await svc.token('ABCDEF', 'night', 'a', 'A')).toBeNull();
    expect(await svc.token('ABCDEF', 'night', 'v', 'V')).toBe('gy-ABCDEF-night|v|true');
    expect(await svc.token('ABCDEF', 'main', 'a', 'A')).toBe('gy-ABCDEF|a|false');
  });

  it('LiveKit hataları oyunu durdurmaz', () => {
    const { backend } = fakeBackend();
    const logs: string[] = [];
    const svc = new VoiceService(
      { ...backend, setPermission: () => Promise.reject(new Error('boom')) },
      (m) => logs.push(m),
    );
    expect(() => svc.sync('ABCDEF', voicePlan(IDS, null))).not.toThrow();
  });
});
