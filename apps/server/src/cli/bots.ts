/**
 * Komut satırı test istemcisi: sahte oyuncularla tam bir oyun oynatır ve anlatır.
 *
 *   pnpm --filter @gece-yarisi/server bots                 # çalışan sunucuya bağlan (localhost:3001)
 *   pnpm --filter @gece-yarisi/server bots -- --local      # sunucuyu kendi içinde başlat
 *   pnpm --filter @gece-yarisi/server bots -- --join K7M2QX --players 4
 *       → telefondaki bir lobiye 4 bot ekler; oyunu host (sen) başlatırsın
 *
 * Seçenekler: --url <adres>  --players <n>  --seed <n>  --env LOCAL|ONLINE  --mode VAMPIRE_VILLAGE|SPY
 *             --spare <takma ad>  (vampir botlar bu oyuncuyu gece hedef almaz; tekrarlanabilir)
 *             --passive  (botlar öneri yapmaz/oy vermez — moderatör ve süre testleri için)
 *             --roles doctor,seer,hunter,jester  (kendi kurduğu odada özel rolleri açar)
 *             --lobby  (oda kurup lobide bekler; telefondan yakındaki odalarla katılmayı denemek için)
 *             --hunt <takma ad>  (vampir botlar gece önce bu oyuncuyu hedef alır)
 *             --names Ali,Zeynep  (bot adları; mağaza ekran görüntüleri için)
 *             --chat   (online odada botlar ara sıra yazar; gece yalnızca vampir botlar)
 */
import type { AddressInfo } from 'node:net';
import { parseArgs } from 'node:util';
import { SPY, type VV } from '@gece-yarisi/game-engine';
import { createGameServer } from '../app';
import { Bot } from '../bots/bot';
import type { AppRoomView } from '../rooms/room-manager';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: process.env.SERVER_URL ?? 'http://localhost:3001' },
    players: { type: 'string', default: '5' },
    seed: { type: 'string', default: String(Date.now() % 100_000) },
    env: { type: 'string', default: 'LOCAL' },
    mode: { type: 'string', default: 'VAMPIRE_VILLAGE' },
    join: { type: 'string' },
    local: { type: 'boolean', default: false },
    spare: { type: 'string', multiple: true },
    passive: { type: 'boolean', default: false },
    lobby: { type: 'boolean', default: false },
    roles: { type: 'string', default: '' },
    hunt: { type: 'string', multiple: true },
    chat: { type: 'boolean', default: false },
    names: { type: 'string', default: '' },
  },
});

/** Mobildeki karakter anahtarları — botlar farklı görünsün. */
const BOT_AVATARS = [
  'fox',
  'raven',
  'sage',
  'imp',
  'ember',
  'tide',
  'rose',
  'gold',
  'mint',
  'sky',
  'lilac',
  'moon',
];

const BOT_LINES = {
  all: [
    'bence çok sessiz kalanlar var',
    'dün gece kimden şüphelendiniz?',
    'ben masumum yemin ederim 😅',
    'acele etmeyelim, önce herkes bir şey yazsın',
    'oylayalım mı artık?',
  ],
  vampires: ['bu gece kimi alıyoruz?', 'en çok konuşanı alalım', 'tamamdır 🤫'],
  ghosts: ['ah be, biliyordum!', 'sıradaki kim acaba', 'köy yine yanlış kişiyi atacak'],
} as const;

const PHASE_TR: Record<VV.VVPhase | SPY.SpyPhase, string> = {
  ROLE_REVEAL: '🃏 Roller dağıtıldı',
  NIGHT: '🌙 Gece',
  DAY_ANNOUNCE: '☀️  Sabah',
  DAY_DISCUSSION: '🗣️  Tartışma',
  VOTING: '⚖️  Oylama',
  VOTE_RESULT: '📜 Oylama sonucu',
  HUNTER_SHOT: '🏹 Avcının son atışı',
  SPY_QUESTIONING: '🕵️  Sorgu',
  SPY_FINAL_VOTE: '⏰ Süre doldu — son oylama',
  GAME_OVER: '🏁 Oyun bitti',
};

const WINNER_TR: Record<string, string> = {
  VAMPIRES: 'VAMPİRLER 🧛',
  VILLAGE: 'KÖYLÜLER 🌾',
  JESTER: 'SOYTARI 🃏',
  SPY: 'AJAN 🕵️',
  AGENTS: 'SAKİNLER 🏘️',
};

async function main() {
  let url = args.url;
  let stopServer: (() => Promise<void>) | null = null;
  if (args.local) {
    const srv = createGameServer();
    await new Promise<void>((r) => srv.httpServer.listen(0, r));
    url = `http://localhost:${(srv.httpServer.address() as AddressInfo).port}`;
    stopServer = () => new Promise((r) => srv.io.close(() => r()));
    console.log(`Yerel sunucu: ${url}`);
  }

  const count = Number(args.players);
  const seed = Number(args.seed);
  const narrator = createNarrator();
  const bots: Bot[] = [];
  for (let i = 0; i < count; i++) {
    bots.push(
      await Bot.connect({
        url,
        nickname: args.names.split(',')[i]?.trim() || `Bot${i + 1}`,
        avatar: BOT_AVATARS[i % BOT_AVATARS.length]!,
        seed: seed * 100 + i,
        onView: i === 0 ? narrator.onView : undefined,
        spare: args.spare,
        passive: args.passive,
        hunt: args.hunt,
      }),
    );
  }

  if (args.chat) {
    let n = 0;
    setInterval(() => {
      const talkers = bots.filter((b) => b.view?.chat);
      const b = talkers[n % (talkers.length || 1)];
      const lines = BOT_LINES[b?.view?.chat ?? 'all'];
      if (b) void b.say(lines[n % lines.length]!);
      n++;
    }, 2_500).unref();
  }

  let done: () => void = () => {};
  const finished = new Promise<void>((r) => (done = r));
  narrator.onGameOver = done;

  if (args.join) {
    for (const b of bots) await b.join(args.join);
    console.log(`${count} bot ${args.join.toUpperCase()} odasına katıldı. Oyunu host başlatmalı…`);
  } else {
    const [host, ...rest] = bots;
    const code = await host!.create(args.env === 'ONLINE' ? 'ONLINE' : 'LOCAL');
    for (const b of rest) await b.join(code);
    // Gösterim için kısa süreler (bekleme anları botlar için gereksiz).
    await host!.updateSettings({
      gameMode: args.mode === 'SPY' ? 'SPY' : 'VAMPIRE_VILLAGE',
      vv: {
        timers: { announceSec: 3, voteResultSec: 3, discussionSec: 20 },
        roles: Object.fromEntries(
          args.roles
            .split(',')
            .filter(Boolean)
            .map((r) => [r.trim(), true]),
        ),
      },
      spy: { timers: { voteResultSec: 3, questioningSec: 60 } },
    });
    console.log(`Oda ${code} kuruldu, ${count} bot hazır (tohum ${seed}).`);
    if (args.lobby) {
      // Telefondan "Yakındaki odalar" ile katılmayı denemek için lobide bekle.
      console.log('Lobide bekleniyor (oyunu başlatmak için host bot yok) — Ctrl+C ile çık.');
      await new Promise(() => {});
    }
    await host!.start();
  }

  if (args.join) {
    // Telefondaki lobiye eklenen botlar oyunlar arasında kapanmaz (Tekrar Oyna); Ctrl+C ile çık.
    narrator.onGameOver = () =>
      console.log('\n(Botlar lobide bekliyor — yeni oyun için host Tekrar Oyna)');
    await new Promise(() => {});
  }
  await finished;
  const errors = bots.flatMap((b) => b.errors.map((e) => `${b.nickname}: ${e.event} → ${e.error}`));
  if (errors.length)
    console.log(`\nReddedilen hamleler (bayat görünüm yarışları):\n  ${errors.join('\n  ')}`);
  for (const b of bots) b.close();
  await stopServer?.();
  process.exit(0);
}

function createNarrator() {
  let lastSeq = -1;
  const n = {
    onGameOver: () => {},
    onView(view: AppRoomView) {
      const g = view.game;
      if (!g) {
        lastSeq = -1; // yeni oyunun kaydı baştan başlar
        return;
      }
      const name = (id: string | null | undefined) =>
        view.players.find((p) => p.id === id)?.nickname ?? '?';
      const role = (r?: string) =>
        (
          ({
            vampire: 'Vampir 🧛',
            villager: 'Köylü',
            doctor: 'Doktor 🩺',
            seer: 'Gözcü 👁️',
            hunter: 'Avcı 🏹',
            jester: 'Soytarı 🃏',
            spy: 'Ajan 🕵️',
            agent: 'Sakin',
          }) as Record<string, string>
        )[r ?? ''] ?? '';
      if (g.mode === 'SPY' && lastSeq < 0) {
        console.log(`   (mekân: ${SPY.locationById(g.me.locationId ?? '')?.name ?? 'gizli'})`);
      }
      for (const l of g.log as (VV.LogRecord | SPY.SpyLogRecord)[]) {
        if (l.seq <= lastSeq) continue;
        lastSeq = l.seq;
        switch (l.type) {
          case 'PHASE':
            console.log(
              `\n${PHASE_TR[l.phase]}${l.phase === 'NIGHT' && 'round' in l ? ` ${l.round}` : ''}`,
            );
            break;
          case 'SPY_GUESS':
            console.log(
              `   ${name(l.spy)} mekânı tahmin etti: ${SPY.locationById(l.locationId)?.name} → ${l.correct ? 'DOĞRU' : 'yanlış'}`,
            );
            break;
          case 'NIGHT_KILL':
            console.log(`   🩸 ${name(l.victim)} gece öldürüldü ${role(l.roleId)}`);
            break;
          case 'NO_KILL':
            console.log('   Bu gece kimse ölmedi.');
            break;
          case 'HUNTER_SHOT':
            console.log(
              l.victim
                ? `   🏹 ${name(l.hunter)} son atışla ${name(l.victim)} oyuncusunu vurdu ${role(l.roleId)}`
                : `   🏹 ${name(l.hunter)} atış yapmadı`,
            );
            break;
          case 'PROPOSAL':
            console.log(`   ${name(l.by)} oylama önerdi → ${l.outcome}`);
            break;
          case 'VOTE_RESULT': {
            const counts = Object.entries(l.counts)
              .filter(([, c]) => c > 0)
              .map(([id, c]) => `${name(id)}:${c}`)
              .join(' ');
            const out =
              'accused' in l
                ? l.accused
                  ? `${name(l.accused)} suçlandı → ${l.wasSpy ? 'AJANDI 🕵️' : 'ajan değildi'}`
                  : 'çoğunluk yok'
                : l.eliminated
                  ? `${name(l.eliminated)} elendi ${role(l.roleId)}`
                  : l.outcome;
            console.log(`   Oylar [${counts}${l.skips ? ` pas:${l.skips}` : ''}] → ${out}`);
            break;
          }
          case 'PLAYER_LEFT':
            console.log(`   ${name(l.playerId)} oyundan ayrıldı`);
            break;
          case 'GAME_END':
            console.log(
              `   Kazanan: ${WINNER_TR[l.winner] ?? l.winner}${'reason' in l ? ` (${l.reason})` : ''}`,
            );
            console.log(
              '   Roller: ' +
                g.players
                  .map((p) => `${name(p.id)}=${role(p.roleId)}${p.alive ? '' : '✝'}`)
                  .join(', '),
            );
            n.onGameOver();
            break;
        }
      }
    },
  };
  return n;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
