import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createRng } from '@gece-yarisi/game-engine';
import { createGameServer } from './app';
import { Bot } from './bots/bot';
import { ManualClock } from './clock';

/** Gerçek soket + elle ilerletilen saat: süreler beklenmeden tam oyun oynanır. */
async function startServer(seed: number) {
  const clock = new ManualClock();
  const server = createGameServer({ clock, rng: createRng(seed) });
  await new Promise<void>((r) => server.httpServer.listen(0, r));
  const url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
  return { ...server, clock, url };
}

/**
 * Tüm botların bekleyen isteği bitip ağ 30 ms sustuğunda çözülür. Önce bir kez beklenir:
 * sunucunun az önce yaptığı yayın henüz istemcilere ulaşmamış olabilir.
 */
async function settle(bots: Bot[], quietMs = 30) {
  await new Promise((r) => setTimeout(r, quietMs));
  for (let i = 0; i < 400; i++) {
    const now = Date.now();
    if (bots.every((b) => b.pending === 0 && now - b.lastActivity >= quietMs)) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('Botlar sakinleşmedi');
}

/**
 * Bayat görünüm yarışı beklenen bir durumdur: öneri çoğunluğa ulaşıp oylama açıldıktan
 * hemen sonra gelen onay WRONG_PHASE alır. Bunun dışındaki her ret bir hatadır.
 */
function unexpectedErrors(bots: Bot[]) {
  return bots.flatMap((b) =>
    b.errors
      .filter((e) => !(e.event === 'game:respondProposal' && e.error === 'WRONG_PHASE'))
      .map((e) => `${b.nickname} ${e.event} ${e.error}`),
  );
}

let cleanup: (() => Promise<void>) | null = null;
afterEach(async () => {
  await cleanup?.();
  cleanup = null;
});

async function playFullGame(
  seed: number,
  players: number,
  environment: 'LOCAL' | 'ONLINE',
  gameMode: 'VAMPIRE_VILLAGE' | 'SPY' = 'VAMPIRE_VILLAGE',
) {
  const srv = await startServer(seed);
  const bots: Bot[] = [];
  cleanup = async () => {
    for (const b of bots) b.close();
    await new Promise<void>((r) => srv.io.close(() => r()));
  };

  for (let i = 0; i < players; i++) {
    bots.push(await Bot.connect({ url: srv.url, nickname: `Bot${i + 1}`, seed: seed * 100 + i }));
  }
  const [host, ...rest] = bots;
  const code = await host!.create(environment);
  for (const b of rest) await b.join(code);
  if (gameMode === 'SPY') await host!.updateSettings({ gameMode });
  await settle(bots);
  expect(host!.view!.players).toHaveLength(players);
  expect(host!.view!.startIssues).toEqual([]);

  await host!.start();
  for (let step = 0; step < 200; step++) {
    await settle(bots);
    const game = srv.manager.peekGame(code)!;
    if (game.phase === 'GAME_OVER') break;
    // Botların yapacak bir şeyi kalmadı: sıradaki zamanlayıcıya atla.
    if (!srv.clock.advanceToNext()) throw new Error(`Takıldı: ${game.phase}`);
  }

  const game = srv.manager.peekGame(code)!;
  const phases = (game.log as { type: string; phase?: string }[]).flatMap((l) =>
    l.type === 'PHASE' ? [l.phase!] : [],
  );
  return { game, bots, phases, srv, code };
}

describe('uçtan uca: botlarla tam oyun', () => {
  it('5 bot Yan Yana modda oyunu baştan sona oynar', async () => {
    const { game, bots, phases } = await playFullGame(1, 5, 'LOCAL');
    expect(game.phase).toBe('GAME_OVER');
    expect(['VAMPIRES', 'VILLAGE']).toContain(game.winner);
    expect(phases.slice(0, 4)).toEqual(['ROLE_REVEAL', 'NIGHT', 'DAY_ANNOUNCE', 'DAY_DISCUSSION']);
    expect(phases).toContain('VOTING');
    // Herkese aynı sonuç ulaştı; oyun bitince roller açıldı.
    for (const b of bots) {
      expect(b.view!.game!.winner).toBe(game.winner);
      expect(b.view!.game!.players.every((p) => p.roleId)).toBe(true);
    }
    // Botların hiçbir hamlesi motor tarafından reddedilmedi.
    expect(unexpectedErrors(bots)).toEqual([]);
  });

  it.each([2, 3, 4])('farklı tohumlarla da biter (tohum %i, Online, 7 oyuncu)', async (seed) => {
    const { game, bots } = await playFullGame(seed, 7, 'ONLINE');
    expect(game.phase).toBe('GAME_OVER');
    expect(unexpectedErrors(bots)).toEqual([]);
  });

  it.each([5, 6])('Ajan modu botlarla sonuna kadar oynanır (tohum %i)', async (seed) => {
    const { game, bots, phases } = await playFullGame(seed, 6, 'LOCAL', 'SPY');
    expect(game.mode).toBe('SPY');
    expect(game.phase).toBe('GAME_OVER');
    expect(['SPY', 'AGENTS']).toContain(game.winner);
    expect(phases.slice(0, 2)).toEqual(['ROLE_REVEAL', 'SPY_QUESTIONING']);
    expect(unexpectedErrors(bots)).toEqual([]);
    // Oyun bitince herkes mekânı görür
    for (const b of bots) {
      const g = b.view!.game!;
      expect(g.mode === 'SPY' && g.locationId).toBeTruthy();
    }
  });

  it('oyun sırasında hiçbir köylüye başkasının rolü sızmaz', async () => {
    const srv = await startServer(9);
    const bots: Bot[] = [];
    cleanup = async () => {
      for (const b of bots) b.close();
      await new Promise<void>((r) => srv.io.close(() => r()));
    };
    const leaks: string[] = [];
    for (let i = 0; i < 5; i++) {
      const bot = await Bot.connect({
        url: srv.url,
        nickname: `Bot${i + 1}`,
        seed: i,
        onView: (v) => {
          const g = v.game;
          if (!g || g.phase === 'GAME_OVER' || g.me.team === 'VAMPIRES') return;
          for (const p of g.players) {
            if (p.id !== g.me.id && p.alive && p.roleId) leaks.push(`${v.me} → ${p.id}`);
          }
          if (g.log.some((l) => l.type === 'VAMPIRE_CHOICE')) leaks.push(`${v.me} log`);
        },
      });
      bots.push(bot);
    }
    const code = await bots[0]!.create('LOCAL');
    for (const b of bots.slice(1)) await b.join(code);
    await bots[0]!.start();
    for (let i = 0; i < 200; i++) {
      await settle(bots);
      if (srv.manager.peekGame(code)!.phase === 'GAME_OVER') break;
      srv.clock.advanceToNext();
    }
    expect(leaks).toEqual([]);
  });

  it('kopan oyuncu yeniden bağlanınca aynı görünümü alır', async () => {
    const srv = await startServer(5);
    const bots: Bot[] = [];
    cleanup = async () => {
      for (const b of bots) b.close();
      await new Promise<void>((r) => srv.io.close(() => r()));
    };
    for (let i = 0; i < 4; i++) {
      bots.push(await Bot.connect({ url: srv.url, nickname: `Bot${i + 1}`, autoplay: false }));
    }
    const code = await bots[0]!.create();
    for (const b of bots.slice(1)) await b.join(code);
    await bots[0]!.start();
    await settle(bots);

    const victim = bots[2]!;
    const role = victim.view!.game!.me.roleId;
    victim.socket.disconnect();
    await settle(bots);
    expect(bots[0]!.view!.players.find((p) => p.id === victim.playerId)!.connected).toBe(false);

    victim.socket.connect();
    await settle(bots);
    expect(victim.lastHello?.roomCode).toBe(code);
    expect(victim.view!.game!.me.roleId).toBe(role);
    expect(bots[0]!.view!.players.find((p) => p.id === victim.playerId)!.connected).toBe(true);
  });
});
