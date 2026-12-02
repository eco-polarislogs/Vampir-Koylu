/**
 * Online sesli odanın uçtan uca denetimi — telefon gerekmez, ses çıkmaz.
 *
 *   pnpm --filter @gece-yarisi/server voice-check
 *
 * Çalışan oyun sunucusuna (localhost:3001, LIVEKIT_* tanımlı) ve LiveKit'e bağlanır. 7 bot
 * (2 vampir) SESSİZ mikrofonla online bir oyun oynar; betik fazları kendisi ilerletir ve her
 * aşamada LiveKit'e "kim konuşabiliyor, kimin mikrofonu açık" diye sorup kurallarla karşılaştırır:
 *   lobi    → herkes konuşur
 *   gece    → ana kanalda HERKES susar; gece kanalında yalnızca vampirler konuşur
 *   gündüz  → yaşayanlar konuşur, ölen (hayalet) susar; gece kanalı susar
 */
import { existsSync } from 'node:fs';
import { RoomServiceClient } from 'livekit-server-sdk';
import { Bot } from '../bots/bot';
import { VoiceBot } from '../bots/voice-bot';
import { voiceRoomName } from '../voice/voice-service';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const { LIVEKIT_URL, LIVEKIT_API_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
  console.error('LIVEKIT_* tanımlı değil (apps/server/.env.local)');
  process.exit(2);
}
const lk = new RoomServiceClient(
  LIVEKIT_API_URL ?? LIVEKIT_URL.replace(/^ws/, 'http'),
  LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET,
);
const URL = process.env.SERVER_URL ?? 'http://localhost:3001';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Kanal durumu: kimlik → "T" (konuşabilir + mikrofon açık) / "-" (susturulmuş, mikrofon kapalı). */
async function snapshot(room: string) {
  const ps = await lk.listParticipants(room).catch(() => []);
  const out: Record<string, string> = {};
  for (const p of ps) {
    const can = !!p.permission?.canPublish;
    const live = p.tracks.length > 0;
    out[p.identity] =
      can && live ? 'T' : !can && !live ? '-' : can ? 'izinli-ama-kapalı' : 'YASAK-AMA-AÇIK';
  }
  return out;
}

let failures = 0;
async function expectState(
  label: string,
  room: string,
  want: Record<string, string>,
  names: Map<string, string>,
) {
  // İzin değişimi + botların yeniden yayını birkaç yüz ms sürer: 10 sn'ye kadar bekle.
  let got: Record<string, string> = {};
  for (let i = 0; i < 40; i++) {
    got = await snapshot(room);
    const same =
      Object.keys(want).length === Object.keys(got).length &&
      Object.entries(want).every(([id, v]) => got[id] === v);
    if (same) break;
    await sleep(250);
  }
  const fmt = (m: Record<string, string>) =>
    Object.entries(m)
      .map(([id, v]) => `${names.get(id) ?? id}:${v}`)
      .sort()
      .join(' ');
  const ok = fmt(got) === fmt(want);
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}`);
  console.log(`     ${fmt(got) || '(boş)'}`);
  if (!ok) console.log(`     beklenen: ${fmt(want) || '(boş)'}`);
}

async function main() {
  const bots: Bot[] = [];
  for (let i = 0; i < 7; i++) {
    bots.push(await Bot.connect({ url: URL, nickname: `Ses${i + 1}`, autoplay: false, seed: i }));
  }
  const voices = bots.map((b) => new VoiceBot(b, null, () => {}));
  const names = new Map(bots.map((b) => [b.playerId, b.nickname]));
  const [host, ...rest] = bots;
  const code = await host!.create('ONLINE');
  for (const b of rest) await b.join(code);
  const main = voiceRoomName(code, 'main');
  const night = voiceRoomName(code, 'night');
  const all = (v: string) => Object.fromEntries(bots.map((b) => [b.playerId, v]));
  console.log(`Oda ${code} (7 sessiz bot)\n`);

  await expectState('Lobi: herkes konuşabilir', main, all('T'), names);

  await host!.start();
  for (const b of bots) await b.call('game:ackReveal');
  await sleep(300);
  const g = () => host!.view!.game!;
  if (g().phase !== 'NIGHT') throw new Error(`gece bekleniyordu: ${g().phase}`);
  const vampires = bots.filter((b) => b.view!.game!.me.team === 'VAMPIRES');
  console.log(`Vampirler: ${vampires.map((b) => b.nickname).join(', ')}\n`);

  await expectState('Gece / ana kanal: HERKES susturuldu', main, all('-'), names);
  await expectState(
    'Gece / gece kanalı: yalnızca vampirler konuşuyor',
    night,
    Object.fromEntries(vampires.map((b) => [b.playerId, 'T'])),
    names,
  );

  // Vampirler bir köylüyü seçer → sabah.
  const victim = bots.find((b) => !vampires.includes(b))!;
  for (const v of vampires) await v.call('game:nightAction', { targetId: victim.playerId });
  for (let i = 0; i < 40 && g().phase !== 'DAY_DISCUSSION'; i++) await sleep(250);
  console.log(`\n${victim.nickname} gece öldürüldü → ${g().phase}\n`);

  await expectState(
    'Gündüz / ana kanal: yaşayanlar konuşur, hayalet susar',
    main,
    { ...all('T'), [victim.playerId]: '-' },
    names,
  );
  await expectState(
    'Gündüz / gece kanalı: vampirler susturuldu',
    night,
    Object.fromEntries(vampires.map((b) => [b.playerId, '-'])),
    names,
  );

  for (const v of voices) v.close();
  for (const b of bots) b.close();
  await sleep(500);
  console.log(failures ? `\n❌ ${failures} denetim başarısız` : '\n✅ Tüm ses kuralları doğru');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
